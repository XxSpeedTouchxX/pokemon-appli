-- Tests de 063_prix_boite.sql (boîte mystère à 1 000 PA).
\set ON_ERROR_STOP 1
reset role;
create or replace function pg_temp.check(ok boolean, label text) returns text language plpgsql as $$
begin if ok is not true then raise exception 'ÉCHEC : %', label; end if; return 'OK ' || label; end; $$;
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000f6301', 'joueur63@gmail.com') on conflict do nothing;
update public.profiles set status = 'active' where id = '00000000-0000-0000-0000-0000000f6301';
insert into public.mystery_gifts (user_id, boxes) values ('00000000-0000-0000-0000-0000000f6301', 1) on conflict (user_id) do update set boxes = 1;
update public.wallets set pa = 1799 where user_id = '00000000-0000-0000-0000-0000000f6301';
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000f6301', false);
set role authenticated;
select pg_temp.check((public.mystery_state()->>'price_pa')::int = 1000, 'prix annoncé à l''app : 1 000 PA');
select pg_temp.check(public.open_mystery_box(gen_random_uuid()) ? 'lot', 'boîte payée ouverte');
reset role;
select pg_temp.check((select pa from public.wallets where user_id = '00000000-0000-0000-0000-0000000f6301') = 799, '1 000 PA débités (1 799 → 799)');
set role authenticated;
do $$ begin perform public.open_mystery_box(gen_random_uuid()); raise exception 'ÉCHEC : boîte ouverte avec 799 PA'; exception when others then if sqlerrm like 'ÉCHEC%' then raise; end if; raise notice 'OK 799 PA : refusé (%)', sqlerrm; end $$;
select pg_temp.check(public.open_gift_box(gen_random_uuid()) ? 'lot', 'boîte offerte ouverte');
reset role;
select pg_temp.check((select pa from public.wallets where user_id = '00000000-0000-0000-0000-0000000f6301') = 799, 'boîte offerte : aucun PA débité');
select pg_temp.check(not has_function_privilege('anon', 'public.open_mystery_box(uuid)', 'execute') and not has_function_privilege('authenticated', 'public._mystery_open(uuid,boolean)', 'execute'), 'droits inchangés');
