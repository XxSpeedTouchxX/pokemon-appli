-- Tests de 068_prix_shop.sql (prix du PK shop, un ticket de chaque catégorie par mois).
\set ON_ERROR_STOP 1
reset role;
create or replace function pg_temp.check(ok boolean, label text) returns text language plpgsql as $$
begin if ok is not true then raise exception 'ÉCHEC : %', label; end if; return 'OK ' || label; end; $$;
select pg_temp.check((select string_agg(price_pk::text, ',' order by price_pk, id) from public.game_items where id in ('ticket-bronze','ticket-argent','ticket-or','achat-booster','achat-rare','achat-etb-30')) = '3000,5000,10000,15000,30000,60000', 'six prix');
select pg_temp.check((select value_text from public.game_items where id = 'ticket-argent') = 'Carte ALT, entre 15 et 30 €', 'ticket Argent : ALT');
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000f6801', 'joueur68@gmail.com') on conflict do nothing;
update auth.users set email_confirmed_at = now() - interval '30 days' where id = '00000000-0000-0000-0000-0000000f6801';
update public.profiles set status = 'active' where id = '00000000-0000-0000-0000-0000000f6801';
update public.wallets set pk = 50000 where user_id = '00000000-0000-0000-0000-0000000f6801';
insert into public.premium (user_id, status, period_end) values ('00000000-0000-0000-0000-0000000f6801', 'active', now() + interval '20 days');
insert into public.draw_prizes (draw_at, item, card, name) select public._game_next_draw(now()), t, 'sv03.5-199', 'Dracaufeu-ex' from unnest(array['ticket-bronze', 'ticket-argent', 'ticket-or']) t on conflict do nothing;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000f6801', false);
set role authenticated;
select pg_temp.check((public.buy_item(t, gen_random_uuid(), 'sv03.5-199')->>'count')::int = 1, t || ' acheté') from unnest(array['ticket-bronze', 'ticket-argent', 'ticket-or']) t;
do $$ declare t text; begin foreach t in array array['ticket-bronze', 'ticket-argent', 'ticket-or'] loop
  begin perform public.buy_item(t, gen_random_uuid(), 'sv03.5-199'); raise exception 'ÉCHEC : 2ᵉ % acheté', t;
  exception when others then if sqlerrm not like 'Ticket déjà acheté%' then raise; end if; end; end loop; end $$;
select pg_temp.check((public.buy_item('achat-booster', gen_random_uuid())->>'count')::int >= 1, 'booster acheté');
reset role;
select pg_temp.check((select pk = 50000 - 18000 - 15000 from public.wallets where user_id = '00000000-0000-0000-0000-0000000f6801'), '18 000 PK pour les 3 tickets, 15 000 pour le booster ; 2ᵉˢ tickets refusés sans débit');
-- Toutes les vérifications d'achat sont là (perdues avec la 1re version de 066).
set role authenticated;
do $$ begin perform public.buy_item('achat-booster', gen_random_uuid()); raise exception 'ÉCHEC : 2ᵉ booster du mois';
  exception when others then if sqlerrm not like 'Tu as déjà fait ton achat du mois%' then raise; end if; end $$;
reset role;
update auth.users set email_confirmed_at = null where id = '00000000-0000-0000-0000-0000000f6801';
delete from public.tickets where user_id = '00000000-0000-0000-0000-0000000f6801';
set role authenticated;
do $$ begin perform public.buy_item('achat-booster', gen_random_uuid()); raise exception 'ÉCHEC : adresse non confirmée';
  exception when others then if sqlerrm not like 'Vérifie d''abord ton adresse%' then raise; end if; end $$;
reset role;
update auth.users set email_confirmed_at = now() - interval '30 days' where id = '00000000-0000-0000-0000-0000000f6801';
update public.shop_stock set qty = 0 where item = 'achat-booster';
set role authenticated;
do $$ begin perform public.buy_item('achat-booster', gen_random_uuid()); raise exception 'ÉCHEC : stock vide';
  exception when others then if sqlerrm not like 'Épuisé%' then raise; end if; end $$;
do $$ begin perform public.buy_item('ticket-or', gen_random_uuid(), 'carte-inconnue'); raise exception 'ÉCHEC : carte inconnue';
  exception when others then if sqlerrm not like 'Choisis la carte%' then raise; end if; end $$;
reset role;
update public.premium set period_end = now() - interval '10 days' where user_id = '00000000-0000-0000-0000-0000000f6801';
set role authenticated;
do $$ begin perform public.buy_item('ticket-or', gen_random_uuid(), 'sv03.5-199'); raise exception 'ÉCHEC : sans DropiPass';
  exception when others then if sqlerrm <> 'Le PK shop est réservé au DropiPass' then raise; end if; end $$;
reset role;
select pg_temp.check(not has_function_privilege('anon', 'public.buy_item(text,uuid,text)', 'execute'), 'mois, adresse, stock, carte et DropiPass vérifiés ; droits inchangés');
