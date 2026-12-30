-- Tests de 066_shop_dropipass_seul.sql (PK shop et boîte mystère : DropiPass seulement).
\set ON_ERROR_STOP 1
reset role;
create or replace function pg_temp.check(ok boolean, label text) returns text language plpgsql as $$
begin if ok is not true then raise exception 'ÉCHEC : %', label; end if; return 'OK ' || label; end; $$;
create or replace function pg_temp.refus(item text, choice text default null) returns text language plpgsql as $$
begin
  begin perform public.buy_item(item, gen_random_uuid(), choice); exception when others then
    if sqlerrm = 'Le PK shop est réservé au DropiPass' then return 'OK ' || item || ' refusé sans DropiPass'; end if;
    raise exception 'ÉCHEC : % → « % »', item, sqlerrm;
  end;
  raise exception 'ÉCHEC : % acheté', item;
end; $$;
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000f6601', 'joueur66@gmail.com') on conflict do nothing;
update auth.users set email_confirmed_at = now() - interval '30 days' where id = '00000000-0000-0000-0000-0000000f6601';
update public.profiles set status = 'active' where id = '00000000-0000-0000-0000-0000000f6601';
-- Le plus haut grade possible en PK : le grade n'ouvre plus rien.
update public.wallets set pk = 90000, pk_earned = 500000, pa = 2500 where user_id = '00000000-0000-0000-0000-0000000f6601';
insert into public.dex_unlocks (user_id, pokemon) select '00000000-0000-0000-0000-0000000f6601', g from generate_series(1, 151) g on conflict do nothing;
insert into public.mystery_gifts (user_id, boxes) values ('00000000-0000-0000-0000-0000000f6601', 1) on conflict (user_id) do update set boxes = 1;
insert into public.draw_prizes (draw_at, item, card, name) select public._game_next_draw(now()), t, 'sv03.5-199', 'Dracaufeu-ex' from unnest(array['ticket-bronze', 'ticket-argent', 'ticket-or']) t on conflict do nothing;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000f6601', false);
select pg_temp.check(public._game_grade('00000000-0000-0000-0000-0000000f6601') >= 3, 'joueur de test : grade ' || public._game_grade('00000000-0000-0000-0000-0000000f6601'));
set role authenticated;
select pg_temp.refus(t, 'sv03.5-199') from unnest(array['ticket-bronze', 'ticket-argent', 'ticket-or']) t;
select pg_temp.refus('achat-booster');
do $$ begin perform public.open_mystery_box(gen_random_uuid()); raise exception 'ÉCHEC : boîte ouverte sans DropiPass';
  exception when others then if sqlerrm <> 'La boîte mystère est réservée au DropiPass' then raise; end if; end $$;
select pg_temp.check((public.mystery_state()->>'price_pa')::int = 1000, 'prix annoncé : 1 000 PA');
select pg_temp.check(public.open_gift_box(gen_random_uuid()) ? 'lot', 'boîte offerte ouverte sans DropiPass');
reset role;
select pg_temp.check((select pk >= 90000 and pa = 2500 from public.wallets where user_id = '00000000-0000-0000-0000-0000000f6601'), 'rien débité');
insert into public.premium (user_id, status, period_end) values ('00000000-0000-0000-0000-0000000f6601', 'active', now() + interval '20 days');
update public.wallets set pk_earned = 0, pk = 90000 where user_id = '00000000-0000-0000-0000-0000000f6601';
delete from public.dex_unlocks where user_id = '00000000-0000-0000-0000-0000000f6601';
set role authenticated;
select pg_temp.check((public.buy_item('ticket-or', gen_random_uuid(), 'sv03.5-199')->>'count')::int = 1, 'DropiPass, grade Recrue : ticket Or acheté');
select pg_temp.check(public.open_mystery_box(gen_random_uuid()) ? 'lot', 'DropiPass : boîte mystère ouverte');
reset role;
select pg_temp.check((select pk = 85000 and pa = 1500 from public.wallets where user_id = '00000000-0000-0000-0000-0000000f6601'), 'mêmes prix : 5 000 PK et 1 000 PA débités');
update public.premium set period_end = now() - interval '10 days' where user_id = '00000000-0000-0000-0000-0000000f6601';
set role authenticated;
select pg_temp.refus('ticket-bronze', 'sv03.5-199');
reset role;
select pg_temp.check(not has_function_privilege('anon', 'public.buy_item(text,uuid,text)', 'execute') and has_function_privilege('authenticated', 'public.buy_item(text,uuid,text)', 'execute')
  and not has_function_privilege('authenticated', 'public._mystery_open(uuid,boolean)', 'execute'), 'droits inchangés');
