-- 053_vitrine_verrou.sql — Vitrine réservée au DropiPass et au grade Dresseur Pokémon (2026-12-09, porteur : « tu bloques
-- la Vitrine pour tous ceux qui n'ont pas DropiPass ou alors atteint le niveau Dresseur Pokémon »).
-- Après 047 (Studio › SQL Editor › Run, puis 000_verifier.sql). Rejouable.
--   - Ouverte : DropiPass actif (Stripe ou Apple, _premium_on), grade Dresseur Pokémon ou plus (_game_grade >= 3), ou
--     compte admin actif.
--   - Fermée : showcase_set refuse d'ajouter ou de garder des cartes (une vitrine vide est toujours acceptée, pour
--     retirer ses cartes). Les cartes déjà en vitrine restent visibles tant que le joueur ne la modifie pas (validé par le
--     porteur le 2026-12-10 : rien n'est effacé ; l'app ne les montre plus à leur propriétaire).
--   - « Je la cherche », la recherche et les propositions reçues ne changent pas.
do $$ begin
  if to_regprocedure('public.want_alerts_take()') is null then raise exception 'Installe d''abord 047 (install_043_a_047.sql)'; end if;
  if to_regprocedure('public._premium_on(uuid)') is null then raise exception 'Installe d''abord 010_premium.sql'; end if;
end $$;

create or replace function public._vitrine_open(uid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public._premium_on(uid) or public._game_grade(uid) >= 3
    or exists (select 1 from public.profiles where id = uid and role = 'admin' and status = 'active');
$$;
revoke all on function public._vitrine_open(uuid) from public, anon, authenticated;

-- L'app lit l'état (ouverte ou non) pour afficher ou cacher les réglages de la vitrine.
create or replace function public.vitrine_open() returns boolean
language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null and public._vitrine_open(auth.uid());
$$;
revoke all on function public.vitrine_open() from public, anon;
grant execute on function public.vitrine_open() to authenticated;
comment on function public.vitrine_open() is '053 : vitrine réservée au DropiPass et au grade Dresseur Pokémon';

create or replace function public.showcase_set(items jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare uid uuid := auth.uid(); n int; it jsonb; i int := 0; refs text[] := '{}'; tr boolean; sl boolean; pc int;
begin
  if uid is null then raise exception 'Connecte-toi à ton compte Dropicards.' using errcode = '42501'; end if;
  if not public._trade_visible(uid) then raise exception 'Compte suspendu ou sans pseudo.' using errcode = '42501'; end if;
  if items is null or jsonb_typeof(items) <> 'array' then raise exception 'Vitrine illisible.' using errcode = 'P0001'; end if;
  n := jsonb_array_length(items);
  -- 053 : sans DropiPass ni grade Dresseur Pokémon, la vitrine se vide mais ne se remplit plus.
  if n > 0 and not public._vitrine_open(uid) then
    raise exception 'Ta vitrine se débloque au grade Dresseur Pokémon ou avec le DropiPass.' using errcode = 'P0001';
  end if;
  if n > 30 then raise exception 'Ta vitrine peut montrer 30 cartes au plus.' using errcode = 'P0001'; end if;
  perform pg_advisory_xact_lock(hashtext('showcase:' || uid::text));
  for it in select value from jsonb_array_elements(items) loop
    i := i + 1;
    tr := coalesce((it->>'trade')::boolean, false); sl := coalesce((it->>'sale')::boolean, false);
    if (tr or sl) and not public._trade_age_ok(uid) then raise exception 'Les échanges sont ouverts à partir de 15 ans.' using errcode = 'P0001'; end if;
    if sl and not exists (select 1 from public.trade_adult where user_id = uid) then
      raise exception 'Confirme d''abord avoir 18 ans ou plus pour vendre une carte.' using errcode = 'P0001';
    end if;
    pc := case when sl then round(coalesce((it->>'price')::numeric, 0) * 100)::int else null end;
    if sl and (pc is null or pc < 100 or pc > 10000000) then raise exception 'Prix de vente : de 1 € à 100 000 €.' using errcode = 'P0001'; end if;
    if coalesce(it->>'ref', '') = '' or (it->>'ref') = any (refs) then raise exception 'Vitrine illisible.' using errcode = 'P0001'; end if;
    refs := refs || (it->>'ref');
    insert into public.showcase (user_id, ref, card_id, card_name, lang, cond, grade, for_trade, for_sale, price_cents, pos, updated_at)
    values (uid, it->>'ref', it->>'card_id', left(nullif(btrim(coalesce(it->>'name', '')), ''), 80), upper(coalesce(nullif(it->>'lang', ''), 'FR')), coalesce(nullif(it->>'cond', ''), 'NM'),
            nullif(it->>'grade', ''), tr, sl, pc, i, now())
    on conflict (user_id, ref) do update set card_id = excluded.card_id, card_name = coalesce(excluded.card_name, public.showcase.card_name), lang = excluded.lang, cond = excluded.cond, grade = excluded.grade,
      for_trade = excluded.for_trade, for_sale = excluded.for_sale, price_cents = excluded.price_cents, pos = excluded.pos, updated_at = now(),
      deal = case when coalesce((it->>'deal_off')::boolean, false) then false else public.showcase.deal end;
  end loop;
  delete from public.showcase where user_id = uid and not (ref = any (refs));
  return jsonb_build_object('ok', true, 'n', n);
exception when check_violation then
  raise exception 'Une carte de la vitrine est illisible.' using errcode = 'P0001';
end; $$;
revoke all on function public.showcase_set(jsonb) from public, anon;
grant execute on function public.showcase_set(jsonb) to authenticated;
