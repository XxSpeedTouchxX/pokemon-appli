-- Tests de 090_recap_dimanche.sql (après 036 et 090) : valeur envoyée par l'app, calcul, notification du dimanche, rappels, widget.
\set ON_ERROR_STOP 1
reset role;
create or replace function pg_temp.check(ok boolean, label text) returns text language plpgsql as $$
begin if ok is not true then raise exception 'ÉCHEC : %', label; end if; return 'OK ' || label; end; $$;
grant execute on function pg_temp.check(boolean, text) to authenticated, anon, service_role;
do $$ declare r record; begin
  for r in select * from (values ('00000000-0000-0000-0000-0000000f8501'::uuid, 'Recap85'), ('00000000-0000-0000-0000-0000000f8502'::uuid, 'Autre85')) v(id, ps) loop
    insert into auth.users (id, email) values (r.id, lower(r.ps) || '@test.fr') on conflict do nothing;
    update public.profiles set pseudo = r.ps, status = 'active' where id = r.id;
    if not found then insert into public.profiles (id, pseudo) values (r.id, r.ps); end if;
  end loop; end $$;
delete from public.collection_recap where user_id::text like '%f850%';
delete from public.push_alerts where user_id::text like '%f850%';
delete from public.push_subs where user_id::text like '%f850%';

-- A. L'app envoie la valeur ; le widget n'a rien tant que le serveur n'a pas calculé.
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000f8501', false);
set role authenticated;
select public.push_subscribe('https://api.push.apple.com/3/device/' || repeat('ab', 32), repeat('A', 87), repeat('A', 22));
select pg_temp.check((public.recap_set('{"rest":500,"items":[["sv08","sv08-001",120000,"Pikachu-ex"]],"on":true,"masked":false}') ->> 'token') ~ '^[0-9a-f]{48}$', 'jeton du widget rendu');
do $$ begin perform public.recap_set('{"rest":0,"items":[["a","b","c","d"]]}'); raise exception 'accepté'; exception when sqlstate '22023' then null; end $$;
do $$ begin perform count(*) from public.collection_recap; raise exception 'lisible'; exception when insufficient_privilege then null; end $$;
do $$ begin perform public.recap_todo(); raise exception 'ouvert'; exception when insufficient_privilege then null; end $$;
reset role;
create temp table tk as select token from public.collection_recap where user_id = '00000000-0000-0000-0000-0000000f8501';
grant select on tk to anon;
set role anon;
select pg_temp.check(public.widget_value((select token from tk)) is null, 'widget : rien avant le calcul');
select pg_temp.check(public.widget_value(repeat('0', 48)) is null and public.widget_value('x') is null, 'widget : mauvais jeton refusé');
reset role;

-- B. Calcul (dimanche 3 janvier 2027).
select pg_temp.check((select count(*) from public.recap_todo('2027-01-03 06:00+01') where user_id::text like '%f8501') = 1, 'jamais calculé : à faire même avant 8 h');
create temp table d as select day from public.collection_recap where user_id = '00000000-0000-0000-0000-0000000f8501';
select pg_temp.check(public.recap_store(jsonb_build_array(jsonb_build_object('uid', '00000000-0000-0000-0000-0000000f8501', 'day', (select day from d), 'v', 123400, 'v7', 120000, 'pts', '[1,2]'::jsonb, 'star', 'Pikachu-ex', 'star_d', 800, 'calc', '2027-01-03'))) = 1, 'calcul rangé');
select pg_temp.check((select count(*) from public.recap_todo('2027-01-03 12:00+01') where user_id::text like '%f8501') = 0
  and (select count(*) from public.recap_todo('2027-01-04 07:00+01') where user_id::text like '%f8501') = 0
  and (select count(*) from public.recap_todo('2027-01-04 08:00+01') where user_id::text like '%f8501') = 1, 'une fois par jour, dès 8 h');
set role anon;
select pg_temp.check((public.widget_value((select token from tk)) ->> 'v') = '123400' and (public.widget_value((select token from tk)) ->> 'd7') = '3400', 'widget : valeur et variation');
reset role;

-- C. Notification.
select pg_temp.check((select count(*) from public.push_due_extra('2027-01-03 17:55+01') where user_id::text like '%f850%') = 0, 'pas avant 18 h');
create temp table n as select * from public.push_due_extra('2027-01-03 18:05+01') where user_id::text like '%f850%';
select * from n;
select pg_temp.check((select title from n) = 'Ta collection : +34' || ' ' || '€ cette semaine', 'titre');
select pg_temp.check((select body from n) = 'Elle vaut 1' || ' ' || '234' || ' ' || '€. Ta carte star : Pikachu-ex (+8,00' || ' ' || '€).', 'texte');
select pg_temp.check((select count(*) from public.push_due_extra('2027-01-03 18:10+01') where user_id::text like '%f850%') = 0, 'une seule fois par dimanche');
update public.collection_recap set sent_on = null, masked = true;
select pg_temp.check((select body !~ '€' and title !~ '€' from public.push_due_extra('2027-01-03 19:00+01') where user_id::text like '%f850%'), 'montants masqués');
update public.collection_recap set sent_on = null, masked = false, v = 110000;
select pg_temp.check((select title like '%−100' || ' ' || '€%' from public.push_due_extra('2027-01-03 19:00+01') where user_id::text like '%f850%'), 'baisse');
update public.collection_recap set sent_on = null, enabled = false;
select pg_temp.check((select count(*) from public.push_due_extra('2027-01-03 19:00+01') where user_id::text like '%f850%') = 0, 'case décochée');
update public.collection_recap set enabled = true, calc_day = '2027-01-04';
select pg_temp.check((select count(*) from public.push_due_extra('2027-01-04 19:00+01') where user_id::text like '%f850%') = 0, 'pas le lundi');

-- D. Rappels des sorties.
insert into public.push_alerts values ('00000000-0000-0000-0000-0000000f8501', 'vieux', (now() at time zone 'Europe/Paris')::date, 'Déjà parti', '', now());
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000f8501', false);
set role authenticated;
select pg_temp.check((public.push_alerts_set(jsonb_build_array(
  jsonb_build_object('k', 'vieux', 'd', (now() at time zone 'Europe/Paris')::date, 't', 'Encore', 'b', ''),
  jsonb_build_object('k', 'rel', 'd', (now() at time zone 'Europe/Paris')::date + 3, 't', 'C’est sorti', 'b', 'Texte'),
  jsonb_build_object('k', 'loin', 'd', '2020-01-01', 't', 'Passé', 'b', ''))) ->> 'n') = '1', 'rappels : passés et déjà envoyés ignorés');
reset role;
create temp table a as select * from public.push_due_extra((((now() at time zone 'Europe/Paris')::date + 3) + time '10:05') at time zone 'Europe/Paris') where user_id::text like '%f850%' and kind like 'alert-%';
select pg_temp.check((select count(*) from a) = 1 and (select title from a) = 'C’est sorti', 'rappel envoyé le jour dit');
select pg_temp.check((select count(*) from public.push_due_extra((((now() at time zone 'Europe/Paris')::date + 3) + time '10:10') at time zone 'Europe/Paris') where user_id::text like '%f850%' and kind like 'alert-%') = 0, 'une seule fois');
set role authenticated;
select public.delete_my_account();
reset role;
select pg_temp.check((select count(*) from public.collection_recap where user_id::text like '%f850%') + (select count(*) from public.push_alerts where user_id::text like '%f850%') = 0, 'effacé avec le compte');
