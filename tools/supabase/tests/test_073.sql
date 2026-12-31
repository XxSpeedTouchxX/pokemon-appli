-- Tests de 073_partenaires.sql.
\set ON_ERROR_STOP 1
reset role;
create or replace function pg_temp.check(ok boolean, label text) returns text language plpgsql as $$
begin if ok is not true then raise exception 'ÉCHEC : %', label; end if; return 'OK ' || label; end; $$;
create or replace function pg_temp.act(uid uuid, q text) returns text language plpgsql as $$
declare r text; begin
  perform set_config('request.jwt.claim.sub', coalesce(uid::text, ''), false);
  set local role authenticated; execute q into r; reset role; return r;
end; $$;
create or replace function pg_temp.fails(uid uuid, q text, msg text) returns boolean language plpgsql as $$
begin perform pg_temp.act(uid, q); return false; exception when others then reset role; if position(msg in sqlerrm) = 0 then raise notice 'reçu : %', sqlerrm; end if; return position(msg in sqlerrm) > 0; end; $$;
create or replace function pg_temp.u(n int) returns uuid language sql as $$ select ('00000000-0000-0000-0000-000000073' || lpad(n::text, 3, '0'))::uuid $$;
create or replace function pg_temp.pay(inv text, n int, cents int, plan text, at timestamptz, live boolean default true, cur text default 'eur') returns void language sql as $$
  insert into public.premium_payments (invoice, user_id, amount_cents, currency, plan, paid_at, livemode) values (inv, pg_temp.u(n), cents, cur, plan, at, live) on conflict (invoice) do nothing $$;

select pg_temp.check((select code = 'PEPITES' and scheme = 'tiers' from public.partners where slug = 'pokepepites'), 'PokéPépites créé avec le code PEPITES');
-- 900 admin, 901 partenaire, 902 à 910 joueurs, 911 joueur sans code
insert into auth.users (id, email, email_confirmed_at) values (pg_temp.u(900), 'adm73@test.fr', now()), (pg_temp.u(901), 'part73@test.fr', now()), (pg_temp.u(911), 'sans73@test.fr', now());
update public.profiles set role = 'admin' where id = pg_temp.u(900);
insert into public.admin_unlocks (user_id, until) values (pg_temp.u(900), now() + interval '1 hour');
insert into auth.users (id, email, raw_user_meta_data) select pg_temp.u(n), 'j73-' || n || '@test.fr', jsonb_build_object('pseudo', 'Jou' || n, 'parrain', ' pepites ') from generate_series(902, 910) n;
select pg_temp.check((select count(*) = 9 from public.partner_signups), '9 inscriptions avec le code rattachées');
select pg_temp.check((select count(*) = 9 from public.pl_ledger where kind = 'welcome_ref' and note = 'Bienvenue, invité par PokéPépites' and pl = 50), '50 PL de bienvenue');
insert into auth.users (id, email, raw_user_meta_data) values (pg_temp.u(912), 'j73-912@test.fr', '{"pseudo":"Faux","parrain":"INCONNU9"}');
select pg_temp.check((select count(*) = 9 from public.partner_signups) and exists (select 1 from public.profiles where id = pg_temp.u(912)), 'code inconnu : inscription acceptée, sans rattachement');
select pg_temp.check(public.pl_invite('pepites')->>'pseudo' = 'PokéPépites' and (public.pl_invite('pepites')->>'partner')::boolean, 'invitation au nom du partenaire');
select pg_temp.check(public.pl_invite('ZZZZ99') is null, 'code inconnu : pas d''invitation');

-- Code tapé après l'inscription
select pg_temp.check(pg_temp.act(pg_temp.u(911), $$select public.pl_set_parrain('PEPITES')$$)::jsonb->>'parrain' = 'PokéPépites', 'code tapé dans les 14 jours');
select pg_temp.check((pg_temp.act(pg_temp.u(911), $$select public.pl_set_parrain('PEPITES')$$)::jsonb->>'already')::boolean, 'même code une 2e fois : déjà fait');
select pg_temp.check(pg_temp.fails(pg_temp.u(911), $$select public.pl_set_parrain('AUTRE99')$$, 'déjà été invité par PokéPépites'), 'un seul rattachement');
update auth.users set created_at = now() - interval '20 days' where id = pg_temp.u(912);
select pg_temp.check(pg_temp.fails(pg_temp.u(912), $$select public.pl_set_parrain('PEPITES')$$, '14 jours'), 'compte de plus de 14 jours refusé');
select pg_temp.check(pg_temp.fails(pg_temp.u(912), $$select public.pl_set_parrain('AUTRE99')$$, 'parrain'), 'code d''ami : la fonction de 037 répond encore');
-- Parrainage entre amis toujours en place
insert into public.pl_codes (user_id, code) values (pg_temp.u(902), 'AMI73X') on conflict (user_id) do update set code = 'AMI73X';
insert into auth.users (id, email, raw_user_meta_data) values (pg_temp.u(913), 'j73-913@test.fr', '{"pseudo":"Ami","parrain":"AMI73X"}');
select pg_temp.check((select parrain = pg_temp.u(902) from public.pl_referrals where filleul = pg_temp.u(913)) and not exists (select 1 from public.partner_signups where user_id = pg_temp.u(913)), 'code d''un ami : parrainage normal');
select pg_temp.check(pg_temp.fails(pg_temp.u(913), $$select public.pl_set_parrain('PEPITES')$$, 'déjà un parrain'), 'filleul d''un ami : pas de 2e rattachement');

-- Droits
select pg_temp.check(pg_temp.act(pg_temp.u(911), $$select public.partner_state(30)$$)::jsonb = '{"partner": false}', 'joueur ordinaire : aucun chiffre');
select pg_temp.check(pg_temp.fails(pg_temp.u(911), $$select public.partner_state(30, 'pokepepites')$$, 'Réservé aux admins'), 'chiffres d''un autre refusés');
select pg_temp.check(pg_temp.fails(pg_temp.u(911), $$select public.admin_partners()$$, 'Réservé aux admins'), 'liste réservée aux admins');
select pg_temp.check(pg_temp.fails(pg_temp.u(911), $$select public.admin_partner_save('{}')$$, 'Réservé aux admins') and pg_temp.fails(pg_temp.u(911), $$select public.admin_partner_apple(15)$$, 'Réservé aux admins')
  and pg_temp.fails(pg_temp.u(911), format('select public.admin_partner_pay(%L, %L)', pg_temp.u(1), '2026-01-01'), 'Réservé aux admins') and pg_temp.fails(pg_temp.u(911), format('select public.admin_partner_adjust(%L, %L, 5, ''abc'')', pg_temp.u(1), '2026-01-01'), 'Réservé aux admins'), 'réglages réservés aux admins');
select pg_temp.check(pg_temp.fails(pg_temp.u(911), $$select count(*) from public.partners$$, 'permission denied') and pg_temp.fails(pg_temp.u(911), $$select count(*) from public.partner_sales$$, 'permission denied')
  and pg_temp.fails(pg_temp.u(911), $$select public._partner_view(gen_random_uuid(), 0)$$, 'permission denied') and pg_temp.fails(pg_temp.u(911), $$select public._pl_set_parrain_ami('PEPITES')$$, 'permission denied'), 'tables et calculs fermés');

-- Compte du partenaire
create or replace function pg_temp.save(j jsonb) returns text language sql as $$ select format('select public.admin_partner_save(%L::jsonb)', (select jsonb_build_object('id', id, 'name', name, 'code', code, 'slug', slug, 'scheme', scheme) from public.partners where slug = 'pokepepites') || j) $$;
select pg_temp.check(pg_temp.fails(pg_temp.u(900), pg_temp.save('{"email":"rien73@test.fr"}'), 'Aucun compte'), 'adresse sans compte refusée');
select pg_temp.check(pg_temp.fails(pg_temp.u(900), pg_temp.save('{"email":"j73-905@test.fr"}'), 'validé son adresse'), 'adresse pas validée refusée');
select pg_temp.act(pg_temp.u(900), pg_temp.save('{"email":"Part73@test.fr"}'));
select pg_temp.check(pg_temp.act(pg_temp.u(901), $$select public.partner_state(30)$$)::jsonb->>'code' = 'PEPITES', 'le partenaire ouvre son espace');
select pg_temp.check(pg_temp.fails(pg_temp.u(901), $$select public.pl_set_parrain('PEPITES')$$, 'propre code'), 'pas son propre code');
select pg_temp.check(pg_temp.fails(pg_temp.u(900), $$select public.admin_partner_save('{"name":"Autre","code":"AMI73X"}')$$, 'déjà celui d''un joueur') and pg_temp.fails(pg_temp.u(900), $$select public.admin_partner_save('{"name":"Autre","code":"PEPITES"}')$$, 'déjà pris')
  and pg_temp.fails(pg_temp.u(900), $$select public.admin_partner_save('{"name":"Autre","code":"é!"}')$$, 'Code :') and pg_temp.fails(pg_temp.u(900), $$select public.admin_partner_save('{"name":"Autre","code":"AUTRE73","scheme":"fixed","pct":"90"}')$$, 'Part fixe'), 'codes et parts invalides refusés');

-- Clics
select public.partner_hit('PEPITES', 'clic'), public.partner_hit('pepites', 'clic'), public.partner_hit('pokepepites', 'vue'), public.partner_hit('rien', 'clic'), public.partner_hit('PEPITES', 'autre');
select pg_temp.check((select n = 2 from public.partner_hits where kind = 'clic') and (select count(*) = 2 from public.partner_hits), 'clics et vues comptés, inconnus ignorés');
update public.partner_hits set mc = 600, mn = date_trunc('minute', now()) where kind = 'clic';
select public.partner_hit('PEPITES', 'clic');
select pg_temp.check((select n = 2 from public.partner_hits where kind = 'clic'), 'plafond par minute');

-- Paiements : ce mois-ci et le mois dernier
create temp table t as select public._partner_start(public._partner_month(now())) + interval '1 second' as cur, public._partner_start(public._partner_month(now())) - interval '1 day' as prev, (public._partner_month(now()) - interval '1 month')::date as pm;
select pg_temp.pay('apple_7301', 902, 999, 'month', prev), pg_temp.pay('google_G1', 903, 999, 'month', prev), pg_temp.pay('in_S1', 904, 999, 'month', prev), pg_temp.pay('apple_7302', 905, 6999, 'year', prev) from t;
select pg_temp.pay('apple_7303', 906, 999, 'month', prev, false), pg_temp.pay('apple_7304', 913, 999, 'month', prev) from t;
select pg_temp.pay('apple_7305', 907, 1100, 'month', prev, true, 'chf') from t;
select pg_temp.check((select count(*) = 5 from public.partner_sales) and (select cents = 999 from public.partner_sales where invoice = 'apple_7305'), 'paiements réels des joueurs rattachés seulement ; autre devise au prix français');
create temp view v as select pg_temp.act(pg_temp.u(901), 'select public.partner_state(0)')::jsonb as j;
select pg_temp.check(public._partner_net('apple', 999) = 583 and public._partner_net('google', 999) = 708 and public._partner_net('site', 999) = 952, 'reçu : 5,83 € Apple, 7,08 € Google, 9,52 € site');
-- 583 + 583 + round(6999/1.2*0.7)=4083 + 708 + 952 = 6909 ; 30 % = 2073
select pg_temp.check((select (m->>'net')::int = 6909 and (m->>'cents')::int = 2073 and (m->>'pct')::int = 30 and (m->>'subs')::int = 5 and jsonb_array_length(m->'stores') = 3 from v, jsonb_array_elements(j->'months') m where m->>'month' = (select pm::text from t)), 'mois dernier : 69,09 € reçus, part 20,73 €, 5 abonnés');
select pg_temp.check((select (j->>'subs')::int = 5 and (j->>'news')::int = 5 and (j->>'stops')::int = 0 and (j->>'signups')::int = 10 and jsonb_array_length(j->'days') = 30 from v), 'abonnés, inscriptions, 30 jours');
select pg_temp.check(position('@' in (select j::text from v)) = 0 and position('Jou9' in (select j::text from v)) = 0, 'ni e-mail ni pseudo dans l''espace du partenaire');
-- Remboursement Apple
insert into public.apple_notifications (id, type, transaction_id) values (gen_random_uuid(), 'REFUND', '7301');
select pg_temp.check((select (j->>'subs')::int = 4 and (j->'months'->0->>'net')::int = -583 and (j->'months'->0->>'cents')::int = 0 from v), 'remboursement Apple retiré du mois en cours, jamais de part négative');
insert into public.apple_notifications (id, type, transaction_id) values (gen_random_uuid(), 'REFUND_REVERSED', '7301');
select pg_temp.check((select (j->>'subs')::int = 5 and (j->'months'->0->>'net')::int = 0 from v), 'remboursement annulé : remis');
-- Compte supprimé : la vente reste
select pg_temp.act(pg_temp.u(903), 'select public.delete_my_account()');
select pg_temp.check((select (j->>'subs')::int = 5 and (j->>'signups')::int = 10 from v), 'compte supprimé : chiffres gardés, sans lien');
-- Paiement
create temp view a as select pg_temp.act(pg_temp.u(900), 'select public.admin_partners()')::jsonb as j;
create or replace function pg_temp.pid() returns uuid language sql as $$ select id from public.partners where slug = 'pokepepites' $$;
select pg_temp.check(pg_temp.fails(pg_temp.u(900), format('select public.admin_partner_pay(%L, %L)', pg_temp.pid(), public._partner_month(now())), 'une fois terminé'), 'mois en cours non payable');
select pg_temp.act(pg_temp.u(900), format('select public.admin_partner_adjust(%L, %L, -73, ''Remboursement Google'')', pg_temp.pid(), pm)) from t;
select pg_temp.act(pg_temp.u(900), format('select public.admin_partner_pay(%L, %L)', pg_temp.pid(), pm)) from t;
select pg_temp.check((select cents = 2000 and adjust_cents = -73 from public.partner_payouts), 'correction puis versement : 20,00 €');
select pg_temp.check(pg_temp.fails(pg_temp.u(900), format('select public.admin_partner_pay(%L, %L)', pg_temp.pid(), pm), 'déjà noté'), 'pas payé deux fois') from t;
select pg_temp.act(pg_temp.u(900), 'select public.admin_partner_apple(15)');
select pg_temp.check((select (m->>'cents')::int = 2000 and m->>'paid_at' is not null from v, jsonb_array_elements(j->'months') m where m->>'month' = (select pm::text from t)) and public._partner_net('apple', 999) = 708, 'mois payé figé quand la part d''Apple change');
select pg_temp.check((select (j->>'apple')::int = 15 and j->'list'->0->>'email' = 'part73@test.fr' from a), 'liste des partenaires pour l''admin');
-- Paliers
select pg_temp.check((select public._partner_pct(p, 50) = 30 and public._partner_pct(p, 51) = 35 and public._partner_pct(p, 100) = 35 and public._partner_pct(p, 101) = 40 from public.partners p where slug = 'pokepepites'), 'paliers 30, 35, 40 %');
select pg_temp.act(pg_temp.u(900), $$select public.admin_partner_save('{"name":"Fixe","code":"FIXE73","scheme":"fixed","pct":"25"}')$$);
select pg_temp.check((select public._partner_pct(p, 500) = 25 and slug = 'fixe73' from public.partners p where code = 'FIXE73'), 'part fixe');
-- Partenaire arrêté
select pg_temp.act(pg_temp.u(900), pg_temp.save('{"active":false}'));
insert into auth.users (id, email, raw_user_meta_data) values (pg_temp.u(914), 'j73-914@test.fr', '{"pseudo":"Tard","parrain":"PEPITES"}');
select pg_temp.check(not exists (select 1 from public.partner_signups where user_id = pg_temp.u(914)) and public.pl_invite('PEPITES') is null, 'partenaire en pause : code refusé');
select pg_temp.check((select count(*) >= 5 from public.admin_log where action like 'partner\_%'), 'journal des admins');
