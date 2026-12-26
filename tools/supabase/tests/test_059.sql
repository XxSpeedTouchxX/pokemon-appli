-- Tests de 059_temps_par_page.sql (base où 001 à 025 au moins, puis 059, sont installés).
\set ON_ERROR_STOP 1
reset role;
create or replace function pg_temp.check(ok boolean, label text) returns text language plpgsql as $$
begin if ok is not true then raise exception 'ÉCHEC : %', label; end if; return 'OK ' || label; end; $$;
create or replace function pg_temp.fails(q text, msg text) returns boolean language plpgsql as $$
begin execute q; return false; exception when others then return position(msg in sqlerrm) > 0; end; $$;
-- Appel comme le ferait l'app, sous l'identité d'un joueur.
create or replace function pg_temp.act(uid uuid, q text) returns text language plpgsql as $$
declare r text; begin
  perform set_config('request.jwt.claim.sub', uid::text, false);
  set local role authenticated; execute q into r; reset role; return r;
end; $$;
\set a '''00000000-0000-0000-0000-0000000f5901'''
\set b '''00000000-0000-0000-0000-0000000f5902'''
\set m '''00000000-0000-0000-0000-0000000f5903'''
\set x '''00000000-0000-0000-0000-0000000f5904'''
insert into auth.users (id, email) values (:a, 'a59@gmail.com'), (:b, 'b59@gmail.com'), (:m, 'm59@gmail.com'), (:x, 'x59@gmail.com') on conflict do nothing;
update public.profiles set pseudo = 'P59' || right(id::text, 1), age_range = '25-35' where id in (:a, :b, :x);
update public.profiles set pseudo = 'P593', age_range = 'u15' where id = :m;
update public.profiles set role = 'admin' where id = :x;
delete from public.page_visits; delete from public.usage_consents;

select pg_temp.check((pg_temp.act(:a, 'select public.usage_state()')::jsonb) = '{"ok": null, "allowed": true}', 'jamais demandé : ok vide, question possible');
select pg_temp.check(pg_temp.act(:a, $$select public.page_track('abcdefgh01', '[{"n":0,"p":"home","s":10}]')$$) = 'false' and not exists (select 1 from public.page_visits), 'sans accord : rien d''enregistré');
select pg_temp.check((pg_temp.act(:m, 'select public.usage_state()')::jsonb->>'allowed') = 'false', 'moins de 15 ans : question jamais posée');
select pg_temp.check(pg_temp.fails($$select pg_temp.act('00000000-0000-0000-0000-0000000f5903', 'select public.usage_consent(true)')$$, '15 ans'), 'moins de 15 ans : accord refusé par le serveur');
select pg_temp.check(pg_temp.act(:m, $$select public.page_track('abcdefgh01', '[{"n":0,"p":"home","s":10}]')$$) = 'false', 'moins de 15 ans : rien d''enregistré');
select pg_temp.check((pg_temp.act(:a, 'select public.usage_consent(true)')::jsonb->>'ok') = 'true', 'accord accepté');
select pg_temp.check((select ok and at is not null from public.usage_consents where user_id = :a), 'accord gardé avec sa date');
select pg_temp.act(:b, 'select public.usage_consent(true)');
select pg_temp.act(:x, 'select public.usage_consent(true)');
select pg_temp.check(pg_temp.act(:a, $$select public.page_track('abcdefgh01', '[{"n":0,"p":"home","s":10},{"n":1,"p":"dropipass","s":4}]')$$) = 'true', 'avec accord : visites enregistrées');
select pg_temp.act(:a, $$select public.page_track('abcdefgh01', '[{"n":1,"p":"dropipass","s":20},{"n":2,"p":"home","s":30}]')$$);
select pg_temp.check((select count(*) = 3 and sum(secs) = 60 from public.page_visits where user_id = :a), 'visite renvoyée : temps mis à jour, jamais compté deux fois');
select pg_temp.act(:a, $$select public.page_track('abcdefgh01', '[{"n":1,"p":"dropipass","s":3},{"n":2,"p":"games","s":900}]')$$);
select pg_temp.check((select sum(secs) = 60 from public.page_visits where user_id = :a), 'envoi en retard ou page différente : ignoré');
select pg_temp.act(:a, $$select public.page_track('abcdefgh01', '[{"n":7,"p":"<b>","s":5},{"n":"x","p":"home","s":5},{"n":8,"p":"home","s":-4},{"p":"home"},7]')$$);
select pg_temp.check((select count(*) = 3 from public.page_visits where user_id = :a), 'lignes abîmées ignorées');
select pg_temp.check(pg_temp.fails($$select pg_temp.act('00000000-0000-0000-0000-0000000f5901', $q$select public.page_track('COURT', '[]')$q$)$$, 'illisible'), 'séance illisible refusée');
select pg_temp.act(:b, $$select public.page_track('bbbbbbbb01', '[{"n":0,"p":"home","s":20},{"n":1,"p":"scan","s":99999}]')$$);
select pg_temp.check((select secs = 7200 from public.page_visits where user_id = :b and n = 1), 'temps plafonné à 2 h par visite');
select pg_temp.act(:x, $$select public.page_track('xxxxxxxx01', '[{"n":0,"p":"home","s":500}]')$$);

select pg_temp.check(pg_temp.fails($$select pg_temp.act('00000000-0000-0000-0000-0000000f5901', 'select public.admin_pages(7)')$$, 'Réservé aux admins'), 'chiffres refusés à un joueur');
select pg_temp.check(pg_temp.fails($$select pg_temp.act('00000000-0000-0000-0000-0000000f5901', $q$select public.admin_player_pages('00000000-0000-0000-0000-0000000f5902')$q$)$$, 'Réservé aux admins'), 'pages d''un autre joueur refusées');
select pg_temp.check(pg_temp.fails($$select pg_temp.act('00000000-0000-0000-0000-0000000f5901', 'select count(*) from public.page_visits')$$, 'permission'), 'table illisible directement');
-- Admin déverrouillé : is_admin() remplacé le temps du test (son mot de passe est testé en 007).
begin;
create or replace function public.is_admin() returns boolean language sql stable security definer set search_path = '' as 'select true';
create temp table r59 as select pg_temp.act(:x, 'select public.admin_pages(7)')::jsonb as j;
select pg_temp.check((select j->>'yes' = '2' and j->>'no' = '0' and j->>'users' = '2' and j->>'sessions' = '2' from r59), 'accords, joueurs et séances (sans les admins)');
create temp table h59 as select e from r59, jsonb_array_elements(j->'pages') e where e->>'p' = 'home';
select pg_temp.check((select e->>'visits' = '3' and e->>'users' = '2' and e->>'total' = '60' and (e->>'med')::numeric = 20 from h59), 'accueil : 3 visites, 2 joueurs, 60 s, temps typique 20 s');
select pg_temp.check((select e->>'exits' = '1' from h59), 'accueil : 1 départ');
select pg_temp.check((select e->'next' = '[{"n": 1, "p": "dropipass"}, {"n": 1, "p": "scan"}]' and e->'prev' = '[{"n": 1, "p": "dropipass"}]' from h59), 'pages d''après et d''avant');
select pg_temp.check((select x->'pages'->0->>'p' = 'scan' and x->>'ok' = 'true' from (select pg_temp.act(:x, $$select public.admin_player_pages('00000000-0000-0000-0000-0000000f5902')$$)::jsonb as x) z), 'pages d''un joueur, de la plus longue à la plus courte');
rollback;
update public.page_visits set at = now() - interval '91 days' where user_id = :b;
select pg_temp.act(:a, $$select public.page_track('abcdefgh02', '[{"n":0,"p":"home","s":1}]')$$);
select pg_temp.check(not exists (select 1 from public.page_visits where user_id = :b), 'effacé après 90 jours');
select pg_temp.act(:a, 'select public.usage_consent(false)');
select pg_temp.check(not exists (select 1 from public.page_visits where user_id = :a) and (select not ok from public.usage_consents where user_id = :a), 'accord retiré : tout est effacé');
select pg_temp.check(pg_temp.act(:a, $$select public.page_track('abcdefgh03', '[{"n":0,"p":"home","s":9}]')$$) = 'false', 'accord retiré : plus rien d''enregistré');
select pg_temp.check((select count(*) = 2 from pg_constraint where conrelid in ('public.page_visits'::regclass, 'public.usage_consents'::regclass) and contype = 'f' and confrelid = 'auth.users'::regclass and confdeltype = 'c'), 'compte supprimé : accord et mesures effacés avec lui');
