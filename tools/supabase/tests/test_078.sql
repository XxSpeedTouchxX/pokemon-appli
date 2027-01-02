-- Tests de 078_rapport_bugs.sql (base où 001 à 007 au moins, puis 078, sont installés).
\set ON_ERROR_STOP 1
reset role;
create or replace function pg_temp.check(ok boolean, label text) returns text language plpgsql as $$
begin if ok is not true then raise exception 'ÉCHEC : %', label; end if; return 'OK ' || label; end; $$;
create or replace function pg_temp.as_role(r text, q text) returns text language plpgsql as $$
declare v text; begin execute 'set local role ' || r; execute q into v; reset role; return v; end; $$;
create or replace function pg_temp.fails(r text, q text, msg text) returns boolean language plpgsql as $$
begin perform pg_temp.as_role(r, q); return false; exception when others then return position(msg in sqlerrm) > 0; end; $$;
select set_config('request.jwt.claim.sub', '', false);
delete from public.bug_totals; delete from public.bug_mails;
select pg_temp.check((select array_agg(column_name::text order by ordinal_position) = '{day,kind,msg,place,page,version,device,hits,opens}' from information_schema.columns where table_schema = 'public' and table_name = 'bug_totals'), 'rien sur la personne dans la table');
create or replace function pg_temp.send(b text, v text default 'v600', d text default 'iPhone · iOS 26 · Safari') returns text language sql as $$
  select pg_temp.as_role('anon', format('select public.bug_count(%L, %L, %L)', v, d, b)); $$;
select pg_temp.check(pg_temp.send('[{"k":"js","m":"TypeError : x is null","w":"app.js:3:120","p":"scan","n":2,"o":1}]') = 'true', 'envoi sans compte accepté');
select pg_temp.send('[{"k":"js","m":"TypeError : x is null","w":"app.js:3:120","p":"scan","n":3,"o":0}]');
select pg_temp.check((select count(*) = 1 and sum(hits) = 5 and sum(opens) = 1 from public.bug_totals), 'même bug additionné sur une seule ligne');
select pg_temp.send('[{"k":"x","m":"a","p":"scan","n":1,"o":1},{"k":"js","m":"","p":"scan","n":1,"o":1},{"k":"js","m":"a","p":"<b>","n":1,"o":1},{"k":"js","m":"a","w":"http://x/a.js?u=1","p":"scan","n":1,"o":1},{"k":"js","m":"a","p":"scan","n":"x","o":1},{"k":"js","m":"a","p":"scan","n":0,"o":1},7]');
select pg_temp.check((select count(*) = 1 from public.bug_totals), 'lignes abîmées ignorées');
select pg_temp.send('[{"k":"js","m":"<b>lea@test.fr a https://x.fr/abc 0612345678","p":"home","n":9999,"o":9}]');
select pg_temp.check((select msg !~ '[<>@]|http|\d{4}' and hits = 50 and opens = 1 from public.bug_totals where page = 'home'), 'e-mail, adresse, numéro et balise retirés, compte plafonné : ' || (select msg from public.bug_totals where page = 'home'));
select pg_temp.check(pg_temp.fails('anon', 'select public.bug_count(''v'', ''d'', ''{}'')', 'illisible') and pg_temp.fails('anon', 'select public.bug_count(''v 1'', ''d'', ''[]'')', 'illisible') and pg_temp.fails('anon', 'select public.bug_count(''v'', ''Mozilla/5.0 (x)'', ''[]'')', 'illisible') and pg_temp.fails('anon', 'select public.bug_count(null, null, null)', 'illisible'), 'envoi illisible ou nom de navigateur entier refusés');
select pg_temp.send((select jsonb_agg(jsonb_build_object('k', 'js', 'm', 'faux ' || i, 'p', 'x', 'n', 1, 'o', 1))::text from generate_series(1, 20) i), 'w' || v) from generate_series(1, 20) v;
select pg_temp.send('[{"k":"js","m":"TypeError : x is null","w":"app.js:3:120","p":"scan","n":1,"o":1}]');
select pg_temp.check((select count(*) = 300 and sum(hits) filter (where page = 'scan') = 6 from public.bug_totals), '300 lignes au plus par jour, les bugs connus comptent encore');
select pg_temp.check(pg_temp.fails('anon', 'select count(*) from public.bug_totals', 'permission') and pg_temp.fails('authenticated', 'select count(*) from public.bug_totals', 'permission'), 'table illisible directement');
select pg_temp.check(pg_temp.fails('anon', 'select public.admin_bugs(7)', 'permission') and pg_temp.fails('authenticated', 'select public.admin_bugs(7)', 'Réservé aux admins') and pg_temp.fails('authenticated', 'select public.bug_list(current_date, current_date)', 'permission') and pg_temp.fails('anon', 'select public.bug_mail_claim()', 'permission') and pg_temp.fails('authenticated', 'select public.bug_mail_release(current_date)', 'permission'), 'liste et e-mail refusés à un visiteur et à un joueur');
delete from public.bug_totals where page = 'x';
insert into public.bug_totals select (now() at time zone 'Europe/Paris')::date - n, 'js', 'TypeError : x is null', '', 'home', 'v599', 'Android · Chrome 140', 4, 3 from unnest('{1,10,200}'::int[]) n;
insert into public.bug_totals values ((now() at time zone 'Europe/Paris')::date - 1, 'affichage', 'Hier seulement', '', 'jeux', 'v599', 'Android · Chrome 140', 1, 1);
begin;
create or replace function public.is_admin() returns boolean language sql stable security definer set search_path = '' as 'select true';
select pg_temp.check((select jsonb_array_length(j) = 3 and j->0->>'m' = 'TypeError : x is null' and j->0->>'opens' = '5' and j->0->>'hits' = '10' and j->0->>'v' = 'v600' and j->0->>'w' = 'app.js:3:120' and j->0->'pages' = '["home", "scan"]' and j->0->>'fresh' = 'false' and j @> '[{"m":"Hier seulement","fresh":true}]' from (select pg_temp.as_role('authenticated', 'select public.admin_bugs(7)->''bugs''')::jsonb j) z), 'admin : regroupés, triés, pages, version récente, nouveau');
rollback;
select pg_temp.send('[{"k":"js","m":"b","p":"scan","n":1,"o":1}]');
select pg_temp.check((select min(day) = (now() at time zone 'Europe/Paris')::date - 10 from public.bug_totals), 'effacé après 90 jours');
select pg_temp.check(case when extract(hour from now() at time zone 'Europe/Paris') < 8 then public.bug_mail_claim() is null else (select j->>'day' = ((now() at time zone 'Europe/Paris')::date - 1)::text and jsonb_array_length(j->'bugs') = 2 from (select pg_temp.as_role('service_role', 'select public.bug_mail_claim()')::jsonb j) z) and public.bug_mail_claim() is null end, 'e-mail : bugs de la veille, une seule fois, à partir de 8 h');
select pg_temp.check(case when extract(hour from now() at time zone 'Europe/Paris') < 8 then true else public.bug_mail_release((now() at time zone 'Europe/Paris')::date - 1) and public.bug_mail_claim() is not null end, 'envoi raté : la liste repart au passage suivant');
delete from public.bug_totals; delete from public.bug_mails;
select pg_temp.check(public.bug_mail_claim() is null and not exists (select 1 from public.bug_mails), 'jour sans bug : aucun e-mail');
