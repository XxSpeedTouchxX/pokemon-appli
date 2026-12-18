-- Tests de 055_jeux_echange.sql (base où 001 à 054 puis 055 sont installés).
\set ON_ERROR_STOP 1
reset role;
create or replace function pg_temp.check(ok boolean, label text) returns text language plpgsql as $$
begin if not ok then raise exception 'ÉCHEC : %', label; end if; return 'OK ' || label; end; $$;
grant execute on function pg_temp.check(boolean, text) to authenticated;
create or replace function pg_temp.fails(q text, msg text) returns boolean language plpgsql as $$
begin execute q; return false; exception when others then return position(msg in sqlerrm) > 0; end; $$;
grant execute on function pg_temp.fails(text, text) to authenticated;

select pg_temp.check(obj_description('public.memo_start(uuid)'::regprocedure, 'pg_proc') like '055%', '055 installé (repère de 000_verifier.sql)');
select pg_temp.check((select array_agg(safari_h order by i) from public.game_grades) = array[24, 24, 12, 8, 6, 4], 'Safari éclair : 24, 24, 12, 8, 6, 4 h');
select pg_temp.check((select array_agg(coin_h order by i) from public.game_grades) = array[0, 0, 24, 12, 6, 4], 'Cartes éclair : fermé, fermé, 24, 12, 6, 4 h');
select pg_temp.check((select array_agg(booster_h order by i) from public.game_grades) = array[24, 20, 12, 8, 6, 4], 'Booster PK inchangé');

-- r : Recrue ; c : Collectionneur (compagnons non demandés le temps du test).
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000f5501', 'recrue55@gmail.com'),
  ('00000000-0000-0000-0000-0000000f5502', 'collec55@gmail.com') on conflict do nothing;
create temp table gg55 as select * from public.game_grades;
update public.game_grades set comp = 0, mega = 0 where i <= 2;
update public.wallets set pk_earned = 0 where user_id = '00000000-0000-0000-0000-0000000f5501';
update public.wallets set pk_earned = (select pk_earned from public.game_grades where i = 2) where user_id = '00000000-0000-0000-0000-0000000f5502';

create or replace function pg_temp.as_user(uid uuid, q text) returns jsonb language plpgsql as $$
declare r jsonb; begin
  perform set_config('request.jwt.claim.sub', uid::text, false);
  set local role authenticated; execute q into r; reset role; return r;
end; $$;

select pg_temp.check((pg_temp.as_user('00000000-0000-0000-0000-0000000f5501', 'select public.safari_state()')->>'locked')::boolean = false
  and (pg_temp.as_user('00000000-0000-0000-0000-0000000f5501', 'select public.safari_state()')->>'hours')::int = 24, 'Recrue : Safari ouvert, 24 h');
select pg_temp.check(pg_temp.as_user('00000000-0000-0000-0000-0000000f5501', $q$select public.safari_start(gen_random_uuid(), 1)$q$) ? 'round', 'Recrue : partie de Safari lancée');
select pg_temp.check(pg_temp.fails($q$select pg_temp.as_user('00000000-0000-0000-0000-0000000f5501', 'select public.memo_start(gen_random_uuid())')$q$, 'Collectionneur'), 'Recrue : Cartes éclair refusé (grade Collectionneur)');
select pg_temp.check(pg_temp.as_user('00000000-0000-0000-0000-0000000f5502', $q$select public.memo_start(gen_random_uuid())$q$) ? 'round', 'Collectionneur : Cartes éclair lancé');
select pg_temp.check((pg_temp.as_user('00000000-0000-0000-0000-0000000f5502', 'select public.safari_state()')->>'hours')::int = 12, 'Collectionneur : Safari toutes les 12 h');

update public.game_grades g set comp = s.comp, mega = s.mega from gg55 s where g.i = s.i;
