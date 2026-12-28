-- Tests de 063_classeur_en_ligne.sql (après 062) : classeur gardé avec le compte.
\set ON_ERROR_STOP 1
reset role;
create or replace function pg_temp.check(ok boolean, label text) returns text language plpgsql as $$
begin if ok is not true then raise exception 'ÉCHEC : %', label; end if; return 'OK ' || label; end; $$;
create or replace function pg_temp.fails(q text, msg text) returns boolean language plpgsql as $$
begin execute q; return false; exception when others then return position(msg in sqlerrm) > 0; end; $$;
grant execute on function pg_temp.check(boolean, text), pg_temp.fails(text, text) to authenticated, anon, service_role;
insert into auth.users (id, email, email_confirmed_at, created_at) values
  ('00000000-0000-0000-0000-0000000f6301', 'classeur63a@test.fr', now(), now()),
  ('00000000-0000-0000-0000-0000000f6302', 'classeur63b@test.fr', now(), now()) on conflict do nothing;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000f6301', false);
set role authenticated;
select pg_temp.check(public.binder_get(0) = '{"rev": 0}', 'rien en ligne : version 0');
select pg_temp.check(public.binder_save(0, '{"purchases":[{"id":"n1"}],"sales":[]}') = '{"ok": true, "rev": 1}', 'premier envoi');
select pg_temp.check(public.binder_get(0)->'data'->'purchases'->0->>'id' = 'n1', 'relu');
select pg_temp.check(public.binder_get(1) = '{"rev": 1}', 'déjà à jour : rien à renvoyer');
select pg_temp.check((public.binder_save(1, '{"purchases":[],"sales":[]}')->>'rev')::int = 2, 'modification : version 2');
select pg_temp.check((select not (r->>'ok')::boolean and (r->>'rev')::int = 2 and r ? 'data' from (select public.binder_save(1, '{"purchases":[{"id":"x"}],"sales":[]}') r) t), 'téléphone en retard : refusé, version du serveur renvoyée');
select pg_temp.check((select not (r->>'ok')::boolean from (select public.binder_save(0, '{"purchases":[{"id":"x"}],"sales":[]}') r) t), 'téléphone neuf : n''écrase pas le classeur');
select pg_temp.check((public.binder_save(2, '{"purchases":[],"sales":[]}')->>'rev')::int = 2, 'même contenu : pas de nouvelle version');
select pg_temp.check(pg_temp.fails($$select public.binder_save(2, '{"purchases":3}')$$, 'illisible') and pg_temp.fails($$select public.binder_save(2, null)$$, 'illisible'), 'contenu illisible refusé');
select pg_temp.check(pg_temp.fails($$select public.binder_save(2, jsonb_build_object('purchases', '[]'::jsonb, 'sales', '[]'::jsonb, 'x', repeat('a', 6000001)))$$, 'volumineux'), 'trop gros : refusé');
select pg_temp.check(pg_temp.fails('select * from public.collection_saves', 'permission denied') and pg_temp.fails('select * from public.collection_history', 'permission denied'), 'tables fermées');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000f6302', false);
select pg_temp.check(public.binder_get(0) = '{"rev": 0}', 'un autre joueur ne voit rien');
set role anon;
select pg_temp.check(pg_temp.fails('select public.binder_get(0)', 'permission denied'), 'visiteur : refusé');
reset role;
select pg_temp.check((select count(*) = 1 and min(data->'purchases'->0->>'id') = 'n1' from public.collection_history where user_id = '00000000-0000-0000-0000-0000000f6301'), 'copie du jour : état d''avant la première modification');
insert into public.collection_history select '00000000-0000-0000-0000-0000000f6301', current_date - 30 - g, '{}' from generate_series(1, 9) g;
delete from public.collection_history where user_id = '00000000-0000-0000-0000-0000000f6301' and day > current_date - 5;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000f6301', false);
select public.binder_save(2, '{"purchases":[{"id":"n2"}],"sales":[]}') is not null;
select pg_temp.check((select count(*) = 7 from public.collection_history where user_id = '00000000-0000-0000-0000-0000000f6301'), '7 copies au plus');
insert into public.collection_saves (user_id, data) values ('00000000-0000-0000-0000-0000000f6302', '{}');
select public.delete_my_account() is not null;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000f6302', false);
select public.delete_my_account() is not null;
select pg_temp.check(not exists (select 1 from public.collection_saves where user_id::text like '%f630%') and not exists (select 1 from public.collection_history where user_id::text like '%f630%'), 'compte supprimé depuis l''app : classeur et copies effacés');
