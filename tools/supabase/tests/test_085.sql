-- Tests de 085_classeur_copies.sql (base de test : mock_supabase.sql, 001, 065, 085).
\set ON_ERROR_STOP 1
reset role;
create or replace function pg_temp.check(ok boolean, label text) returns text language plpgsql as $$
begin if ok is not true then raise exception 'ÉCHEC : %', label; end if; return 'OK ' || label; end; $$;
create or replace function pg_temp.as_role(r text, q text) returns text language plpgsql as $$
declare v text; begin execute 'set local role ' || r; execute q into v; reset role; return v; end; $$;
create or replace function pg_temp.fails(r text, q text, msg text) returns boolean language plpgsql as $$
begin perform pg_temp.as_role(r, q); return false; exception when others then return position(msg in sqlerrm) > 0; end; $$;
create or replace function pg_temp.b(n int) returns jsonb language sql as $$
  select jsonb_build_object('purchases', coalesce((select jsonb_agg(jsonb_build_object('id', 'n' || i, 'lines', jsonb_build_array(jsonb_build_object('pid', 'c' || i, 'qty', 2)))) from generate_series(1, n) i), '[]'), 'sales', '[]'::jsonb) $$;
create or replace function pg_temp.save(rev int, n int) returns jsonb language sql as $$ select public.binder_save(rev, pg_temp.b(n)) $$;
insert into auth.users (id, email) values ('76000000-0000-0000-0000-000000000001', 'a76@test.fr'), ('76000000-0000-0000-0000-000000000002', 'b76@test.fr') on conflict do nothing;
delete from public.collection_saves; delete from public.collection_history;
select set_config('request.jwt.claim.sub', '76000000-0000-0000-0000-000000000001', false);
select pg_temp.check(public.binder_count(pg_temp.b(5)) = 10 and public.binder_count('{}') = 0 and public.binder_count('{"purchases":[{"lines":[{"qty":"x"}]},{}]}') = 1, 'nombre de cartes');
select pg_temp.check((pg_temp.save(0, 3)->>'rev')::int = 1 and (pg_temp.save(1, 30)->>'rev')::int = 2 and (pg_temp.save(2, 0)->>'rev')::int = 3, 'trois versions le même jour');
select pg_temp.check((select public.binder_count(data) = 60 from public.collection_history), 'copie du jour : la plus complète, pas la première');
select pg_temp.check((pg_temp.save(3, 4)->>'ok')::boolean, 'classeur vidé puis un ajout');
select pg_temp.check((select public.binder_count(data) = 60 from public.collection_history), 'un classeur vidé ne remplace pas la copie');
select pg_temp.check((pg_temp.save(1, 1)->>'ok') = 'false', 'téléphone en retard : toujours refusé');
insert into public.collection_history select '76000000-0000-0000-0000-000000000001', current_date - i, pg_temp.b(case when i = 40 then 90 else i end) from generate_series(31, 40) i;
update public.collection_saves set data = pg_temp.b(50);
select pg_temp.check((pg_temp.save(4, 5)->>'ok')::boolean, 'nouvelle version');
select pg_temp.check((select count(*) = 8 and min(day) = current_date - 40 from public.collection_history), '7 derniers jours et la plus complète de toutes');
select pg_temp.check((select jsonb_array_length(h) = 8 and h->0->>'n' = '100' from (select pg_temp.as_role('authenticated', 'select public.binder_history()')::jsonb h) z), 'liste des copies, la plus récente d''abord');
select pg_temp.check(public.binder_count(public.binder_history_get(current_date - 40)) = 180, 'relecture d''une copie');
select set_config('request.jwt.claim.sub', '76000000-0000-0000-0000-000000000002', false);
select pg_temp.check(public.binder_history() = '[]' and public.binder_history_get(current_date - 40) is null, 'jamais les copies d''un autre joueur');
select pg_temp.check(pg_temp.fails('anon', 'select public.binder_history()', 'permission') and pg_temp.fails('authenticated', 'select public.binder_count(''{}'')', 'permission'), 'fermé aux visiteurs');
