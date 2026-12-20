-- Tests de 056_compte_existant.sql (base où 001 à 055 puis 056 sont installés).
\set ON_ERROR_STOP 1
reset role;
create or replace function pg_temp.check(ok boolean, label text) returns text language plpgsql as $$
begin if not ok then raise exception 'ÉCHEC : %', label; end if; return 'OK ' || label; end; $$;
grant execute on function pg_temp.check(boolean, text) to anon;
create or replace function pg_temp.fails(q text, msg text) returns boolean language plpgsql as $$
begin execute q; return false; exception when others then return position(msg in sqlerrm) > 0; end; $$;
grant execute on function pg_temp.fails(text, text) to anon;
create or replace function pg_temp.as_anon(ip text, q text) returns jsonb language plpgsql as $$
declare r jsonb; begin
  perform set_config('request.headers', json_build_object('x-forwarded-for', ip || ', 10.0.0.1')::text, false);
  set local role anon; execute q into r; reset role; return r;
end; $$;
delete from public.email_checks; delete from public.signup_attempt_notices;
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000f5601', 'Deja56@Gmail.com') on conflict do nothing;
update public.profiles set pseudo = 'Sacha56' where id = '00000000-0000-0000-0000-0000000f5601';

select pg_temp.check(to_regprocedure('public.email_taken(text)') is not null, '056 installé');
select pg_temp.check(pg_temp.as_anon('1.1.1.1', $q$select to_jsonb(public.email_taken('deja56@gmail.com'))$q$) = 'true', 'adresse inscrite : true (majuscules ignorées)');
select pg_temp.check(pg_temp.as_anon('1.1.1.1', $q$select to_jsonb(public.email_taken('  DEJA56@gmail.com '))$q$) = 'true', 'espaces et majuscules ignorés');
select pg_temp.check(pg_temp.as_anon('1.1.1.1', $q$select to_jsonb(public.email_taken('libre56@gmail.com'))$q$) = 'false', 'adresse libre : false');
select pg_temp.check(pg_temp.as_anon('1.1.1.1', $q$select to_jsonb(public.email_taken('pas-une-adresse'))$q$) = 'false', 'adresse mal écrite : false, sans compter');
select pg_temp.check((select count(*) from public.email_checks where ip_hash = public.email_check_ip('1.1.1.1')) = 3, '3 questions comptées pour cette connexion');
select pg_temp.check(not exists (select 1 from public.email_checks where ip_hash like '%1.1.1.1%'), 'adresse IP jamais gardée en clair');
select pg_temp.as_anon('1.1.1.1', $q$select to_jsonb(public.email_taken('x' || g || '@gmail.com')) from generate_series(1, 7) g limit 1$q$);
do $$ begin for i in 1..6 loop perform pg_temp.as_anon('1.1.1.1', 'select to_jsonb(public.email_taken(''y' || i || '@gmail.com''))'); end loop; exception when others then null; end $$;
select pg_temp.check(pg_temp.fails($q$select pg_temp.as_anon('1.1.1.1', 'select to_jsonb(public.email_taken(''z@gmail.com''))')$q$, 'Trop de vérifications'), '11ᵉ question en 10 min refusée');
select pg_temp.check(pg_temp.as_anon('2.2.2.2', $q$select to_jsonb(public.email_taken('deja56@gmail.com'))$q$) = 'true', 'autre connexion : réponse normale');
select pg_temp.check(pg_temp.fails($q$set local role anon; select public.signup_attempt_due('deja56@gmail.com', '3.3.3.3')$q$, 'permission'), 'signup_attempt_due interdit aux joueurs');
set role service_role;
select pg_temp.check((public.signup_attempt_due('deja56@gmail.com', '3.3.3.3')->>'due')::boolean and public.signup_attempt_due('x', '3.3.3.3') is not null, 'e-mail de sécurité dû');
reset role;
select pg_temp.check((select pseudo from public.profiles where id = '00000000-0000-0000-0000-0000000f5601') = 'Sacha56', 'pseudo lu');
set role service_role;
select pg_temp.check(public.signup_attempt_due('DEJA56@gmail.com', '4.4.4.4')->>'why' = 'recent', 'un seul e-mail de sécurité par 24 h');
select pg_temp.check(not (public.signup_attempt_due('inconnu56@gmail.com', '4.4.4.4')->>'due')::boolean, 'adresse inconnue : rien envoyé');
reset role;
insert into auth.users (id, email) select ('00000000-0000-0000-0000-0000000f57' || lpad(g::text, 2, '0'))::uuid, 'v' || g || '@gmail.com' from generate_series(1, 6) g on conflict do nothing;
set role service_role;
select pg_temp.check((select count(*) from generate_series(1, 6) g where (public.signup_attempt_due('v' || g || '@gmail.com', '5.5.5.5')->>'due')::boolean) = 5, '5 e-mails de sécurité par heure au plus pour une connexion');
reset role;
select pg_temp.check((public.signup_attempt_due('v6@gmail.com', '6.6.6.6')->>'due')::boolean, 'autre connexion : e-mail envoyé');
delete from public.email_checks; delete from public.signup_attempt_notices;
