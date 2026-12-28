-- Tests de 064_shop_dropipass.sql (grades du PK shop, tout ouvert avec le DropiPass).
\set ON_ERROR_STOP 1
reset role;
create or replace function pg_temp.check(ok boolean, label text) returns text language plpgsql as $$
begin if ok is not true then raise exception 'ÉCHEC : %', label; end if; return 'OK ' || label; end; $$;
create or replace function pg_temp.refus(item text, want text, choice text default null) returns text language plpgsql as $$
begin
  begin perform public.buy_item(item, gen_random_uuid(), choice); exception when others then
    if sqlerrm like want then return 'OK ' || item || ' refusé : ' || sqlerrm; end if;
    raise exception 'ÉCHEC : % → « % »', item, sqlerrm;
  end;
  raise exception 'ÉCHEC : % acheté', item;
end; $$;
select pg_temp.check((select min_grade from public.game_items where id = i) = g, i || ' : grade ' || g)
  from (values ('achat-booster', 1), ('ticket-bronze', 1), ('ticket-argent', 2), ('ticket-or', 3), ('achat-rare', 3), ('achat-etb-30', 4)) v(i, g);
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000f6401', 'joueur64@gmail.com') on conflict do nothing;
update auth.users set email_confirmed_at = now() - interval '30 days' where id = '00000000-0000-0000-0000-0000000f6401';
update public.profiles set status = 'active' where id = '00000000-0000-0000-0000-0000000f6401';
update public.wallets set pk = 20000, pk_earned = 100 where user_id = '00000000-0000-0000-0000-0000000f6401';
insert into public.draw_prizes (draw_at, item, card, name) select public._game_next_draw(now()), t, 'sv03.5-199', 'Dracaufeu-ex' from unnest(array['ticket-bronze', 'ticket-or']) t on conflict do nothing;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000f6401', false);
set role authenticated;
select pg_temp.refus('ticket-bronze', '%grade Chasseur%', 'sv03.5-199');
select pg_temp.refus('ticket-or', '%grade Dresseur Pokémon%', 'sv03.5-199');
select pg_temp.refus('achat-booster', '%grade Chasseur%');
reset role;
insert into public.premium (user_id, status, period_end) values ('00000000-0000-0000-0000-0000000f6401', 'active', now() + interval '20 days');
set role authenticated;
select pg_temp.check((public.buy_item('ticket-or', gen_random_uuid(), 'sv03.5-199')->>'count')::int = 1, 'DropiPass, grade Recrue : ticket Or acheté');
select pg_temp.refus('ticket-or', 'Ticket déjà acheté%', 'sv03.5-199');
reset role;
select pg_temp.check((select pk from public.wallets where user_id = '00000000-0000-0000-0000-0000000f6401') = 15000, 'même prix : 5 000 PK débités');
update public.premium set period_end = now() - interval '10 days' where user_id = '00000000-0000-0000-0000-0000000f6401';
set role authenticated;
select pg_temp.refus('ticket-bronze', '%grade Chasseur%', 'sv03.5-199');
reset role;
update public.wallets set pk_earned = 1500 where user_id = '00000000-0000-0000-0000-0000000f6401';
set role authenticated;
select pg_temp.check(public.buy_item('ticket-bronze', gen_random_uuid(), 'sv03.5-199') ? 'item', 'Chasseur sans DropiPass : ticket Bronze acheté');
reset role;
select pg_temp.check(not has_function_privilege('anon', 'public.buy_item(text,uuid,text)', 'execute') and has_function_privilege('authenticated', 'public.buy_item(text,uuid,text)', 'execute'), 'droits inchangés');
