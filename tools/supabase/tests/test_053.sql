-- Tests de 053_vitrine_verrou.sql (base où 001 à 052 puis 053 sont installés).
\set ON_ERROR_STOP 1
reset role;
create or replace function pg_temp.check(ok boolean, label text) returns text language plpgsql as $$
begin if not ok then raise exception 'ÉCHEC : %', label; end if; return 'OK ' || label; end; $$;
grant execute on function pg_temp.check(boolean, text) to authenticated;
create or replace function pg_temp.fails(q text, msg text) returns boolean language plpgsql as $$
begin execute q; return false; exception when others then return position(msg in sqlerrm) > 0; end; $$;
grant execute on function pg_temp.fails(text, text) to authenticated;

select pg_temp.check(obj_description('public.vitrine_open()'::regprocedure, 'pg_proc') like '053%', '053 installé (repère de 000_verifier.sql)');

-- r : Recrue ; d : Dresseur Pokémon ; p : Recrue avec DropiPass.
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000f5301', 'recrue53@gmail.com'),
  ('00000000-0000-0000-0000-0000000f5302', 'dresseur53@gmail.com'), ('00000000-0000-0000-0000-0000000f5303', 'pass53@gmail.com') on conflict do nothing;
update public.profiles set pseudo = 'R53' || right(id::text, 1), age_range = '25-35' where id in ('00000000-0000-0000-0000-0000000f5301', '00000000-0000-0000-0000-0000000f5302', '00000000-0000-0000-0000-0000000f5303');
create temp table gg53 as select * from public.game_grades;
update public.game_grades set comp = 0, mega = 0 where i <= 3;
update public.wallets set pk_earned = 0 where user_id in ('00000000-0000-0000-0000-0000000f5301', '00000000-0000-0000-0000-0000000f5303');
update public.wallets set pk_earned = (select pk_earned from public.game_grades where i = 3) where user_id = '00000000-0000-0000-0000-0000000f5302';
insert into public.premium (user_id, status, period_end) values ('00000000-0000-0000-0000-0000000f5303', 'active', now() + interval '20 days')
  on conflict (user_id) do update set status = 'active', period_end = excluded.period_end;

select pg_temp.check(not public._vitrine_open('00000000-0000-0000-0000-0000000f5301'), 'Recrue sans DropiPass : vitrine fermée');
select pg_temp.check(public._vitrine_open('00000000-0000-0000-0000-0000000f5302'), 'Dresseur Pokémon : vitrine ouverte');
select pg_temp.check(public._vitrine_open('00000000-0000-0000-0000-0000000f5303'), 'DropiPass : vitrine ouverte');

create or replace function pg_temp.set_as(uid uuid, items jsonb) returns jsonb language plpgsql as $$
declare r jsonb; begin
  perform set_config('request.jwt.claim.sub', uid::text, false);
  set local role authenticated; r := public.showcase_set(items); reset role; return r;
end; $$;
create or replace function pg_temp.open_as(uid uuid) returns boolean language plpgsql as $$
declare r boolean; begin
  perform set_config('request.jwt.claim.sub', uid::text, false);
  set local role authenticated; r := public.vitrine_open(); reset role; return r;
end; $$;
select pg_temp.check(not pg_temp.open_as('00000000-0000-0000-0000-0000000f5301') and pg_temp.open_as('00000000-0000-0000-0000-0000000f5302'), 'vitrine_open() lu par l''app');

select pg_temp.check(pg_temp.fails($q$select pg_temp.set_as('00000000-0000-0000-0000-0000000f5301', '[{"ref":"a","card_id":"sv1-1","trade":true}]')$q$, 'Dresseur Pokémon ou avec le DropiPass'), 'Recrue : ajout refusé');
select pg_temp.check((pg_temp.set_as('00000000-0000-0000-0000-0000000f5301', '[]')->>'ok')::boolean, 'Recrue : vitrine vide acceptée (retirer ses cartes)');
select pg_temp.check((pg_temp.set_as('00000000-0000-0000-0000-0000000f5302', '[{"ref":"a","card_id":"sv1-1","trade":true}]')->>'n')::int = 1, 'Dresseur Pokémon : carte ajoutée');
select pg_temp.check((pg_temp.set_as('00000000-0000-0000-0000-0000000f5303', '[{"ref":"a","card_id":"sv1-1","trade":true}]')->>'n')::int = 1, 'DropiPass : carte ajoutée');
-- DropiPass fini : plus d'ajout.
update public.premium set period_end = now() - interval '10 days' where user_id = '00000000-0000-0000-0000-0000000f5303';
select pg_temp.check(pg_temp.fails($q$select pg_temp.set_as('00000000-0000-0000-0000-0000000f5303', '[{"ref":"b","card_id":"sv1-2","trade":true}]')$q$, 'DropiPass'), 'DropiPass fini : ajout refusé');
set role authenticated;
select pg_temp.check(pg_temp.fails('select public._vitrine_open(auth.uid())', 'permission'), '_vitrine_open interdite aux joueurs');
reset role;
update public.game_grades g set comp = s.comp, mega = s.mega from gg53 s where s.i = g.i;
