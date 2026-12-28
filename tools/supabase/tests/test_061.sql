-- Tests de 061_essai_gratuit.sql (après 060) : essai gratuit, 2XP au premier paiement, e-mail de rappel.
\set ON_ERROR_STOP 1
reset role;
create or replace function pg_temp.check(ok boolean, label text) returns text language plpgsql as $$
begin if ok is not true then raise exception 'ÉCHEC : %', label; end if; return 'OK ' || label; end; $$;
create or replace function pg_temp.fails(q text, msg text) returns boolean language plpgsql as $$
begin execute q; return false; exception when others then return position(msg in sqlerrm) > 0; end; $$;
grant execute on function pg_temp.check(boolean, text), pg_temp.fails(text, text) to authenticated, anon, service_role;
insert into auth.users (id, email, email_confirmed_at, created_at) values
  ('00000000-0000-0000-0000-0000000f6101', 'essai61a@test.fr', now(), now()),
  ('00000000-0000-0000-0000-0000000f6102', 'essai61b@test.fr', now(), now()),
  ('00000000-0000-0000-0000-0000000f6103', 'essai61c@test.fr', now(), now()) on conflict do nothing;
update public.profiles set age_range = '25-35', status = 'active', pseudo = 'Essai61' || right(id::text, 1) where id::text like '%f610%';
create or replace function pg_temp.sub(n text, otx text, tx text, st text, ends timestamptz, auto boolean, cents int) returns jsonb language sql as $$
  select public.apple_sub_apply(('00000000-0000-0000-0000-0000000f610' || n)::uuid, otx, tx, 'fr.dropicards.app.dropipass.annuel', 'Production', st, ends, auto, cents, 'EUR', now(), 6999, 'EUR') $$;
create or replace function pg_temp.pr(n text) returns public.premium language sql as $$ select p from public.premium p where user_id = ('00000000-0000-0000-0000-0000000f610' || n)::uuid $$;

-- A. Essai de 14 jours.
select pg_temp.check((pg_temp.sub('1', '6100000001', '6100000001', 'trialing', now() + interval '14 days', true, 0)->>'trial')::boolean, 'essai : reconnu');
select pg_temp.check((pg_temp.pr('1')).status = 'trialing' and public._premium_on('00000000-0000-0000-0000-0000000f6101'), 'essai : tout le DropiPass est ouvert');
select pg_temp.check((pg_temp.pr('1')).xp_gift_at is null and not exists (select 1 from public.pk_boosts where user_id = '00000000-0000-0000-0000-0000000f6101'), 'essai : pas de 2XP PK');
select pg_temp.check(not exists (select 1 from public.premium_payments where user_id = '00000000-0000-0000-0000-0000000f6101'), 'essai : aucun paiement rangé');
select pg_temp.check((pg_temp.pr('1')).next_cents = 6999 and (pg_temp.pr('1')).next_currency = 'eur', 'essai : prix du premier paiement gardé');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000f6101', false);
set role authenticated;
select pg_temp.check((public.game_state()->'premium'->>'status') = 'trialing' and (public.game_state()->'premium'->>'on')::boolean, 'game_state : essai en cours, lisible par l''app');
select pg_temp.check(pg_temp.fails('select public.trial_reminders_claim(5)', 'permission denied') and pg_temp.fails('select public.trial_reminders_release(null)', 'permission denied'), 'joueur : rappels inaccessibles');
select pg_temp.check(pg_temp.fails($$select public.apple_sub_apply(auth.uid(), '1', '1', 'fr.dropicards.app.dropipass.annuel', 'Production', 'trialing', now() + interval '1 year', true, 0, 'EUR', now())$$, 'permission denied'), 'joueur : s''offrir un essai refusé');
reset role;
-- B. Rappel : pas avant 2 jours, une seule fois, de nouveau si l'envoi a raté.
select pg_temp.check(public.trial_reminders_claim(20) = '[]'::jsonb, '14 jours avant : pas de rappel');
update public.premium set period_end = now() + interval '47 hours' where user_id = '00000000-0000-0000-0000-0000000f6101';
select pg_temp.check((select jsonb_array_length(r) = 1 and r->0->>'email' = 'essai61a@test.fr' and r->0->>'pseudo' = 'Essai611' and (r->0->>'cents')::int = 6999 and r->0->>'plan' = 'year'
  from (select public.trial_reminders_claim(20) r) x), '2 jours avant : e-mail, pseudo, prix, formule');
select pg_temp.check(public.trial_reminders_claim(20) = '[]'::jsonb, 'jamais deux fois');
select pg_temp.check(public.trial_reminders_release(array['00000000-0000-0000-0000-0000000f6101'::uuid]) = 1 and jsonb_array_length(public.trial_reminders_claim(20)) = 1, 'envoi raté : repart au passage suivant');
select pg_temp.sub('1', '6100000001', '6100000001', 'trialing', now() + interval '47 hours', true, 0) is not null;
select pg_temp.check(public.trial_reminders_claim(20) = '[]'::jsonb, 'même essai relu chez Apple : pas de nouvel e-mail');
-- C. Premier paiement : 2XP PK de 30 jours, une fois ; paiement rangé.
select pg_temp.check((pg_temp.sub('1', '6100000001', '6100000002', 'active', now() + interval '1 year', true, 6999)->>'xp_gift')::boolean, 'premier paiement : 2XP PK offert');
select pg_temp.check((select until > now() + interval '29 days' and until < now() + interval '31 days' from public.pk_boosts where user_id = '00000000-0000-0000-0000-0000000f6101'), '2XP PK : 30 jours');
select pg_temp.check((select count(*) = 1 and min(amount_cents) = 6999 from public.premium_payments where user_id = '00000000-0000-0000-0000-0000000f6101'), 'un paiement de 69,99 €');
select pg_temp.check(not (pg_temp.sub('1', '6100000001', '6100000003', 'active', now() + interval '2 years', true, 6999)->>'xp_gift')::boolean, 'renouvellement : pas de second cadeau');
select pg_temp.check((pg_temp.pr('1')).status = 'active' and (pg_temp.pr('1')).trial_end is not null, 'abonné, fin de l''essai gardée');
-- D. Essai arrêté : accès jusqu'au bout, pas de rappel, rien de payé.
select pg_temp.sub('2', '6100000010', '6100000010', 'trialing', now() + interval '30 hours', false, 0) is not null;
select pg_temp.check(public._premium_on('00000000-0000-0000-0000-0000000f6102') and (pg_temp.pr('2')).cancel_at_period_end, 'essai arrêté : avantages gardés jusqu''à la fin');
select pg_temp.check(public.trial_reminders_claim(20) = '[]'::jsonb, 'essai arrêté : pas d''e-mail');
select pg_temp.sub('2', '6100000010', '6100000010', 'canceled', now() - interval '1 minute', false, 0) is not null;
select pg_temp.check(not public._premium_on('00000000-0000-0000-0000-0000000f6102') and not exists (select 1 from public.premium_payments where user_id = '00000000-0000-0000-0000-0000000f6102'), 'essai fini sans suite : fermé, aucun paiement');
-- E. Paiement refusé à la fin de l'essai : pas de cadeau, pas de paiement.
select pg_temp.sub('3', '6100000020', '6100000020', 'past_due', now(), true, 0) is not null;
select pg_temp.check((pg_temp.pr('3')).xp_gift_at is null and not exists (select 1 from public.premium_payments where user_id = '00000000-0000-0000-0000-0000000f6103'), 'carte refusée : ni 2XP, ni paiement');
-- F. Ancienne fonction « apple » (11 paramètres, « active » à 0 €) : traitée comme un essai.
select pg_temp.check((public.apple_sub_apply(uid => '00000000-0000-0000-0000-0000000f6103', otx => '6100000020', tx => '6100000021', product => 'fr.dropicards.app.dropipass.mensuel', env => 'Production',
  st => 'active', ends_at => now() + interval '7 days', auto_renew => true, price_cents => 0, cur => 'EUR', paid => now())->>'trial')::boolean and (pg_temp.pr('3')).xp_gift_at is null, 'ancienne fonction : 0 € = essai, pas de 2XP');
delete from public.premium where user_id::text like '%f610%';
