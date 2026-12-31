-- Tests de 071_paiements_google.sql (après 070) : DropiPass et recharges de PA payés avec Google Play.
\set ON_ERROR_STOP 1
reset role;
create or replace function pg_temp.check(ok boolean, label text) returns text language plpgsql as $$
begin if ok is not true then raise exception 'ÉCHEC : %', label; end if; return 'OK ' || label; end; $$;
create or replace function pg_temp.fails(q text, msg text) returns boolean language plpgsql as $$
begin execute q; return false; exception when others then return position(msg in sqlerrm) > 0; end; $$;
grant execute on function pg_temp.check(boolean, text), pg_temp.fails(text, text) to authenticated, anon, service_role;
create or replace function pg_temp.u(n int) returns uuid language sql as $$ select ('00000000-0000-0000-0000-0000000f710' || n)::uuid $$;
insert into auth.users (id, email, email_confirmed_at, created_at) select pg_temp.u(n), 'google71' || n || '@test.fr', now(), now() from generate_series(1, 6) n on conflict do nothing;
update public.profiles set age_range = '25-35', status = 'active', pseudo = 'Goo71' || right(id::text, 1) where id::text like '%f710%';
create or replace function pg_temp.tk(x text) returns text language sql as $$ select 'jeton-de-test-google-71-' || x $$;
create or replace function pg_temp.sub(n int, tk text, ord text, st text, ends timestamptz, auto boolean, linked text default null) returns jsonb language sql as $$
  select public.google_sub_apply(case when n > 0 then pg_temp.u(n) end, pg_temp.tk(tk), 'fr.dropicards.app.dropipass.trimestriel', ord, st, ends, auto, 2499, 'EUR', now(), 2499, 'EUR', case when linked is not null then pg_temp.tk(linked) end) $$;
create or replace function pg_temp.pr(n int) returns public.premium language plpgsql as $$ declare r public.premium; begin select p.* into r from public.premium p where user_id = pg_temp.u(n); return r; end $$;
create or replace function pg_temp.on(n int) returns boolean language plpgsql volatile as $$ begin return public._premium_on(pg_temp.u(n)); end $$;
create or replace function pg_temp.pay(n int) returns bigint language plpgsql as $$ begin return (select count(*) from public.premium_payments where user_id = pg_temp.u(n)); end $$;
create or replace function pg_temp.pa(n int) returns int language plpgsql as $$ begin return (select pa from public.wallets where user_id = pg_temp.u(n)); end $$;

-- A. Essai, premier paiement, renouvellement, arrêt, fin.
select pg_temp.check((pg_temp.sub(1, 'a', 'GPA.1', 'trialing', now() + interval '14 days', true)->>'trial')::boolean and (pg_temp.pr(1)).store = 'google' and pg_temp.on(1), 'essai : DropiPass ouvert, boutique Google');
select pg_temp.check(pg_temp.pay(1) = 0 and (pg_temp.pr(1)).xp_gift_at is null and (pg_temp.pr(1)).next_cents = 2499, 'essai : ni paiement ni 2XP PK, prix suivant gardé');
select pg_temp.check((pg_temp.sub(1, 'a', 'GPA.1', 'active', now() + interval '1 day', true)->>'ok')::boolean and pg_temp.pay(1) = 0 and (pg_temp.pr(1)).xp_gift_at is null, 'commande de l''essai relue « active » : toujours pas un paiement');
select pg_temp.check((pg_temp.sub(1, 'a', 'GPA.1..0', 'active', now() + interval '3 months', true)->>'xp_gift')::boolean and pg_temp.pay(1) = 1, 'premier paiement : rangé, 2XP PK offert');
select pg_temp.check((pg_temp.sub(0, 'a', 'GPA.1..0', 'active', now() + interval '3 months', true)->>'user_id')::uuid = pg_temp.u(1) and pg_temp.pay(1) = 1, 'relecture sans compte : retrouvé par le jeton, un seul paiement');
select pg_temp.check(not (pg_temp.sub(0, 'a', 'GPA.1..1', 'active', now() + interval '6 months', false)->>'xp_gift')::boolean and pg_temp.pay(1) = 2 and (pg_temp.pr(1)).cancel_at_period_end, 'renouvellement puis arrêt : 2e paiement, pas de 2e cadeau, arrêt noté');
select pg_temp.check((pg_temp.sub(2, 'a', 'GPA.1..1', 'active', now() + interval '6 months', true)->>'other')::boolean, 'même abonnement sur un autre compte : refusé');
select pg_temp.check((pg_temp.sub(0, 'a', 'GPA.1..1', 'canceled', now() - interval '1 minute', false)->>'premium') = 'false' and not pg_temp.on(1), 'terminé ou remboursé : DropiPass éteint');
select pg_temp.check((pg_temp.sub(0, 'inconnu', 'GPA.9', 'active', now() + interval '1 month', true)->>'msg') = 'compte introuvable', 'jeton inconnu sans compte : rien');
select pg_temp.check((public.google_sub_apply(pg_temp.u(1), pg_temp.tk('z'), 'autre.produit', 'x', 'active', now(), true, 1, 'EUR', now())->>'msg') = 'produit inconnu', 'produit inconnu : refusé');

-- B. Abonnement remplacé avant sa fin (linkedPurchaseToken), même compte puis autre compte.
select pg_temp.sub(2, 'b1', 'GPA.2', 'active', now() + interval '20 days', false) is not null;
select pg_temp.check((pg_temp.sub(2, 'b2', 'GPA.3', 'active', now() + interval '3 months', true, 'b1')->>'premium')::boolean and (pg_temp.pr(2)).google_token = pg_temp.tk('b2'), 'nouvelle souscription : prend la suite');
select pg_temp.check((pg_temp.sub(0, 'b1', 'GPA.2', 'canceled', now(), false)->>'replaced')::boolean and pg_temp.on(2), 'fin de l''ancienne : sans effet');
select pg_temp.check((pg_temp.sub(3, 'b3', 'GPA.4', 'active', now() + interval '3 months', true, 'b2')->>'premium')::boolean and not pg_temp.on(2), 'repris sur un autre compte : l''ancien compte perd l''accès');

-- C. Avec Apple et Stripe sur le même compte.
select public.apple_sub_apply(pg_temp.u(3), '7100000001', '7100000001', 'fr.dropicards.app.dropipass.annuel', 'Production', 'canceled', now(), false, 6999, 'EUR', now()) is not null;
select pg_temp.check((pg_temp.pr(3)).store = 'google' and pg_temp.on(3) and (pg_temp.pr(3)).plan = 'quarter', 'fin d''un abonnement Apple : le DropiPass Google reste');
select public.premium_apply(pg_temp.u(3), 'cus_g71', 'sub_g71', 'year', 'canceled', now(), true, true) is not null;
select pg_temp.check((pg_temp.pr(3)).store = 'google' and pg_temp.on(3), 'fin d''un abonnement du site : le DropiPass Google reste');
select public.apple_sub_apply(pg_temp.u(4), '7100000002', '7100000002', 'fr.dropicards.app.dropipass.annuel', 'Production', 'active', now() + interval '1 year', true, 6999, 'EUR', now()) is not null;
select pg_temp.check((pg_temp.sub(4, 'c1', 'GPA.5', 'canceled', now(), false)->>'kept') = 'apple' and (pg_temp.pr(4)).store = 'apple' and pg_temp.on(4), 'abonnement Google terminé : le DropiPass Apple reste');
select pg_temp.sub(5, 'c2', 'GPA.6', 'active', now() + interval '10 days', false) is not null;
select public.apple_sub_apply(pg_temp.u(5), '7100000003', '7100000003', 'fr.dropicards.app.dropipass.annuel', 'Production', 'active', now() + interval '1 year', true, 6999, 'EUR', now()) is not null;
select pg_temp.check((pg_temp.sub(0, 'c2', 'GPA.6', 'active', now() + interval '10 days', false)->>'kept') = 'apple' and (pg_temp.pr(5)).store = 'apple', 'relecture horaire : ne reprend pas la main sur un abonnement Apple plus long');

-- D. Recharges de PA.
create temp table base71 as select pg_temp.pa(1) a, pg_temp.pa(6) b;
select pg_temp.check((public.google_pa_credit(pg_temp.u(1), pg_temp.tk('p1'), 'fr.dropicards.app.pa.1500', 'GPA.7', 999, 'EUR', now())->>'pa_given')::int = 3000 and pg_temp.pa(1) = (select a from base71) + 3000, '1re recharge doublée : 3 000 PA');
select pg_temp.check((public.google_pa_credit(pg_temp.u(1), pg_temp.tk('p1'), 'fr.dropicards.app.pa.1500', 'GPA.7', 999, 'EUR', now())->>'already')::boolean and pg_temp.pa(1) = (select a from base71) + 3000, 'même achat envoyé deux fois : une seule fois');
select pg_temp.check((public.google_pa_credit(pg_temp.u(6), pg_temp.tk('p1'), 'fr.dropicards.app.pa.1500', 'GPA.7', 999, 'EUR', now())->>'other')::boolean and pg_temp.pa(6) = (select b from base71), 'même achat, autre compte : refusé');
select pg_temp.check((public.google_pa_credit(pg_temp.u(1), pg_temp.tk('p2'), 'fr.dropicards.app.pa.500', 'GPA.8', 499, 'EUR', now())->>'pa_given')::int = 500, '2e recharge : pas doublée');
select pg_temp.check((public.apple_pa_credit(pg_temp.u(1), '7100000009', 'fr.dropicards.app.pa.500', 'Production', 499, 'EUR', now())->>'pa_given')::int = 500, 'recharge Apple après Google : pas doublée non plus');
select pg_temp.check((public.google_pa_revoke(pg_temp.tk('p2'))->>'pa_taken')::int = 500 and (public.google_pa_revoke(pg_temp.tk('p2'))->>'already')::boolean and pg_temp.pa(1) = (select a from base71) + 3500, 'remboursement : repris une seule fois');
update public.wallets set pa = 1000 where user_id = pg_temp.u(1);
select pg_temp.check((public.google_pa_revoke(pg_temp.tk('p1'))->>'pa_missing')::int = 2000 and pg_temp.pa(1) = 0, 'remboursement après dépense : jamais sous zéro');

-- E. Relecture horaire et remboursements.
select pg_temp.check(public.google_sync_claim(500) = '[]'::jsonb, 'abonnements lus à l''instant : rien à relire');
update public.google_subs set checked_at = now() - interval '2 hours' where token like 'jeton-de-test-google-71-%';
select pg_temp.check((select r ? pg_temp.tk('b3') and not r ? pg_temp.tk('a') and not r ? pg_temp.tk('b1') from (select public.google_sync_claim(500) r) x) and public.google_sync_claim(500) = '[]'::jsonb, 'relecture : abonnements en cours seulement, une fois');
select pg_temp.check(public.google_voided_since() between now() - interval '30 days' and now() - interval '28 days', 'remboursements : 29 jours la première fois');
select public.google_voided_done();
select pg_temp.check(public.google_voided_since() is null, 'remboursements : au plus une fois par heure');

-- F. Droits, e-mail de rappel, suppression du compte.
select pg_temp.sub(6, 'f', 'GPA.10', 'trialing', now() + interval '40 hours', true) is not null;
select pg_temp.check((select r->0->>'store' = 'google' from (select public.trial_reminders_claim(20) r) x), 'rappel de fin d''essai : boutique Google donnée');
select set_config('request.jwt.claim.sub', pg_temp.u(6)::text, false);
set role authenticated;
select pg_temp.check(pg_temp.fails('select public.google_sync_claim(1)', 'permission denied') and pg_temp.fails('select public.google_pa_revoke(''x'')', 'permission denied') and pg_temp.fails('select * from public.google_pa', 'permission denied'), 'joueur : rien d''accessible');
select pg_temp.check(public.apple_state()->>'store' = 'google' and (public.apple_state()->>'first')::boolean, 'état lu par l''app : boutique Google');
select pg_temp.check(pg_temp.fails('select public.delete_my_account()', 'Play Store'), 'suppression du compte : arrêter d''abord dans le Play Store');
reset role;
select pg_temp.sub(6, 'f', 'GPA.10', 'trialing', now() + interval '40 hours', false) is not null;
set role authenticated;
select pg_temp.check((public.delete_my_account()->>'ok')::boolean, 'renouvellement arrêté : compte supprimé');
reset role;
select pg_temp.check((select user_id is null from public.google_subs where token = pg_temp.tk('f')), 'compte supprimé : achat gardé sans lien avec le joueur');
update public.google_voided set done_at = null;
