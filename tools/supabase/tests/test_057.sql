-- Tests de 057_parrainage_email.sql (base où 001 à 056 puis 057 sont installés).
\set ON_ERROR_STOP 1
reset role;
create or replace function pg_temp.check(ok boolean, label text) returns text language plpgsql as $$
begin if not ok then raise exception 'ÉCHEC : %', label; end if; return 'OK ' || label; end; $$;
create or replace function pg_temp.as_user(u text) returns void language sql as $$ select set_config('request.jwt.claim.sub', u, false) $$;
grant execute on function pg_temp.check(boolean, text) to authenticated, anon;
update public.game_throttle set n = 0;

select pg_temp.check(to_regprocedure('public.pl_email_confirmed()') is not null, '057 installé');
-- Parrain P57 ; filleul F57 inscrit avec son code, adresse pas encore validée.
insert into auth.users (id, email, email_confirmed_at, created_at) values
  ('00000000-0000-0000-0000-0000000f5701', 'parrain57@gmail.com', now() - interval '30 days', now() - interval '30 days') on conflict do nothing;
update public.profiles set pseudo = 'Parrain57' where id = '00000000-0000-0000-0000-0000000f5701';
insert into public.pl_codes (user_id, code) values ('00000000-0000-0000-0000-0000000f5701', 'PARR57') on conflict do nothing;
insert into auth.users (id, email, raw_user_meta_data, created_at) values
  ('00000000-0000-0000-0000-0000000f5702', 'filleul57@gmail.com', '{"parrain":"PARR57"}', now()) on conflict do nothing;
update public.profiles set pseudo = 'Filleul57' where id = '00000000-0000-0000-0000-0000000f5702';
select pg_temp.check(exists (select 1 from public.pl_referrals where filleul = '00000000-0000-0000-0000-0000000f5702' and parrain = '00000000-0000-0000-0000-0000000f5701' and qualified_at is null), 'filleul relié, pas encore qualifié');
select pg_temp.check(not exists (select 1 from public.pl_ledger where user_id = '00000000-0000-0000-0000-0000000f5701' and kind = 'referral' and ref = '00000000-0000-0000-0000-0000000f5702'), 'adresse non validée : pas de 200 PL');
select pg_temp.check((public._pl_ref_progress('00000000-0000-0000-0000-0000000f5702')->>'need')::int = 0, 'avancement : plus aucun jour demandé (need = 0)');
-- Validation de l'adresse (lien ou code) : 200 PL tout de suite, sans aucune ouverture de l'app.
update auth.users set email_confirmed_at = now() where id = '00000000-0000-0000-0000-0000000f5702';
select pg_temp.check((select count(*) = 1 and sum(pl) = 200 from public.pl_ledger where user_id = '00000000-0000-0000-0000-0000000f5701' and kind = 'referral' and ref = '00000000-0000-0000-0000-0000000f5702'), 'adresse validée : 200 PL au parrain aussitôt');
select pg_temp.check(exists (select 1 from public.pl_referrals where filleul = '00000000-0000-0000-0000-0000000f5702' and counted and qualified_at is not null), 'parrainage compté');
-- Le parrain voit son gain (animation).
select pg_temp.as_user('00000000-0000-0000-0000-0000000f5701');
set role authenticated;
create temp table s57 as select public.pl_state() as j;
reset role;
select pg_temp.check((select count(*) = 1 from s57, jsonb_array_elements(j->'new') g where g->>'kind' = 'referral' and (g->>'pl')::int = 200), 'parrain : « +200 PL » dans ses nouveaux gains');
select pg_temp.check((select x->>'state' = 'ok' from s57, jsonb_array_elements(j->'filleuls') x where x->>'pseudo' = 'Filleul57'), 'parrain : filleul « ok » dans sa liste');
-- Une 2ᵉ validation (nouvelle adresse) ne redonne rien.
update auth.users set email_confirmed_at = null where id = '00000000-0000-0000-0000-0000000f5702';
update auth.users set email_confirmed_at = now() where id = '00000000-0000-0000-0000-0000000f5702';
select pg_temp.check((select count(*) = 1 from public.pl_ledger where user_id = '00000000-0000-0000-0000-0000000f5701' and kind = 'referral' and ref = '00000000-0000-0000-0000-0000000f5702'), 'jamais 2 fois les 200 PL');
-- Alias Gmail d'un compte plus ancien : relié, mais sans PL.
insert into auth.users (id, email, raw_user_meta_data, created_at) values
  ('00000000-0000-0000-0000-0000000f5703', 'parrain.57+2@gmail.com', '{"parrain":"PARR57"}', now()) on conflict do nothing;
update auth.users set email_confirmed_at = now() where id = '00000000-0000-0000-0000-0000000f5703';
select pg_temp.check(exists (select 1 from public.pl_referrals where filleul = '00000000-0000-0000-0000-0000000f5703' and qualified_at is not null and not counted), 'alias du parrain : qualifié mais pas compté');
select pg_temp.check((select count(*) = 1 from public.pl_ledger where user_id = '00000000-0000-0000-0000-0000000f5701' and kind = 'referral'), 'alias : aucun PL en plus');
-- Filleul ancien (20 jours) qui valide enfin son adresse : compte quand même (plus de délai de 14 jours).
insert into auth.users (id, email, created_at) values ('00000000-0000-0000-0000-0000000f5704', 'tardif57@gmail.com', now() - interval '20 days') on conflict do nothing;
insert into public.pl_referrals (filleul, parrain, season, created_at) values ('00000000-0000-0000-0000-0000000f5704', '00000000-0000-0000-0000-0000000f5701', public._pl_season(), now() - interval '20 days') on conflict do nothing;
update auth.users set email_confirmed_at = now() where id = '00000000-0000-0000-0000-0000000f5704';
select pg_temp.check((select count(*) = 2 from public.pl_ledger where user_id = '00000000-0000-0000-0000-0000000f5701' and kind = 'referral'), 'adresse validée après 20 jours : 200 PL quand même');
-- Une erreur pendant le calcul n'empêche jamais la validation.
select pg_temp.check((select count(*) from pg_trigger where tgname = 'pl_parrain_email') = 1, 'déclencheur posé sur la validation de l''adresse');
