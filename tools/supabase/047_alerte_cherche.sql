-- 047 — Alerte « Je la cherche » (2026-12-04, porteur : « lorsqu'un utilisateur, dans toute l'appli Dropicards, met
-- cette carte dans sa vitrine, que ça envoie directement une notif à l'utilisateur qui cherche sa carte pour l'avertir
-- et lui dire qu'il peut entrer en contact pour s'échanger ou se vendre la carte »). Après 033 (vitrine) et 036
-- (notifications). Rejouable (Studio › SQL Editor › Run). Tests : tests/test_047.sql.
--   - want_alerts : une alerte par joueur qui cherche la carte, par carte et par dresseur qui la propose. Elle naît quand
--     une carte passe « Pour trade » ou « À vendre » dans une vitrine (déclencheur sur showcase) ; jamais pour soi-même,
--     ni pour un compte suspendu, sans pseudo ou de moins de 15 ans ; la même carte du même dresseur ne réveille une
--     alerte qu'après 30 jours.
--   - Notification du téléphone (push_due, fonction « push » inchangée) : « Une carte que tu cherches est dispo ! »,
--     « Pikachu-ex est dans la vitrine de Sacha. Entre en contact pour l'échanger ou l'acheter. », dans les 3 jours,
--     avec les règles de 036 (rien entre 22 h et 9 h, 6 par jour au plus, avant les jeux). Un appui ouvre Le coin des
--     dresseurs › Ma vitrine sur les propositions de cette carte (?cherche=<carte>).
--   - Dans l'app : want_alerts_take() rend les alertes pas encore vues (bandeau à l'ouverture) et les marque vues.
--   - Case « Une carte que je cherche est dispo » dans Mon profil › Notifications (push_prefs.wants, cochée par défaut).
--   - Le nom de la carte vient de l'app (showcase.card_name, envoyé avec la vitrine).

do $$ begin
  if to_regclass('public.showcase') is null or to_regclass('public.wants') is null then
    raise exception 'Installe d''abord 033_vitrine.sql (fichier install_024_a_034.sql)';
  end if;
  if to_regclass('public.push_sent') is null then
    raise exception 'Installe d''abord 036_notifications_push.sql (docs/46)';
  end if;
end $$;

-- 1. Nom de la carte (pour le texte de la notification) et case des notifications.
alter table public.showcase add column if not exists card_name text;
alter table public.showcase drop constraint if exists showcase_card_name_len;
alter table public.showcase add constraint showcase_card_name_len check (card_name is null or char_length(card_name) <= 80);
alter table public.push_prefs add column if not exists wants boolean not null default true;
alter table public.push_sent drop constraint if exists push_sent_kind_check;
alter table public.push_sent add constraint push_sent_kind_check check (kind in ('booster', 'coin', 'safari', 'pa', 'away3', 'away7', 'test', 'want'));

-- 2. Alertes.
create table if not exists public.want_alerts (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  card_id text not null check (card_id ~ '^[A-Za-z0-9._-]{1,60}$'),
  seller uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  seen_at timestamptz,
  unique (user_id, card_id, seller)
);
create index if not exists want_alerts_user on public.want_alerts (user_id, created_at desc);
alter table public.want_alerts enable row level security;
revoke all on public.want_alerts from anon, authenticated;

-- 3. Déclencheur : une carte qui devient « Pour trade » ou « À vendre » (ou qui change de carte en le restant).
create or replace function public._showcase_want_alert() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not (new.for_trade or new.for_sale) then return new; end if;
  if tg_op = 'UPDATE' and (old.for_trade or old.for_sale) and old.card_id = new.card_id then return new; end if;
  insert into public.want_alerts as a (user_id, card_id, seller)
  select w.user_id, new.card_id, new.user_id from public.wants w
  where w.card_id = new.card_id and w.user_id <> new.user_id
    and public._trade_visible(w.user_id) and public._trade_age_ok(w.user_id)
  on conflict (user_id, card_id, seller) do update set created_at = now(), seen_at = null
    where a.created_at < now() - interval '30 days';
  return new;
end; $$;
revoke all on function public._showcase_want_alert() from public, anon, authenticated;
drop trigger if exists showcase_want_alert on public.showcase;
create trigger showcase_want_alert after insert or update of for_trade, for_sale, card_id on public.showcase
  for each row execute function public._showcase_want_alert();

-- 4. App : alertes pas encore vues (les 10 dernières, des 30 derniers jours), marquées vues.
create or replace function public.want_alerts_take() returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare uid uuid := auth.uid(); r jsonb;
begin
  if uid is null then raise exception 'Connecte-toi à ton compte Dropicards.' using errcode = '42501'; end if;
  with pick as (
    select a.id from public.want_alerts a
    where a.user_id = uid and a.seen_at is null and a.created_at > now() - interval '30 days'
      and exists (select 1 from public.showcase x where x.user_id = a.seller and x.card_id = a.card_id and (x.for_trade or x.for_sale))
    order by a.created_at desc limit 10
  ), upd as (
    update public.want_alerts a set seen_at = now() from pick where a.id = pick.id
    returning a.card_id, a.seller, a.created_at
  )
  select coalesce(jsonb_agg(jsonb_build_object('card_id', u.card_id, 'at', u.created_at, 'seller', jsonb_build_object('id', u.seller, 'pseudo', p.pseudo))
    order by u.created_at desc), '[]'::jsonb) into r
  from upd u left join public.profiles p on p.id = u.seller;
  return r;
end; $$;
revoke all on function public.want_alerts_take() from public, anon;
grant execute on function public.want_alerts_take() to authenticated;

-- 5. Vitrine : le nom de la carte est gardé (texte de la notification). Le reste est celui de 033.
create or replace function public.showcase_set(items jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare uid uuid := auth.uid(); n int; it jsonb; i int := 0; refs text[] := '{}'; tr boolean; sl boolean; pc int;
begin
  if uid is null then raise exception 'Connecte-toi à ton compte Dropicards.' using errcode = '42501'; end if;
  if not public._trade_visible(uid) then raise exception 'Compte suspendu ou sans pseudo.' using errcode = '42501'; end if;
  if items is null or jsonb_typeof(items) <> 'array' then raise exception 'Vitrine illisible.' using errcode = 'P0001'; end if;
  n := jsonb_array_length(items);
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

-- 6. Case « Une carte que je cherche est dispo » (wants), en plus de celles de 036.
create or replace function public.push_prefs_set(prefs jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'Connexion requise' using errcode = '28000'; end if;
  if prefs is null or jsonb_typeof(prefs) <> 'object' then raise exception 'Réglages invalides' using errcode = '22023'; end if;
  insert into public.push_prefs (user_id) values (uid) on conflict do nothing;
  update public.push_prefs p set
    pa = case when jsonb_typeof(prefs -> 'pa') = 'boolean' then (prefs ->> 'pa')::boolean else p.pa end,
    booster = case when jsonb_typeof(prefs -> 'booster') = 'boolean' then (prefs ->> 'booster')::boolean else p.booster end,
    coin = case when jsonb_typeof(prefs -> 'coin') = 'boolean' then (prefs ->> 'coin')::boolean else p.coin end,
    safari = case when jsonb_typeof(prefs -> 'safari') = 'boolean' then (prefs ->> 'safari')::boolean else p.safari end,
    alerts = case when jsonb_typeof(prefs -> 'alerts') = 'boolean' then (prefs ->> 'alerts')::boolean else p.alerts end,
    wants = case when jsonb_typeof(prefs -> 'wants') = 'boolean' then (prefs ->> 'wants')::boolean else p.wants end,
    updated_at = now()
  where p.user_id = uid;
  return (select to_jsonb(p) - 'user_id' - 'updated_at' from public.push_prefs p where p.user_id = uid);
end; $$;

-- 7. Rappels : l'alerte « Je la cherche » passe avant les jeux.
create or replace function public.push_due(now_at timestamptz default now(), max_rows int default 2000)
returns table (sub_id bigint, endpoint text, p256dh text, auth text, user_id uuid, kind text, title text, body text, url text)
language plpgsql security definer set search_path = '' as $$
declare loc timestamp := now_at at time zone 'Europe/Paris'; h int := extract(hour from loc)::int; today date := loc::date;
begin
  if h < 9 or h >= 22 then return; end if;  -- heures calmes
  return query
  with users as (
    select distinct s.user_id as uid from public.push_subs s
    join public.profiles p on p.id = s.user_id and p.status = 'active'
  ), x as (
    select u.uid, coalesce(pp.pa, true) as pa_on, coalesce(pp.booster, true) as booster_on, coalesce(pp.coin, true) as coin_on,
      coalesce(pp.safari, true) as safari_on, coalesce(pp.wants, true) as wants_on, gr.booster_h, gr.coin_h, gr.safari_h,
      public._game_free(u.uid) as free, public._safari_free(u.uid) as sfree,
      (select max(l.at) from public.ledger l where l.user_id = u.uid and l.kind = 'booster') as b_last,
      (select max(l.at) from public.ledger l where l.user_id = u.uid and l.kind = 'coin') as c_last,
      (select max(l.at) from public.ledger l where l.user_id = u.uid and l.kind = 'safari') as s_last,
      w.pa_day,
      coalesce((select max(a.last_at) from public.app_time a where a.user_id = u.uid), au.created_at, now_at) as seen
    from users u
    join auth.users au on au.id = u.uid
    left join public.push_prefs pp on pp.user_id = u.uid
    left join public.wallets w on w.user_id = u.uid
    left join public.game_grades gr on gr.i = public._game_grade(u.uid)
  ), cand as (
    -- 047 : une carte de ma liste « Je cherche » vient d'arriver dans une vitrine (une notification par carte et par
    -- dresseur, dans les 3 jours ; jamais si je l'ai déjà vue dans l'app).
    select x.uid, 'want'::text as k, a.id::text as cyc, 0 as prio from x
      join public.want_alerts a on a.user_id = x.uid
      where x.wants_on and a.seen_at is null and a.created_at > now_at - interval '3 days'
    union all
    select x.uid, 'booster'::text, x.b_last::text, 1 from x
      where x.booster_on and not x.free and x.b_last is not null and coalesce(x.booster_h, 0) > 0
        and x.b_last + make_interval(hours => x.booster_h) <= now_at
    union all
    select x.uid, 'coin', x.c_last::text, 2 from x
      where x.coin_on and not x.free and x.c_last is not null and coalesce(x.coin_h, 0) > 0
        and x.c_last + make_interval(hours => x.coin_h) <= now_at
    union all
    select x.uid, 'safari', x.s_last::text, 3 from x
      where x.safari_on and not x.sfree and x.s_last is not null and coalesce(x.safari_h, 0) > 0
        and x.s_last + make_interval(hours => x.safari_h) <= now_at
    union all
    select x.uid, 'pa', today::text, 4 from x
      where x.pa_on and h >= 10 and x.pa_day is distinct from today and x.seen > now_at - interval '72 hours'
    union all
    select x.uid, 'away3', x.seen::text, 5 from x
      where h between 17 and 19 and x.seen <= now_at - interval '72 hours' and x.seen > now_at - interval '7 days'
    union all
    select x.uid, 'away7', x.seen::text, 6 from x
      where h between 17 and 19 and x.seen <= now_at - interval '7 days' and x.seen > now_at - interval '30 days'
  ), fresh as (
    select c.* from cand c
    where not exists (select 1 from public.push_sent ps where ps.user_id = c.uid and ps.kind = c.k and ps.cycle = c.cyc)
  ), capped as (
    select f.*, row_number() over (partition by f.uid order by f.prio) as rn,
      (select count(*) from public.push_sent ps where ps.user_id = f.uid and ps.kind <> 'test'
         and (ps.sent_at at time zone 'Europe/Paris')::date = today) as day_n
    from fresh f
  ), ins as (
    insert into public.push_sent (user_id, kind, cycle, sent_at)
    select c.uid, c.k, c.cyc, now_at from capped c where c.rn + c.day_n <= 6
    on conflict do nothing
    returning push_sent.user_id, push_sent.kind, push_sent.cycle
  ), wa as (
    select i.user_id, i.kind, i.cycle, a.card_id, coalesce(nullif(sc.card_name, ''), 'Une carte que tu cherches') as nm, coalesce(p.pseudo, 'Un dresseur') as who
    from ins i
    left join public.want_alerts a on i.kind = 'want' and a.id::text = i.cycle
    left join lateral (select x.card_name from public.showcase x where x.user_id = a.seller and x.card_id = a.card_id order by x.updated_at desc limit 1) sc on true
    left join public.profiles p on p.id = a.seller
  )
  select s.id, s.endpoint, s.p256dh, s.auth, i.user_id, i.kind,
    case i.kind when 'want' then 'Une carte que tu cherches est dispo !' when 'booster' then 'Booster PK prêt' when 'coin' then 'Pièce prête' when 'safari' then 'Safari éclair prêt'
      when 'pa' then 'PA dispo aujourd’hui' when 'away3' then 'Tes jeux t’attendent' else 'Ça fait une semaine !' end,
    case i.kind when 'want' then i.nm || ' est dans la vitrine de ' || i.who || '. Entre en contact pour l’échanger ou l’acheter.'
      when 'booster' then 'Ton Booster PK gratuit peut être ouvert' when 'coin' then 'Tu peux relancer la pièce pour gagner des PK'
      when 'safari' then 'Tu peux rejouer au Safari éclair' when 'pa' then 'Tes points d’Aura t’attendent'
      when 'away3' then 'Booster PK, pièce et PA du jour sont prêts. Reviens les récupérer !'
      else 'Ta collection a peut-être pris de la valeur. Viens voir sur Dropicards.' end,
    case when i.kind = 'want' then './?cherche=' || i.card_id when i.kind in ('booster', 'coin', 'safari') then './#marche' else './' end
  from wa i join public.push_subs s on s.user_id = i.user_id
  limit greatest(1, max_rows);
end; $$;
revoke all on function public.push_due(timestamptz, int), public.push_prefs_set(jsonb) from public, anon, authenticated;
grant execute on function public.push_prefs_set(jsonb) to authenticated;
grant execute on function public.push_due(timestamptz, int), public.want_alerts_take() to service_role;

notify pgrst, 'reload schema';
