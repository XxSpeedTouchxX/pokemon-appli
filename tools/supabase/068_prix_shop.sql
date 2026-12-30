-- 068 (2026-12-30, porteur) : nouveaux prix et nouveaux lots du PK shop. buy_item prend toujours le prix de cette table.
--   Ticket Bronze 3 000 PK (500 avant), une carte AR de 5 à 15 € ; Ticket Argent 5 000 PK (1 500), une carte ALT de 15 à 30 € ;
--   Ticket Or 10 000 PK (5 000), une carte ALT de 30 à 50 € ; booster 15 000 PK (10 000) ; item semi-rare 30 000 PK (25 000) ;
--   item rare 60 000 PK (50 000). Inchangés : un ticket de chaque catégorie par mois et par compte (3 au plus), stock, DropiPass.
--   Répare aussi l'achat : la 1re version de 066 (29 décembre) avait effacé par erreur les vérifications « un ticket par mois »,
--   « un achat direct par mois », stock, carte choisie et adresse confirmée depuis 7 jours. La fonction complète est remise ici.
-- Supabase Studio › SQL Editor › Run. Rejouable. Tests : tests/test_068.sql.
update public.game_items i set price_pk = x.p, label = coalesce(x.l, i.label), value_text = coalesce(x.v, i.value_text)
from (values
  ('ticket-bronze', 3000, 'Ticket Bronze · tirage d’une carte AR, chaque mois', 'Carte AR, entre 5 et 15 €'),
  ('ticket-argent', 5000, 'Ticket Argent · tirage d’une carte ALT, chaque mois', 'Carte ALT, entre 15 et 30 €'),
  ('ticket-or', 10000, 'Ticket Or · tirage d’une carte ALT, chaque mois', 'Carte ALT, entre 30 et 50 €'),
  ('achat-booster', 15000, null, null), ('achat-rare', 30000, null, null), ('achat-etb-30', 60000, null, null)
) as x(id, p, l, v) where i.id = x.id;
-- Achat (comme 040, avec le DropiPass de 066 à la place du grade).
create or replace function public.buy_item(item_id text, req uuid, choice text default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare uid uuid := public._game_begin(); it public.game_items%rowtype; conf timestamptz; r jsonb; st public.shop_stock%rowtype;
  free boolean := public._game_free(uid); d timestamptz; c text := nullif(btrim(coalesce(choice, '')), ''); used int;
begin
  r := public._game_replay(uid, req); if r is not null then return r; end if;
  select * into it from public.game_items where id = item_id and active;
  if not found then raise exception 'Article indisponible' using errcode = 'P0001'; end if;
  if not free and not public._premium_on(uid) then raise exception 'Le PK shop est réservé au DropiPass' using errcode = 'P0001'; end if;
  select email_confirmed_at into conf from auth.users where id = uid;
  if not free and conf is null then raise exception 'Vérifie d''abord ton adresse e-mail pour participer aux tirages et recevoir tes lots' using errcode = 'P0001'; end if;
  if not free and conf > now() - interval '7 days' then raise exception 'Disponible 7 jours après la création de ton compte' using errcode = 'P0001'; end if;
  if it.kind = 'ticket' then
    d := public._game_next_draw(now());
    if not exists (select 1 from public.draw_prizes where draw_at = d and item = it.id) then
      raise exception 'Les cartes du prochain tirage ne sont pas encore annoncées : reviens bientôt' using errcode = 'P0001';
    end if;
    if c is null or not exists (select 1 from public.draw_prizes where draw_at = d and item = it.id and card = c) then
      raise exception 'Choisis la carte que tu veux gagner' using errcode = 'P0001';
    end if;
    if not free and exists (select 1 from public.tickets where user_id = uid and item = it.id and draw_at = d and cost_pk > 0) then
      raise exception 'Ticket déjà acheté : prochain ticket disponible %', public._shop_when(d) using errcode = 'P0001';
    end if;
  else
    if it.choices is not null and (c is null or not (c = any (it.choices))) then raise exception 'Choisis ton item' using errcode = 'P0001'; end if;
    if it.choices is null then c := null; end if;
    -- Le stock verrouillé le temps de l'achat : deux joueurs ne peuvent pas prendre le dernier article en même temps.
    select * into st from public.shop_stock where item = it.id for update;
    if found then
      if not free and exists (select 1 from public.tickets t join public.game_items i on i.id = t.item
          where t.user_id = uid and i.kind = 'lot' and t.cost_pk > 0 and t.bought_at >= public._shop_month_start(now())) then
        raise exception 'Tu as déjà fait ton achat du mois : prochain achat possible %', public._shop_when(public._shop_period_end(now(), 1)) using errcode = 'P0001';
      end if;
      select count(*) into used from public.tickets where item = it.id and bought_at >= public._shop_period(now(), st.months);
      if used >= st.qty then
        raise exception 'Épuisé : retour %', public._shop_when(public._shop_period_end(now(), st.months)) using errcode = 'P0001';
      end if;
    end if;
  end if;
  insert into public.tickets (user_id, item, cost_pk, draw_at, choice) values (uid, it.id, case when free then 0 else it.price_pk end, d, c);
  return public._game_move(uid, 'shop', -it.price_pk, 0, it.id || coalesce(' · ' || c, ''), req) || jsonb_build_object('item', it.id,
    'count', (select count(*) from public.tickets where user_id = uid and item = it.id and draw_at is not distinct from d),
    'draw_at', d, 'choice', c);
end; $$;
revoke all on function public.buy_item(text, uuid, text) from public, anon;
grant execute on function public.buy_item(text, uuid, text) to authenticated;

notify pgrst, 'reload schema';
