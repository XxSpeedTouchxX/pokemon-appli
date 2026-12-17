-- Tests de 054_attribution_apple_ads.sql (base où 001 à 053 puis 054 sont installés).
\set ON_ERROR_STOP 1
reset role;
create or replace function pg_temp.check(ok boolean, label text) returns text language plpgsql as $$
begin if not ok then raise exception 'ÉCHEC : %', label; end if; return 'OK ' || label; end; $$;
grant execute on function pg_temp.check(boolean, text) to authenticated, anon;
create or replace function pg_temp.fails(q text, msg text) returns boolean language plpgsql as $$
begin execute q; return false; exception when others then return position(msg in sqlerrm) > 0; end; $$;
grant execute on function pg_temp.fails(text, text) to authenticated, anon;

select pg_temp.check(obj_description('public.ad_attr_link(uuid,uuid)'::regprocedure, 'pg_proc') like '054%', '054 installé (repère de 000_verifier.sql)');

insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000f5401', 'ads54a@gmail.com'),
  ('00000000-0000-0000-0000-0000000f5402', 'ads54b@gmail.com') on conflict do nothing;
delete from public.ad_attributions where install_id::text like '00000000-0000-0000-0000-0000000a54%';

-- 1. Installation venue d'une pub, joueur pas encore connecté.
select pg_temp.check(public.ad_attr_record('00000000-0000-0000-0000-0000000a5401', null, 'attributed',
  '{"attribution":true,"orgId":40669820,"campaignId":542370539,"adGroupId":542317095,"keywordId":87675432,"adId":542317136,"countryOrRegion":"fr","clickDate":"2026-12-26T10:12Z","conversionType":"Download"}')->>'status' = 'attributed', 'pub : rangée « attributed »');
select pg_temp.check((select campaign_id = 542370539 and ad_group_id = 542317095 and keyword_id = 87675432 and country = 'FR' and conversion_type = 'Download'
  and attribution and user_id is null and click_date is not null from public.ad_attributions where install_id = '00000000-0000-0000-0000-0000000a5401'), 'campagne, groupe, mot-clé, pays, date du clic gardés');
-- 2. Un second résultat ne remplace jamais le premier.
select public.ad_attr_record('00000000-0000-0000-0000-0000000a5401', null, 'organic', '{"attribution":false}');
select pg_temp.check((select status = 'attributed' and campaign_id = 542370539 from public.ad_attributions where install_id = '00000000-0000-0000-0000-0000000a5401'), 'résultat définitif jamais remplacé');
-- 3. Rattachement au compte à l'inscription, une seule fois.
select pg_temp.check((public.ad_attr_link('00000000-0000-0000-0000-0000000a5401', '00000000-0000-0000-0000-0000000f5401')->>'linked')::boolean, 'installation reliée au compte');
select public.ad_attr_link('00000000-0000-0000-0000-0000000a5401', '00000000-0000-0000-0000-0000000f5402');
select pg_temp.check((select user_id = '00000000-0000-0000-0000-0000000f5401' from public.ad_attributions where install_id = '00000000-0000-0000-0000-0000000a5401'), 'compte déjà relié jamais changé');
select pg_temp.check((public.ad_attr_link('00000000-0000-0000-0000-0000000a5499', '00000000-0000-0000-0000-0000000f5401')->>'known')::boolean = false, 'installation inconnue : rien de créé');
-- 4. Sans pub, jeton refusé, en attente.
select public.ad_attr_record('00000000-0000-0000-0000-0000000a5402', '00000000-0000-0000-0000-0000000f5402', 'organic', '{"attribution":false}');
select pg_temp.check((select status = 'organic' and not attribution and campaign_id is null and user_id = '00000000-0000-0000-0000-0000000f5402' from public.ad_attributions where install_id = '00000000-0000-0000-0000-0000000a5402'), 'sans pub : « organic », compte relié à l''envoi');
select public.ad_attr_record('00000000-0000-0000-0000-0000000a5403', null, 'pending');
select pg_temp.check((select status = 'pending' and tries = 1 and resolved_at is null from public.ad_attributions where install_id = '00000000-0000-0000-0000-0000000a5403'), 'Apple pas encore prêt : « pending »');
select public.ad_attr_record('00000000-0000-0000-0000-0000000a5403', null, 'invalid');
select pg_temp.check((select status = 'invalid' and tries = 2 from public.ad_attributions where install_id = '00000000-0000-0000-0000-0000000a5403'), 'jeton refusé : « invalid » après une attente');
select pg_temp.check(pg_temp.fails($q$select public.ad_attr_record('00000000-0000-0000-0000-0000000a5404', null, 'autre')$q$, 'statut inconnu'), 'statut inconnu refusé');
-- 5. Valeurs farfelues d'Apple jamais écrites.
select public.ad_attr_record('00000000-0000-0000-0000-0000000a5405', null, 'attributed', '{"campaignId":"1; drop table x","countryOrRegion":"FRA","clickDate":"hier","conversionType":"<b>"}');
select pg_temp.check((select campaign_id is null and country is null and click_date is null and conversion_type is null from public.ad_attributions where install_id = '00000000-0000-0000-0000-0000000a5405'), 'valeurs mal formées ignorées');

-- 6. Tableau des campagnes : 1 abonné DropiPass (Apple 9,99 €) et 1 recharge de PA (4,99 €) sur la campagne.
insert into public.premium (user_id, status, period_end) values ('00000000-0000-0000-0000-0000000f5401', 'active', now() + interval '20 days')
  on conflict (user_id) do update set status = 'active', period_end = excluded.period_end;
insert into public.premium_payments (invoice, user_id, amount_cents, currency, plan, paid_at, livemode)
  values ('apple_t54', '00000000-0000-0000-0000-0000000f5401', 999, 'eur', 'month', now(), false) on conflict do nothing;
insert into public.apple_pa (transaction_id, user_id, product_id, pa, pa_given, first, amount_cents, currency, env, paid_at)
  values ('5400000000054', '00000000-0000-0000-0000-0000000f5401', 'fr.dropicards.app.pa.500', 500, 1000, true, 499, 'EUR', 'Sandbox', now()) on conflict do nothing;
select pg_temp.check((select installations = 1 and comptes = 1 and abonnes_dropipass = 1 and achats_pa = 1 and revenu_dropipass_eur = 9.99 and revenu_pa_eur = 4.99 and revenu_total_eur = 14.98
  from public.ads_report(30) where campagne = 542370539 and mot_cle = 87675432), 'tableau : 1 installation, 1 abonné, 14,98 € sur 30 jours');

-- 7. Personne ne lit ni n'écrit la table depuis l'app.
set role authenticated;
select pg_temp.check(pg_temp.fails('select * from public.ad_attributions', 'permission'), 'table interdite aux joueurs');
select pg_temp.check(pg_temp.fails($q$select public.ad_attr_record('00000000-0000-0000-0000-0000000a5406', null, 'attributed')$q$, 'permission'), 'ad_attr_record interdite aux joueurs');
select pg_temp.check(pg_temp.fails($q$select public.ad_attr_link('00000000-0000-0000-0000-0000000a5401', '00000000-0000-0000-0000-0000000f5402')$q$, 'permission'), 'ad_attr_link interdite aux joueurs');
select pg_temp.check(pg_temp.fails('select * from public.ads_report(30)', 'permission'), 'tableau interdit aux joueurs');
reset role;
set role anon;
select pg_temp.check(pg_temp.fails('select * from public.ad_attributions', 'permission'), 'table interdite sans compte');
reset role;
-- 8. Compte supprimé (delete_my_account) : la ligne reste, sans compte (clé étrangère « on delete set null »).
select pg_temp.check((select confdeltype = 'n' from pg_constraint where conrelid = 'public.ad_attributions'::regclass and contype = 'f'), 'compte supprimé : installation gardée sans compte');
