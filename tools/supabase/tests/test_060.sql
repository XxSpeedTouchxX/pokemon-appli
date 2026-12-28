-- Tests de 060_pubs_apple_ads.sql (base où 001 à 059, puis 060, sont installés). Vide ad_attributions, ad_names et ad_spend.
\set ON_ERROR_STOP 1
reset role;
create or replace function pg_temp.check(ok boolean, label text) returns text language plpgsql as $$
begin if ok is not true then raise exception 'ÉCHEC : %', label; end if; return 'OK ' || label; end; $$;
create or replace function pg_temp.fails(q text, msg text) returns boolean language plpgsql as $$
begin execute q; return false; exception when others then return position(msg in sqlerrm) > 0; end; $$;
create or replace function pg_temp.act(uid uuid, q text) returns text language plpgsql as $$
declare r text; begin
  perform set_config('request.jwt.claim.sub', uid::text, false);
  set local role authenticated; execute q into r; reset role; return r;
end; $$;
create or replace function pg_temp.u(n int) returns uuid language sql as $$ select ('00000000-0000-0000-0000-0000000f60' || lpad(n::text, 2, '0'))::uuid $$;
create or replace function pg_temp.ins(n int) returns uuid language sql as $$ select ('00000000-0000-0000-0000-0000000a60' || lpad(n::text, 2, '0'))::uuid $$;
create or replace function pg_temp.d(n int) returns text language sql as $$ select ((now() at time zone 'Europe/Paris')::date - n)::text $$;
delete from public.ad_attributions; delete from public.ad_spend; delete from public.ad_names;
insert into auth.users (id, email) select pg_temp.u(n), 'ads60-' || n || '@test.fr' from generate_series(1, 9) n on conflict do nothing;
update public.profiles set pseudo = 'P60' || right(id::text, 1), age_range = '25-35' where id in (select pg_temp.u(n) from generate_series(1, 9) n);
update public.profiles set role = 'admin' where id = pg_temp.u(9);
insert into public.admin_unlocks (user_id, until) values (pg_temp.u(9), now() + interval '1 hour') on conflict (user_id) do update set until = excluded.until;
delete from public.premium_payments where user_id in (select pg_temp.u(n) from generate_series(1, 9) n);
delete from public.apple_pa where user_id in (select pg_temp.u(n) from generate_series(1, 9) n);
delete from public.apple_notifications where transaction_id like '60%';

-- 1. Nouvelles informations d'Apple, jeton refusé puis repris.
\set ad '{"attribution":true,"orgId":1,"campaignId":2145383082,"adGroupId":70,"keywordId":700,"countryOrRegion":"FR","clickDate":"2026-12-26T10:12Z","conversionType":"Download","claimType":"Click","supplyPlacement":"APPSTORE_SEARCH_RESULTS"}'
select public.ad_attr_record(pg_temp.ins(1), null, 'invalid', '{}');
select pg_temp.check(public.ad_attr_record(pg_temp.ins(1), pg_temp.u(1), 'attributed', :'ad')->>'status' = 'attributed', 'jeton refusé puis nouveau jeton : « attributed »');
select pg_temp.check((select claim_type = 'Click' and placement = 'APPSTORE_SEARCH_RESULTS' and keyword_id = 700 from public.ad_attributions where install_id = pg_temp.ins(1)), 'clic et emplacement gardés');
select public.ad_attr_record(pg_temp.ins(1), null, 'organic', '{}');
select pg_temp.check((select status = 'attributed' and claim_type = 'Click' from public.ad_attributions where install_id = pg_temp.ins(1)), 'résultat d''Apple jamais remplacé');
select public.ad_attr_record(pg_temp.ins(2), pg_temp.u(2), 'attributed', :'ad');
select public.ad_attr_record(pg_temp.ins(3), pg_temp.u(3), 'attributed', :'ad');
select public.ad_attr_record(pg_temp.ins(4), null, 'attributed', '{"campaignId":2145383082,"adGroupId":71,"claimType":"Impression","impressionDate":"2026-12-26T10:12Z","conversionType":"Redownload"}');
select pg_temp.check((select click_date is null and impression_date is not null and keyword_id is null from public.ad_attributions where install_id = pg_temp.ins(4)), 'pub seulement vue : date de la vue gardée');
select public.ad_attr_record(pg_temp.ins(5), pg_temp.u(5), 'organic', '{}');
select public.ad_attr_record(pg_temp.ins(6), pg_temp.u(6), 'attributed', '{"campaignId":1234567890,"adGroupId":1234567890}');
select public.ad_attr_record(pg_temp.ins(9), pg_temp.u(9), 'attributed', :'ad');
select public.ad_attr_record(pg_temp.ins(10), null, 'pending', '{}');
update public.ad_attributions set created_at = now() - interval '10 days';
-- Le joueur 5 réinstalle l'app par une pub : il reste un joueur « sans pub ».
select public.ad_attr_record(pg_temp.ins(7), pg_temp.u(5), 'attributed', :'ad');

-- 2. Paiements : 1 et 2 abonnés (1 renouvelle, 2 arrête), 3 remboursé, achats Sandbox et devise étrangère à part.
insert into public.premium_payments (invoice, user_id, amount_cents, currency, plan, paid_at, livemode) values
  ('apple_6001', pg_temp.u(1), 999, 'eur', 'month', now() - interval '8 days', true), ('apple_6002', pg_temp.u(1), 999, 'eur', 'month', now(), true),
  ('apple_6003', pg_temp.u(2), 6999, 'eur', 'year', now() - interval '10 days', true), ('apple_6004', pg_temp.u(3), 999, 'eur', 'month', now(), true),
  ('apple_6005', pg_temp.u(3), 999, 'eur', 'month', now(), false), ('apple_6006', pg_temp.u(5), 1199, 'chf', 'month', now(), true),
  ('apple_6007', pg_temp.u(9), 999, 'eur', 'month', now(), true);
insert into public.apple_notifications (id, type, transaction_id) values (gen_random_uuid(), 'REFUND', '6004');
insert into public.premium (user_id, status, period_end, cancel_at_period_end, livemode, store) values (pg_temp.u(1), 'active', now() + interval '20 days', false, true, 'apple'),
  (pg_temp.u(2), 'active', now() + interval '300 days', true, true, 'apple'), (pg_temp.u(3), 'active', now() + interval '300 days', false, false, 'stripe')
  on conflict (user_id) do update set status = excluded.status, period_end = excluded.period_end, cancel_at_period_end = excluded.cancel_at_period_end;
insert into public.apple_pa (transaction_id, user_id, product_id, pa, amount_cents, currency, env, paid_at, revoked_at) values
  ('6010', pg_temp.u(1), 'x', 500, 499, 'eur', 'Production', now(), null), ('6011', pg_temp.u(1), 'x', 500, 499, 'eur', 'Production', now(), now()), ('6012', pg_temp.u(1), 'x', 500, 499, 'eur', 'Sandbox', now(), null);
-- 3. Retours dans l'app et écran du DropiPass.
insert into public.app_time (user_id, day, seconds) values (pg_temp.u(1), (now() at time zone 'Europe/Paris')::date - 10, 100), (pg_temp.u(1), (now() at time zone 'Europe/Paris')::date - 2, 500),
  (pg_temp.u(2), (now() at time zone 'Europe/Paris')::date - 9, 60) on conflict do nothing;
insert into public.page_visits (user_id, sess, n, page, secs, at) values (pg_temp.u(1), 'abcdefgh60', 0, 'home', 5, now()), (pg_temp.u(1), 'abcdefgh60', 1, 'dropipass', 5, now()), (pg_temp.u(2), 'abcdefgh61', 0, 'home', 5, now()) on conflict do nothing;

-- 4. Import d'un rapport d'Apple Ads.
select pg_temp.check((pg_temp.act(pg_temp.u(9), format($q$select public.admin_ads_import('[
  {"c":2145383082,"cn":"FR - Recherche","g":70,"gn":"Generique - Large","k":700,"kn":"trading card","m":"Broad","from":"%1$s","to":"%2$s","spend":2000,"imp":500,"taps":20,"inst":4},
  {"c":2145383082,"cn":"FR - Recherche","g":70,"gn":"Generique - Large","k":701,"kn":"tcg","m":"Broad","from":"%1$s","to":"%2$s","spend":916,"imp":100,"taps":9,"inst":2}]')$q$, pg_temp.d(9), pg_temp.d(0)))::jsonb->>'spend') = '2916', 'rapport par mot-clé importé');
create temp table j as select pg_temp.act(pg_temp.u(9), 'select public.admin_ads(30)')::jsonb as v;
create temp table k as select x from j, jsonb_array_elements(v->'rows') x;
select pg_temp.check((select (x->>'installs')::int = 4 and (x->>'accounts')::int = 3 from k where x->>'k' = '700'), 'mot-clé : 4 installations (réinstallation comprise), 3 nouveaux joueurs, sans l''admin');
select pg_temp.check((select x->>'kn' = 'trading card' and x->>'gn' = 'Generique - Large' and x->>'cn' = 'FR - Recherche' from k where x->>'k' = '700'), 'noms à la place des numéros');
select pg_temp.check((select (x->>'subs')::int = 2 and (x->>'subs_on')::int = 2 and (x->>'subs_stop')::int = 1 and (x->>'renews')::int = 1 from k where x->>'k' = '700'), '2 abonnés payants (ni remboursé, ni DropiPass offert), 1 renouvellement, 1 arrêt prévu');
select pg_temp.check((select (x->>'pa')::int = 1 and round((x->>'gross')::numeric, 2) = 94.96 and round((x->>'net')::numeric, 2) = 67.26 from k where x->>'k' = '700'), 'revenu : 94,96 € payés, 67,26 € nets, sans Sandbox ni remboursement');
select pg_temp.check((select (x->>'n1')::int = 3 and (x->>'back1')::int = 2 and (x->>'n7')::int = 3 and (x->>'back7')::int = 1 from k where x->>'k' = '700'), 'retours : 2 sur 3 un autre jour, 1 sur 3 après 7 jours');
select pg_temp.check((select (x->>'measured')::int = 2 and (x->>'offer')::int = 1 from k where x->>'k' = '700'), 'écran DropiPass vu par 1 joueur sur 2 mesurés');
select pg_temp.check((select (x->>'spend')::numeric = 9.16 and x->>'installs' is null and x->>'kn' = 'tcg' from k where x->>'k' = '701'), 'mot-clé payé sans installation : affiché avec sa dépense');
select pg_temp.check((select (x->>'views')::int = 1 and (x->>'again')::int = 1 from k where x->>'g' = '71'), 'groupe sans mot-clé (Search Match) : pub seulement vue, retéléchargement');
select pg_temp.check((select (x->>'installs')::int = 1 and (x->>'accounts')::int = 1 and (x->>'oth')::int = 1 and (x->>'gross')::numeric = 0 from k where x->>'src' = 'organic'), 'sans pub : à part, autre devise signalée');
select pg_temp.check((select count(*) = 4 from k), 'jeton d''essai d''Apple écarté');
select pg_temp.check((select v->'states'->>'pending' = '1' and v->>'approx' = 'false' from j), 'installations en attente comptées');
select pg_temp.check((pg_temp.act(pg_temp.u(9), 'select public.admin_ads(5)')::jsonb->>'approx') = 'true' and (select round(sum(spend), 2) = 14.58 from public._ads_spend(((now() at time zone 'Europe/Paris')::date - 4)::timestamp at time zone 'Europe/Paris')), 'rapport à cheval : dépense au prorata, signalée');
select pg_temp.check((select abonnes = 2 and cout_par_abonne_eur = 10.00 and mot_cle = 'trading card' from public.ads_report(30) limit 1), 'Studio : ads_report avec noms et coût par abonné');

-- 5. Règles d'import.
select pg_temp.check(pg_temp.fails(format($q$select pg_temp.act(pg_temp.u(9), $w$select public.admin_ads_import('[{"c":2145383082,"g":70,"k":700,"from":"%s","to":"%s","spend":5}]')$w$)$q$, pg_temp.d(3), pg_temp.d(0)), 'déjà importé'), 'rapport plus court que l''ancien : refusé, rien de perdu');
select pg_temp.act(pg_temp.u(9), format($q$select public.admin_ads_import('[{"c":2145383082,"g":70,"gn":"Generique - Large","from":"%1$s","to":"%2$s","spend":2916,"inst":6},{"c":2145383082,"g":71,"gn":"Decouverte - Search Match","from":"%1$s","to":"%2$s","spend":300}]')$q$, pg_temp.d(9), pg_temp.d(0)));
select pg_temp.check((select sum(spend_cents) = 3216 and count(*) = 3 from public.ad_spend), 'rapport par groupe ensuite : seul le groupe sans mot-clé s''ajoute, rien compté deux fois');
select pg_temp.act(pg_temp.u(9), format($q$select public.admin_ads_import('[{"c":2145383082,"g":70,"k":700,"from":"%s","to":"%s","spend":2500}]')$q$, pg_temp.d(12), pg_temp.d(0)));
select pg_temp.check((select sum(spend_cents) = 2800 from public.ad_spend) and (select name = 'trading card' from public.ad_names where kind = 'keyword' and id = 700), 'nouveau rapport plus long : remplace l''ancien, noms gardés');
select pg_temp.check(pg_temp.fails($q$select pg_temp.act(pg_temp.u(9), $w$select public.admin_ads_import('[]')$w$)$q$, 'entre 1 et'), 'rapport vide refusé');
select pg_temp.check(pg_temp.fails($q$select pg_temp.act(pg_temp.u(9), $w$select public.admin_ads_import('[{"c":1,"g":2}]')$w$)$q$, 'manquants'), 'rapport sans dates refusé');

-- 6. Réservé aux admins.
select pg_temp.check(pg_temp.fails('select pg_temp.act(pg_temp.u(1), ''select public.admin_ads(30)'')', 'admins'), 'tableau refusé à un joueur');
select pg_temp.check(pg_temp.fails($q$select pg_temp.act(pg_temp.u(1), $w$select public.admin_ads_import('[{"c":1}]')$w$)$q$, 'admins'), 'import refusé à un joueur');
select pg_temp.check(pg_temp.fails('select pg_temp.act(pg_temp.u(1), ''select count(*) from public.' || t || ''')', 'permission'), t || ' : interdit aux joueurs')
  from unnest(array['ad_spend', 'ad_names', 'ad_attributions', '_ads_installs(now())', 'ads_report(30)']) t;
select pg_temp.check(not has_function_privilege('anon', 'public.admin_ads(integer)', 'execute') and not has_function_privilege('anon', 'public.admin_ads_import(jsonb)', 'execute'), 'rien sans compte');
