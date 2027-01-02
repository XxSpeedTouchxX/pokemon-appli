-- Tests de 075_pages_vues.sql (base où 001 à 007 au moins, puis 075, sont installés).
\set ON_ERROR_STOP 1
reset role;
create or replace function pg_temp.check(ok boolean, label text) returns text language plpgsql as $$
begin if ok is not true then raise exception 'ÉCHEC : %', label; end if; return 'OK ' || label; end; $$;
create or replace function pg_temp.as_role(r text, q text) returns text language plpgsql as $$
declare v text; begin execute 'set local role ' || r; execute q into v; reset role; return v; end; $$;
create or replace function pg_temp.fails(r text, q text, msg text) returns boolean language plpgsql as $$
begin perform pg_temp.as_role(r, q); return false; exception when others then return position(msg in sqlerrm) > 0; end; $$;
select set_config('request.jwt.claim.sub', '', false);
delete from public.page_totals;
select pg_temp.check((select array_agg(column_name::text order by ordinal_position) = '{day,page,opens,secs}' from information_schema.columns where table_schema = 'public' and table_name = 'page_totals'), 'jour, page, ouvertures, secondes : rien sur la personne');
select pg_temp.check(pg_temp.as_role('anon', $$select public.page_count('[{"p":"home","o":1,"s":10},{"p":"scan","o":2,"s":40}]')$$) = 'true', 'envoi sans compte accepté');
select pg_temp.as_role('anon', $$select public.page_count('[{"p":"home","o":1,"s":5},{"p":"home","o":0,"s":5}]')$$);
select pg_temp.check((select count(*) = 2 and sum(opens) = 4 and sum(secs) = 60 from public.page_totals), 'totaux additionnés, une ligne par page et par jour');
select pg_temp.as_role('anon', $$select public.page_count('[{"p":"<b>","o":1,"s":5},{"p":"home","o":"x","s":5},{"p":"home","o":1,"s":-4},{"p":"home"},7,{"p":"jeux","o":0,"s":0}]')$$);
select pg_temp.check((select count(*) = 2 and sum(secs) = 60 from public.page_totals), 'lignes abîmées ou vides ignorées');
select pg_temp.as_role('anon', $$select public.page_count('[{"p":"jeux","o":99999,"s":999999}]')$$);
select pg_temp.check((select opens = 100 and secs = 7200 from public.page_totals where page = 'jeux'), 'envoi plafonné');
select pg_temp.check(pg_temp.fails('anon', 'select public.page_count(''{}'')', 'illisible') and pg_temp.fails('anon', 'select public.page_count(null)', 'illisible'), 'envoi illisible refusé');
select pg_temp.as_role('anon', $$select public.page_count((select jsonb_agg(jsonb_build_object('p', 'x' || i, 'o', 1, 's', 1)) from generate_series(1, 60) i))$$);
select pg_temp.as_role('anon', $$select public.page_count((select jsonb_agg(jsonb_build_object('p', 'y' || i, 'o', 1, 's', 1)) from generate_series(1, 60) i))$$);
select pg_temp.as_role('anon', $$select public.page_count('[{"p":"zz","o":1,"s":1},{"p":"scan","o":1,"s":1}]')$$);
select pg_temp.check((select count(*) filter (where page = 'zz') = 0 and sum(opens) filter (where page = 'scan') = 3 from public.page_totals), 'au-delà de 80 pages : aucune nouvelle, les connues comptent encore');
select pg_temp.check(pg_temp.fails('anon', 'select count(*) from public.page_totals', 'permission') and pg_temp.fails('authenticated', 'select count(*) from public.page_totals', 'permission'), 'table illisible directement');
select pg_temp.check(pg_temp.fails('anon', 'select public.admin_page_totals(7)', 'permission') and pg_temp.fails('authenticated', 'select public.admin_page_totals(7)', 'Réservé aux admins'), 'totaux refusés à un visiteur et à un joueur');
delete from public.page_totals where page ~ '^[xy]\d';
insert into public.page_totals values ((now() at time zone 'Europe/Paris')::date - 3, 'home', 10, 100), ((now() at time zone 'Europe/Paris')::date - 20, 'home', 50, 500), ((now() at time zone 'Europe/Paris')::date - 900, 'home', 1, 1);
select pg_temp.as_role('anon', $$select public.page_count('[{"p":"home","o":1,"s":1}]')$$);
select pg_temp.check((select min(day) = (now() at time zone 'Europe/Paris')::date - 20 from public.page_totals), 'effacé après 25 mois');
-- Admin déverrouillé : is_admin() remplacé le temps du test.
begin;
create or replace function public.is_admin() returns boolean language sql stable security definer set search_path = '' as 'select true';
select pg_temp.check((select j->'pages' @> '[{"p":"home","opens":3,"secs":21}]' and j->>'n' = '1' from (select pg_temp.as_role('authenticated', 'select public.admin_page_totals(1)')::jsonb j) z), 'aujourd''hui seulement');
select pg_temp.check((select j->'pages' @> '[{"p":"home","opens":13,"secs":121}]' and j->>'n' = '7' and j->'pages'->0->>'p' = 'jeux' from (select pg_temp.as_role('authenticated', 'select public.admin_page_totals(7)')::jsonb j) z), '7 jours, de la plus ouverte à la moins ouverte');
select pg_temp.check((select j->'pages' @> '[{"p":"home","opens":63,"secs":621}]' and j->>'n' = '21' from (select pg_temp.as_role('authenticated', 'select public.admin_page_totals(30)')::jsonb j) z), '30 jours : moyenne sur les 21 jours mesurés');
rollback;
