-- Tests de 049_alerte_cherche_tous.sql (après 033, 036, 047 et 049) : la notification « Je la cherche » nomme tous les
-- dresseurs qui proposent la carte, une seule notification par carte.
\set ON_ERROR_STOP 1
reset role;
create or replace function pg_temp.check(ok boolean, label text) returns text language plpgsql as $$
begin if not ok then raise exception 'ÉCHEC : %', label; end if; return 'OK ' || label; end; $$;
grant execute on function pg_temp.check(boolean, text) to authenticated, anon;
-- Comptes : C (cherche), A, B, E, F, G (proposent), dans cet ordre.
do $$ declare r record; begin
  for r in select * from (values ('00000000-0000-0000-0000-0000000f4900'::uuid, 'Chercheur49'), ('00000000-0000-0000-0000-0000000f4901'::uuid, 'Alice49'),
                                  ('00000000-0000-0000-0000-0000000f4902'::uuid, 'Bruno49'), ('00000000-0000-0000-0000-0000000f4903'::uuid, 'Emma49'),
                                  ('00000000-0000-0000-0000-0000000f4904'::uuid, 'Fanny49'), ('00000000-0000-0000-0000-0000000f4905'::uuid, 'Gael49')) v(id, ps) loop
    insert into auth.users (id, email) values (r.id, lower(r.ps) || '@test.fr') on conflict do nothing;
    update public.profiles set pseudo = r.ps, age_range = '25-35', status = 'active' where id = r.id;
    if not found then insert into public.profiles (id, pseudo, age_range) values (r.id, r.ps, '25-35'); end if;
  end loop; end $$;
delete from public.want_alerts where user_id::text like '%f490%' or seller::text like '%f490%';
delete from public.wants where user_id::text like '%f490%';
delete from public.showcase where user_id::text like '%f490%';
delete from public.push_sent where user_id::text like '%f490%';
delete from public.push_subs where user_id::text like '%f490%';

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000f4900', false);
set role authenticated;
select public.wants_set(array['tst-049']);
select public.push_subscribe('https://fcm.googleapis.com/fcm/send/c49', repeat('F', 87), repeat('e', 22));
reset role;
create or replace function pg_temp.offer(u text, at timestamptz) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', u, false);
  set local role authenticated;
  perform public.showcase_set('[{"ref":"tst-049|FR|NM|","card_id":"tst-049","name":"Pikachu-ex","lang":"FR","cond":"NM","trade":true}]');
  reset role;
  update public.showcase set updated_at = at where user_id = u::uuid;
  update public.want_alerts set created_at = at where seller = u::uuid;
end; $$;

-- A. Un seul dresseur : texte de 047.
select pg_temp.offer('00000000-0000-0000-0000-0000000f4901', '2026-12-05 13:50:00+01');
create temp table n1 as select * from public.push_due('2026-12-05 14:00:00+01') where kind = 'want' and user_id = '00000000-0000-0000-0000-0000000f4900';
select pg_temp.check((select count(*) from n1) = 1, 'un dresseur : une notification');
select pg_temp.check((select body from n1) = 'Pikachu-ex est dans la vitrine de Alice49. Entre en contact pour l’échanger ou l’acheter.', 'un dresseur : « est dans la vitrine de Alice49 »');

-- B. Deux dresseurs en même temps : une seule notification qui les nomme tous les deux.
delete from public.push_sent where user_id::text like '%f490%';
update public.want_alerts set seen_at = null where user_id::text like '%f490%';
select pg_temp.offer('00000000-0000-0000-0000-0000000f4902', '2026-12-05 13:55:00+01');
create temp table n2 as select * from public.push_due('2026-12-05 14:00:00+01') where kind = 'want' and user_id = '00000000-0000-0000-0000-0000000f4900';
select pg_temp.check((select count(*) from n2) = 1, 'deux dresseurs : une seule notification pour la carte');
select pg_temp.check((select body from n2) = 'Pikachu-ex est dispo chez Bruno49 et Alice49. Entre en contact pour l’échanger ou l’acheter.', 'deux dresseurs : « dispo chez Bruno49 et Alice49 » (plus récent d''abord)');
select pg_temp.check((select url from n2) = './?cherche=tst-049', 'lien vers les propositions de la carte');

-- C. Un troisième arrive 1 h après : pas de nouvelle notification avant 6 h ; après 6 h, elle nomme les trois.
select pg_temp.offer('00000000-0000-0000-0000-0000000f4903', '2026-12-05 14:55:00+01');
select pg_temp.check((select count(*) from public.push_due('2026-12-05 15:00:00+01') where kind = 'want' and user_id = '00000000-0000-0000-0000-0000000f4900') = 0, 'nouveau dresseur 1 h après : pas de nouvelle notification (6 h)');
create temp table n3 as select * from public.push_due('2026-12-05 20:30:00+01') where kind = 'want' and user_id = '00000000-0000-0000-0000-0000000f4900';
select pg_temp.check((select count(*) from n3) = 1 and (select body from n3) = 'Pikachu-ex est dispo chez Emma49, Bruno49 et Alice49. Entre en contact pour l’échanger ou l’acheter.', 'après 6 h : « dispo chez Emma49, Bruno49 et Alice49 »');

-- D. Cinq dresseurs : 3 pseudos puis « et 2 autres ».
select pg_temp.offer('00000000-0000-0000-0000-0000000f4904', '2026-12-06 10:00:00+01');
select pg_temp.offer('00000000-0000-0000-0000-0000000f4905', '2026-12-06 10:01:00+01');
create temp table n4 as select * from public.push_due('2026-12-06 10:05:00+01') where kind = 'want' and user_id = '00000000-0000-0000-0000-0000000f4900';
select pg_temp.check((select body from n4) = 'Pikachu-ex est dispo chez Gael49, Fanny49, Emma49 et 2 autres. Entre en contact pour l’échanger ou l’acheter.', 'cinq dresseurs : 3 pseudos et « 2 autres »');

-- E. Un dresseur qui retire sa carte n'est plus nommé ; l'app reçoit la liste des dresseurs.
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000f4905', false);
set role authenticated; select public.showcase_set('[]'); reset role;
select pg_temp.check(public._want_text('00000000-0000-0000-0000-0000000f4900', 'tst-049', 'Pikachu-ex') like 'Pikachu-ex est dispo chez Fanny49, Emma49, Bruno49 et 1 autre.%', 'carte retirée : dresseur plus nommé (« et 1 autre »)');
update public.want_alerts set seen_at = null where user_id = '00000000-0000-0000-0000-0000000f4900';
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000f4900', false);
set role authenticated;
create temp table t1 as select public.want_alerts_take() as j;
select pg_temp.check(jsonb_array_length((select j from t1)) = 1, 'app : une alerte par carte');
select pg_temp.check(jsonb_array_length((select j->0->'sellers' from t1)) = 4 and (select j->0->'sellers'->0->>'pseudo' from t1) = 'Fanny49', 'app : les 4 dresseurs qui la proposent, plus récent d''abord');
select pg_temp.check(not exists (select 1 from jsonb_array_elements((select j->0->'sellers' from t1)) e where e->>'id' = '00000000-0000-0000-0000-0000000f4900'), 'app : jamais moi-même dans la liste');
reset role;

-- F. Moi aussi je la propose : je ne suis jamais nommé.
select pg_temp.offer('00000000-0000-0000-0000-0000000f4900', '2026-12-06 11:00:00+01');
select pg_temp.check(position('Chercheur49' in public._want_text('00000000-0000-0000-0000-0000000f4900', 'tst-049', 'Pikachu-ex')) = 0, 'ma propre vitrine : jamais nommé');

delete from public.want_alerts where user_id::text like '%f490%' or seller::text like '%f490%';
delete from public.wants where user_id::text like '%f490%';
delete from public.showcase where user_id::text like '%f490%';
delete from public.push_sent where user_id::text like '%f490%';
delete from public.push_subs where user_id::text like '%f490%';
select 'test_049 : tout est OK';
