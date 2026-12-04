-- Tests de 048_paiements_apple.sql (après 035 et 048) : DropiPass et recharges de PA payés avec Apple.
-- Chaque ligne « OK » est une vérification réussie ; le script s'arrête à la première erreur.
\set ON_ERROR_STOP 1
reset role;
create or replace function pg_temp.check(ok boolean, label text) returns text language plpgsql as $$
begin if not ok then raise exception 'ÉCHEC : %', label; end if; return 'OK ' || label; end; $$;
create or replace function pg_temp.fails(q text, msg text) returns boolean language plpgsql as $$
begin execute q; return false; exception when others then return position(msg in sqlerrm) > 0; end; $$;
create or replace function pg_temp.pa(u text) returns int language sql security definer as $$ select pa from public.wallets where user_id = u::uuid $$;
grant execute on function pg_temp.check(boolean, text), pg_temp.fails(text, text), pg_temp.pa(text) to authenticated, anon, service_role;
-- Comptes : A (f4801, abonné Apple), B (f4802, autre compte), C (f4803, a déjà une recharge Stripe), S (f4804, Stripe actif).
insert into auth.users (id, email, email_confirmed_at, created_at) values
  ('00000000-0000-0000-0000-0000000f4801', 'apple48a@test.fr', now(), now()),
  ('00000000-0000-0000-0000-0000000f4802', 'apple48b@test.fr', now(), now()),
  ('00000000-0000-0000-0000-0000000f4803', 'apple48c@test.fr', now(), now()),
  ('00000000-0000-0000-0000-0000000f4804', 'apple48s@test.fr', now(), now()) on conflict do nothing;
update public.profiles set age_range = '25-35', status = 'active', pseudo = 'Apple48' || right(id::text, 1) where id::text like '%f480%';
update public.wallets set pa = 100 where user_id::text like '%f480%';

-- A. Produits.
select pg_temp.check((select string_agg(product_id || '=' || cents, ' ' order by kind desc, cents desc) from public.apple_products)
  = 'fr.dropicards.app.dropipass.annuel=6999 fr.dropicards.app.dropipass.semestriel=3999 fr.dropicards.app.dropipass.trimestriel=2499 fr.dropicards.app.dropipass.mensuel=999 fr.dropicards.app.pa.5000=1999 fr.dropicards.app.pa.3000=1499 fr.dropicards.app.pa.1500=999 fr.dropicards.app.pa.500=499',
  '8 produits Apple : DropiPass 69,99 / 39,99 / 24,99 / 9,99 €, PA 19,99 / 14,99 / 9,99 / 4,99 €');

-- B. Un joueur n'écrit rien lui-même.
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000f4801', false);
set role authenticated;
select pg_temp.check(pg_temp.fails($$select * from public.apple_pa$$, 'permission denied'), 'joueur : achats Apple illisibles');
select pg_temp.check(pg_temp.fails($$select public.apple_pa_credit(auth.uid(), '1', 'fr.dropicards.app.pa.5000', 'Production', 1999, 'EUR', now())$$, 'permission denied'), 'joueur : se créditer des PA refusé');
select pg_temp.check(pg_temp.fails($$select public.apple_sub_apply(auth.uid(), '1', '1', 'fr.dropicards.app.dropipass.annuel', 'Production', 'active', now() + interval '1 year', true, 6999, 'EUR', now())$$, 'permission denied'), 'joueur : s''offrir le DropiPass refusé');
select pg_temp.check((public.apple_state()->>'store') = 'none' and (public.apple_state()->>'first')::boolean and jsonb_array_length(public.apple_state()->'products') = 8, 'apple_state : pas d''abonnement, 1re recharge doublée, 8 produits');
reset role;

-- C. Abonnement annuel acheté sur l'iPhone.
set role service_role;
select pg_temp.check((public.apple_sub_apply('00000000-0000-0000-0000-0000000f4801', '2000000100', '2000000100', 'fr.dropicards.app.dropipass.annuel', 'Sandbox', 'active',
  now() + interval '1 year', true, 6999, 'EUR', now())->>'premium')::boolean, 'achat : DropiPass actif');
reset role;
select pg_temp.check((select store = 'apple' and plan = 'year' and status = 'active' and not cancel_at_period_end and not livemode and apple_env = 'Sandbox'
  from public.premium where user_id = '00000000-0000-0000-0000-0000000f4801'), 'ligne premium : Apple, annuel, actif, Sandbox');
select pg_temp.check(exists (select 1 from public.premium_payments where invoice = 'apple_2000000100' and amount_cents = 6999 and plan = 'year'), 'paiement rangé (apple_<transaction>)');
select pg_temp.check((select xp_gift_at is not null from public.premium where user_id = '00000000-0000-0000-0000-0000000f4801')
  and exists (select 1 from public.pk_boosts where user_id = '00000000-0000-0000-0000-0000000f4801' and until > now() + interval '29 days'), '1er abonnement : 2XP PK offert 30 jours');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000f4801', false);
set role authenticated;
select pg_temp.check((public.game_state()->'premium'->>'on')::boolean and (public.game_state()->'premium'->>'plan') = 'year', 'game_state : DropiPass annuel');
select pg_temp.check((public.apple_state()->>'store') = 'apple' and (public.apple_state()->>'product') = 'fr.dropicards.app.dropipass.annuel', 'apple_state : boutique Apple');
reset role;

-- D. Même abonnement envoyé par un autre compte : refusé.
set role service_role;
select pg_temp.check((public.apple_sub_apply('00000000-0000-0000-0000-0000000f4802', '2000000100', '2000000101', 'fr.dropicards.app.dropipass.annuel', 'Sandbox', 'active',
  now() + interval '1 year', true, 6999, 'EUR', now())->>'other')::boolean, 'abonnement Apple d''un autre compte : refusé');
-- E. Renouvellement (notification, compte retrouvé par le numéro d'origine), arrêt demandé, échec de paiement, expiration.
select pg_temp.check((public.apple_sub_apply(null, '2000000100', '2000000102', 'fr.dropicards.app.dropipass.annuel', 'Sandbox', 'active',
  now() + interval '2 years', true, 6999, 'EUR', now())->>'user_id') = '00000000-0000-0000-0000-0000000f4801', 'renouvellement : compte retrouvé');
select public.apple_sub_apply(null, '2000000100', '2000000102', 'fr.dropicards.app.dropipass.annuel', 'Sandbox', 'active', now() + interval '2 years', true, 6999, 'EUR', now());
reset role;
select pg_temp.check((select count(*) from public.premium_payments where invoice like 'apple_200000010%') = 2, 'renouvellement : 2 paiements, même message reçu deux fois compté une fois');
select pg_temp.check((select count(*) from public.pk_boosts where user_id = '00000000-0000-0000-0000-0000000f4801' and until < now() + interval '31 days') = 1, '2XP PK offert une seule fois');
set role service_role;
select public.apple_sub_apply(null, '2000000100', null, 'fr.dropicards.app.dropipass.annuel', 'Sandbox', 'active', now() + interval '2 years', false, null, null, null);
reset role;
select pg_temp.check((select cancel_at_period_end and status = 'active' from public.premium where user_id = '00000000-0000-0000-0000-0000000f4801'), 'renouvellement coupé : actif jusqu''à la fin, arrêt noté');
set role service_role;
select public.apple_sub_apply(null, '2000000100', null, 'fr.dropicards.app.dropipass.annuel', 'Sandbox', 'past_due', now() - interval '1 day', true, null, null, null);
reset role;
select pg_temp.check(public._premium_on('00000000-0000-0000-0000-0000000f4801'), 'échec de paiement : DropiPass gardé 3 jours (Apple réessaie)');
set role service_role;
select public.apple_sub_apply(null, '2000000100', null, 'fr.dropicards.app.dropipass.annuel', 'Sandbox', 'canceled', now() - interval '5 days', false, null, null, null);
reset role;
select pg_temp.check(not public._premium_on('00000000-0000-0000-0000-0000000f4801'), 'expiration ou remboursement : DropiPass éteint');

-- F. Recharges de PA.
set role service_role;
select pg_temp.check((public.apple_pa_credit('00000000-0000-0000-0000-0000000f4802', '3000000001', 'fr.dropicards.app.pa.1500', 'Production', 999, 'EUR', now())->>'pa_given')::int = 3000, '1re recharge Apple : 1 500 PA doublés = 3 000');
select pg_temp.check((public.apple_pa_credit('00000000-0000-0000-0000-0000000f4802', '3000000001', 'fr.dropicards.app.pa.1500', 'Production', 999, 'EUR', now())->>'already')::boolean, 'même achat envoyé deux fois : rien de plus');
select pg_temp.check((public.apple_pa_credit('00000000-0000-0000-0000-0000000f4802', '3000000002', 'fr.dropicards.app.pa.500', 'Production', 499, 'EUR', now())->>'pa_given')::int = 500, '2e recharge : 500 PA, pas doublée');
select pg_temp.check(pg_temp.pa('00000000-0000-0000-0000-0000000f4802') = 3600, 'solde : 100 + 3 000 + 500 = 3 600 PA');
select pg_temp.check((public.apple_pa_credit('00000000-0000-0000-0000-0000000f4802', '3000000003', 'fr.dropicards.app.dropipass.mensuel', 'Production', 999, 'EUR', now())->>'ok')::boolean = false, 'un abonnement n''est pas une recharge');
reset role;
-- Stripe d'abord, puis Apple : pas doublée deux fois.
insert into public.pa_purchases (session, user_id, pack, pa, pa_given, first, amount_cents, currency)
values ('cs_test_f4803', '00000000-0000-0000-0000-0000000f4803', 'pa_500', 500, 1000, true, 499, 'eur') on conflict do nothing;
set role service_role;
select pg_temp.check((public.apple_pa_credit('00000000-0000-0000-0000-0000000f4803', '3000000010', 'fr.dropicards.app.pa.500', 'Production', 499, 'EUR', now())->>'first')::boolean = false, '1re recharge déjà faite sur le site : pas doublée sur l''iPhone');
-- Remboursement : PA repris dans la limite du solde.
select pg_temp.check((public.apple_pa_revoke('3000000002')->>'pa_taken')::int = 500, 'remboursement : 500 PA repris');
select pg_temp.check((public.apple_pa_revoke('3000000002')->>'already')::boolean, 'remboursement reçu deux fois : rien de plus');
reset role;
update public.wallets set pa = 1000 where user_id = '00000000-0000-0000-0000-0000000f4802';
set role service_role;
select pg_temp.check((public.apple_pa_revoke('3000000001')->>'pa_missing')::int = 2000 and pg_temp.pa('00000000-0000-0000-0000-0000000f4802') = 0, 'remboursement après dépenses : solde à 0, manque noté');
reset role;
select pg_temp.check(exists (select 1 from public.apple_pa where transaction_id = '3000000001' and note like '%2000 PA déjà dépensés%'), 'note du manque gardée');
set role service_role;
-- G. Notifications : une fois chacune.
select pg_temp.check(public.apple_log_notification('11111111-1111-1111-1111-111111111111', 'DID_RENEW', null, 'Sandbox', '2000000102', null), 'notification nouvelle');
select pg_temp.check(not public.apple_log_notification('11111111-1111-1111-1111-111111111111', 'DID_RENEW', null, 'Sandbox', '2000000102', null), 'notification déjà reçue');
-- H. Abonnement Stripe actif : pas écrasé par un abonnement Apple éteint.
reset role;
insert into public.premium (user_id, stripe_customer, stripe_subscription, plan, status, period_end) values
  ('00000000-0000-0000-0000-0000000f4804', 'cus_f4804', 'sub_f4804', 'month', 'active', now() + interval '20 days') on conflict do nothing;
set role service_role;
select pg_temp.check((public.apple_sub_apply('00000000-0000-0000-0000-0000000f4804', '2000000400', null, 'fr.dropicards.app.dropipass.mensuel', 'Sandbox', 'canceled', now() - interval '1 day', false, null, null, null)->>'kept_stripe')::boolean, 'Stripe actif : rien écrasé');
reset role;
select pg_temp.check(public._premium_on('00000000-0000-0000-0000-0000000f4804') and (select store from public.premium where user_id = '00000000-0000-0000-0000-0000000f4804') = 'stripe', 'Stripe actif gardé');

-- I. Supprimer mon compte avec un abonnement Apple qui se renouvelle.
set role service_role;
select public.apple_sub_apply('00000000-0000-0000-0000-0000000f4802', '2000000200', '2000000200', 'fr.dropicards.app.dropipass.mensuel', 'Production', 'active', now() + interval '1 month', true, 999, 'EUR', now());
reset role;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000f4802', false);
set role authenticated;
select pg_temp.check(pg_temp.fails($$select public.delete_my_account()$$, 'Réglages › ton nom › Abonnements'), 'suppression du compte : arrêter d''abord l''abonnement dans les réglages de l''iPhone');
reset role;
