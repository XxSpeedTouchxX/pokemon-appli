-- Tests de 050_jeux_sans_hasard.sql (sur une base où 001 à 049 puis 050 sont installés) : plus aucun gain au hasard.
\set ON_ERROR_STOP 1
reset role;
create or replace function pg_temp.check(ok boolean, label text) returns text language plpgsql as $$
begin if not ok then raise exception 'ÉCHEC : %', label; end if; return 'OK ' || label; end; $$;
grant execute on function pg_temp.check(boolean, text) to authenticated, anon, service_role;
create or replace function pg_temp.fails(q text, msg text) returns boolean language plpgsql as $$
begin execute q; return false; exception when others then return position(msg in sqlerrm) > 0; end; $$;
grant execute on function pg_temp.fails(text, text) to authenticated;
create temp table sv (k text primary key, v jsonb);
grant all on sv to authenticated;

select pg_temp.check(obj_description('public.skill_state()'::regprocedure, 'pg_proc') like '050%', '050 installé (repère de 000_verifier.sql)');

-- Joueurs : r Recrue, c Chasseur, k Collectionneur.
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000f5001', 'recrue50@gmail.com'),
  ('00000000-0000-0000-0000-0000000f5002', 'chasseur50@gmail.com'), ('00000000-0000-0000-0000-0000000f5003', 'collec50@gmail.com') on conflict do nothing;
create temp table gg_save50 as select * from public.game_grades;
update public.game_grades set comp = 0, mega = 0 where i in (1, 2);
update public.wallets set pk = 1000, pk_earned = 0 where user_id = '00000000-0000-0000-0000-0000000f5001';
update public.wallets set pk = 1000, pk_earned = (select pk_earned from public.game_grades where i = 1) where user_id = '00000000-0000-0000-0000-0000000f5002';
update public.wallets set pk = 1000, pk_earned = (select pk_earned from public.game_grades where i = 2) where user_id = '00000000-0000-0000-0000-0000000f5003';
select pg_temp.check(public._game_grade('00000000-0000-0000-0000-0000000f5001') = 0 and public._game_grade('00000000-0000-0000-0000-0000000f5002') = 1
  and public._game_grade('00000000-0000-0000-0000-0000000f5003') = 2, 'grades du test : Recrue, Chasseur, Collectionneur');

-- Vieillit les lignes du journal d'un joueur (délais remis à zéro) et vide le compteur d'actions.
create or replace function pg_temp.age(uid uuid, k text) returns void language plpgsql as $$
begin
  alter table public.ledger disable trigger ledger_no_change;
  update public.ledger set at = now() - interval '30 hours' where user_id = uid and kind = k;
  alter table public.ledger enable trigger ledger_no_change;
  update public.game_throttle set n = 0;
end; $$;
create or replace function pg_temp.as_user(uid uuid) returns void language sql as $$
  select set_config('request.jwt.claim.sub', uid::text, false);
$$;

-- 1. Booster PK : 100 PK, le 6ᵉ d'affilée 300 PK, puis la série repart.
create or replace function pg_temp.open1(uid uuid) returns jsonb language plpgsql as $$
declare r jsonb; begin
  perform pg_temp.age(uid, 'booster');
  perform pg_temp.as_user(uid);
  set local role authenticated;
  r := public.open_booster(gen_random_uuid());
  reset role;
  return r;
end; $$;
do $$ declare i int; r jsonb; want int; begin
  for i in 1..12 loop
    r := pg_temp.open1('00000000-0000-0000-0000-0000000f5001');
    want := case when i % 6 = 0 then 300 else 100 end;
    if (r->>'won')::int <> want or (r->>'base')::int <> want or (r->>'jackpot')::boolean <> (i % 6 = 0) or (r->>'run')::int <> i % 6 then
      raise exception 'ÉCHEC : booster n° % à % (série %)', i, r->>'won', r->>'run';
    end if;
  end loop;
end $$;
select pg_temp.check(true, 'Booster PK : 5 × 100 PK puis 300 PK au 6ᵉ, deux fois de suite');
select pg_temp.check((select count(*) from public.ledger where user_id = '00000000-0000-0000-0000-0000000f5001' and kind = 'booster' and pk = 100) = 10
  and (select count(*) from public.ledger where user_id = '00000000-0000-0000-0000-0000000f5001' and kind = 'booster' and pk = 300) = 2, 'journal : 10 boosters à 100 PK, 2 à 300 PK');
select pg_temp.as_user('00000000-0000-0000-0000-0000000f5001');
set role authenticated;
select pg_temp.check(pg_temp.fails('select public.open_booster(gen_random_uuid())', 'pas encore prêt'), 'Booster : délai du grade gardé');
select pg_temp.check((public.skill_state()->>'booster_run')::int = 0, 'skill_state : série repartie à 0 après le 6ᵉ');
select pg_temp.check((select n from public.booster_runs) = 0, 'le joueur lit seulement sa propre série');
select pg_temp.check(pg_temp.fails('update public.booster_runs set n = 5', 'permission'), 'le joueur ne peut pas changer sa série');
reset role;
-- Délai du booster sans effet : 20 h sans connexion, la série continue.
select pg_temp.open1('00000000-0000-0000-0000-0000000f5001');
select pg_temp.open1('00000000-0000-0000-0000-0000000f5001');
update public.booster_runs set seen_at = now() - interval '20 hours' where user_id = '00000000-0000-0000-0000-0000000f5001';
select pg_temp.check((pg_temp.open1('00000000-0000-0000-0000-0000000f5001')->>'run')::int = 3, '20 h sans connexion : la série continue (3/5)');
-- Plus de 24 h sans connexion : la série repart à zéro.
update public.booster_runs set seen_at = now() - interval '25 hours' where user_id = '00000000-0000-0000-0000-0000000f5001';
select pg_temp.as_user('00000000-0000-0000-0000-0000000f5001');
set role authenticated;
select pg_temp.check((public.skill_state()->>'booster_run')::int = 0, 'skill_state : 25 h sans connexion, série à 0');
reset role;
insert into sv values ('r1', pg_temp.open1('00000000-0000-0000-0000-0000000f5001'));
select pg_temp.check((v->>'run')::int = 1 and (v->>'won')::int = 100, '25 h sans connexion : série repartie (1/5, 100 PK)') from sv where k = 'r1';
-- Une connexion (temps passé, 025) garde la série ; après 24 h d'absence, elle la remet à zéro.
update public.booster_runs set n = 4, seen_at = now() - interval '23 hours' where user_id = '00000000-0000-0000-0000-0000000f5001';
select pg_temp.as_user('00000000-0000-0000-0000-0000000f5001');
set role authenticated;
select public.track_time(30, true);
reset role;
select pg_temp.check((select n from public.booster_runs where user_id = '00000000-0000-0000-0000-0000000f5001') = 4
  and (select seen_at from public.booster_runs where user_id = '00000000-0000-0000-0000-0000000f5001') > now() - interval '1 minute', 'connexion après 23 h : série gardée (4/5), connexion notée');
update public.booster_runs set seen_at = now() - interval '30 hours' where user_id = '00000000-0000-0000-0000-0000000f5001';
select pg_temp.as_user('00000000-0000-0000-0000-0000000f5001');
set role authenticated;
select public.track_time(30, true);
reset role;
select pg_temp.check((select n from public.booster_runs where user_id = '00000000-0000-0000-0000-0000000f5001') = 0, 'connexion après 30 h : série remise à zéro');
-- 2XP PK : 200 PK, et 600 PK au 6ᵉ.
insert into public.pk_boosts (user_id, until) values ('00000000-0000-0000-0000-0000000f5001', now() + interval '1 day')
  on conflict (user_id) do update set until = excluded.until;
insert into sv values ('b2', pg_temp.open1('00000000-0000-0000-0000-0000000f5001'));
select pg_temp.check((v->>'won')::int = 200 and (v->>'base')::int = 100 and (v->>'boost')::boolean, 'Booster en 2XP PK : 200 PK') from sv where k = 'b2';
update public.booster_runs set n = 5 where user_id = '00000000-0000-0000-0000-0000000f5001';
insert into sv values ('b6', pg_temp.open1('00000000-0000-0000-0000-0000000f5001'));
select pg_temp.check((v->>'won')::int = 600 and (v->>'base')::int = 300 and (v->>'jackpot')::boolean, '6ᵉ booster en 2XP PK : 600 PK') from sv where k = 'b6';
delete from public.pk_boosts where user_id = '00000000-0000-0000-0000-0000000f5001';

-- 2. PA du jour : plus de super booster (boîte offerte au 7ᵉ jour gardée).
select pg_temp.check(to_regprocedure('public.open_super_booster(uuid)') is null and to_regclass('public.super_boosters') is null, 'super booster des PA retiré');
update public.wallets set pa_day = public._game_today() - 1, pa_run = 4, pa_streak = 3 where user_id = '00000000-0000-0000-0000-0000000f5001';
update public.game_throttle set n = 0;
select pg_temp.as_user('00000000-0000-0000-0000-0000000f5001');
set role authenticated;
insert into sv values ('p5', public.claim_daily_pa(gen_random_uuid()));
select pg_temp.check((v->>'run')::int = 5 and not (v ? 'super'), '5ᵉ jour d''affilée : PA seulement') from sv where k = 'p5';
reset role;
update public.wallets set pa_day = public._game_today() - 1, pa_run = 6 where user_id = '00000000-0000-0000-0000-0000000f5001';
update public.game_throttle set n = 0;
select pg_temp.as_user('00000000-0000-0000-0000-0000000f5001');
set role authenticated;
select pg_temp.check((public.claim_daily_pa(gen_random_uuid())->>'gift')::boolean, '7ᵉ jour d''affilée : boîte offerte gardée');
reset role;

-- 3. Pile ou face et « Plus ou moins cher ? » retirés.
update public.wallets set pk_earned = 0 where user_id = '00000000-0000-0000-0000-0000000f5001';  -- redevient Recrue
update public.game_throttle set n = 0;
select pg_temp.as_user('00000000-0000-0000-0000-0000000f5002');
set role authenticated;
select pg_temp.check(pg_temp.fails('select public.flip_coin(gen_random_uuid())', 'Pile ou face est retiré'), 'pile ou face refusé');
reset role;
select pg_temp.check(to_regprocedure('public.quiz_start(uuid)') is null and to_regclass('public.quiz_rounds') is null, '« Plus ou moins cher ? » retiré');

-- 4. Cartes éclair : à la place de pile ou face (dès Chasseur, délai de la pièce, journal « coin »).
select pg_temp.as_user('00000000-0000-0000-0000-0000000f5001');
set role authenticated;
select pg_temp.check(pg_temp.fails('select public.memo_start(gen_random_uuid())', 'grade Chasseur'), 'Cartes éclair : fermé à la Recrue');
reset role;
select pg_temp.as_user('00000000-0000-0000-0000-0000000f5002');
set role authenticated;
insert into sv values ('m', public.memo_start('00000000-0000-0000-0000-00000000c501'));
select pg_temp.check(jsonb_array_length(v->'layout') = 12
  and (select bool_and(c = 2) from (select count(*) c from jsonb_array_elements_text(v->'layout') x group by x) t)
  and (select count(distinct x) from jsonb_array_elements_text(v->'layout') x) = 6, 'Cartes éclair : 12 cartes, 6 paires') from sv where k = 'm';
select pg_temp.check((public.memo_start('00000000-0000-0000-0000-00000000c501')->>'round') = (select v->>'round' from sv where k = 'm'), 'même demande rejouée : même partie');
reset role;
-- Coups parfaits d'une grille : chaque paire retournée d'un coup ; with_miss : n erreurs d'abord.
create or replace function pg_temp.perfect(lay jsonb) returns int[] language sql as $$
  select array_agg(i order by p, i) from (select (o - 1)::int as i, x::int as p from jsonb_array_elements_text(lay) with ordinality t(x, o)) s;
$$;
grant execute on function pg_temp.perfect(jsonb) to authenticated;
create or replace function pg_temp.with_miss(lay jsonb, n int) returns int[] language plpgsql as $$
declare p int[] := pg_temp.perfect(lay); miss int[] := '{}'; k int;
begin
  for k in 1..n loop miss := miss || array[p[1], p[3]]; end loop;   -- p[1] et p[3] : deux paires différentes
  return miss || p;
end; $$;
grant execute on function pg_temp.with_miss(jsonb, int) to authenticated;
-- Joue une partie complète du joueur Chasseur avec n erreurs ; renvoie la réponse du serveur.
create or replace function pg_temp.play(n int) returns jsonb language plpgsql as $$
declare st jsonb; r jsonb; begin
  perform pg_temp.age('00000000-0000-0000-0000-0000000f5002', 'coin');
  perform pg_temp.as_user('00000000-0000-0000-0000-0000000f5002');
  set local role authenticated;
  st := public.memo_start(gen_random_uuid());
  reset role;
  update public.memo_rounds set started_at = now() - interval '40 seconds' where id = (st->>'round')::uuid;
  set local role authenticated;
  r := public.memo_finish((st->>'round')::uuid, pg_temp.with_miss(st->'layout', n), gen_random_uuid());
  reset role;
  return r;
end; $$;
select pg_temp.check(pg_temp.fails(format('select public.memo_finish(%L, %L::int[], gen_random_uuid())', (select v->>'round' from sv where k = 'm'), pg_temp.perfect((select v->'layout' from sv where k = 'm'))), 'pas encore finie'), 'fin trop rapide refusée');
update public.memo_rounds set started_at = now() - interval '40 seconds' where id = (select (v->>'round')::uuid from sv where k = 'm');
update public.game_throttle set n = 0;
select pg_temp.as_user('00000000-0000-0000-0000-0000000f5002');
set role authenticated;
select pg_temp.check(pg_temp.fails(format('select public.memo_finish(%L, %L::int[], gen_random_uuid())', (select v->>'round' from sv where k = 'm'), '{0,0}'), 'Coup impossible'), 'même carte deux fois refusée');
insert into sv values ('mf', public.memo_finish((select (v->>'round')::uuid from sv where k = 'm'), pg_temp.perfect((select v->'layout' from sv where k = 'm')), gen_random_uuid()));
select pg_temp.check((v->>'errors')::int = 0 and (v->>'pairs')::int = 6 and (v->>'won')::int = 150, 'sans aucune erreur : 150 PK') from sv where k = 'mf';
select pg_temp.check(pg_temp.fails('select public.memo_start(gen_random_uuid())', 'pas encore prêt'), 'délai du grade (journal « coin »)');
select pg_temp.check(pg_temp.fails(format('select public.memo_finish(%L, %L::int[], gen_random_uuid())', (select v->>'round' from sv where k = 'm'), pg_temp.perfect((select v->'layout' from sv where k = 'm'))), 'déjà finie'), 'une seule fin par partie');
reset role;
select pg_temp.check((select ref from public.ledger where user_id = '00000000-0000-0000-0000-0000000f5002' and kind = 'coin' order by id desc limit 1) like 'Cartes éclair 6/6, 0 erreur%', 'journal « coin » : « Cartes éclair 6/6, 0 erreur »');
select pg_temp.check((pg_temp.play(1)->>'won')::int = 50, '1 erreur : 50 PK');
select pg_temp.check((pg_temp.play(2)->>'won')::int = 50, '2 erreurs : 50 PK');
insert into sv values ('m3', pg_temp.play(3));
select pg_temp.check((v->>'won')::int = 0 and (v->>'over')::boolean and (v->>'pairs')::int = 0, '3 erreurs : partie terminée, 0 PK (coups suivants ignorés)') from sv where k = 'm3';
select pg_temp.check((pg_temp.play(5)->>'won')::int = 0, '5 erreurs : 0 PK');
select pg_temp.check((select pk from public.wallets where user_id = '00000000-0000-0000-0000-0000000f5002') = 1250, 'solde : 1 000 + 150 + 50 + 50, rien retiré');
-- 2XP PK : 300 PK sans erreur.
insert into public.pk_boosts (user_id, until) values ('00000000-0000-0000-0000-0000000f5002', now() + interval '1 day') on conflict (user_id) do update set until = excluded.until;
select pg_temp.check((pg_temp.play(0)->>'won')::int = 300, '2XP PK : 300 PK sans erreur');
delete from public.pk_boosts where user_id = '00000000-0000-0000-0000-0000000f5002';
select pg_temp.as_user('00000000-0000-0000-0000-0000000f5002');
set role authenticated;
select pg_temp.check((public.skill_state()->>'memo_h')::int = (select coin_h from public.game_grades where i = 1) and public.skill_state() ? 'memo_last', 'skill_state : délai de la pièce et dernière partie');
reset role;

-- 5. Safari éclair : jamais de perte.
select pg_temp.check(public._safari_pts(1) = array[2, 1, 1] and public._safari_pts(2) = array[3, 1, 2] and public._safari_pts(3) = array[4, 1, 3], 'Safari : +2/−1, +3/−1, +4/−1');
create or replace function pg_temp.pick(k text, ok boolean, n int) returns int[] language sql as $$
  select coalesce(array(select (e->>'i')::int from jsonb_array_elements((select v->'spawns' from sv where sv.k = pick.k)) e where (e->>'ok')::boolean = ok limit n), '{}');
$$;
grant execute on function pg_temp.pick(text, boolean, int) to authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-0000000f5003');
set role authenticated;
insert into sv values ('sd', public.safari_start(gen_random_uuid(), 3));
reset role;
update public.safari_rounds set started_at = now() - interval '25 seconds' where id = (select (v->>'round')::uuid from sv where k = 'sd');
update public.game_throttle set n = 0;
select pg_temp.as_user('00000000-0000-0000-0000-0000000f5003');
set role authenticated;
insert into sv values ('sdf', public.safari_finish((select (v->>'round')::uuid from sv where k = 'sd'), pg_temp.pick('sd', true, 2) || pg_temp.pick('sd', false, 12), gen_random_uuid()));
select pg_temp.check((v->>'won')::int = 0 and (v->>'pk')::int = 1000, 'Difficile : 2 bons, 12 erreurs = 0 PK, solde intact') from sv where k = 'sdf';
reset role;
select pg_temp.age('00000000-0000-0000-0000-0000000f5003', 'safari');
select pg_temp.as_user('00000000-0000-0000-0000-0000000f5003');
set role authenticated;
insert into sv values ('s3', public.safari_start(gen_random_uuid(), 3));
reset role;
update public.safari_rounds set started_at = now() - interval '25 seconds' where id = (select (v->>'round')::uuid from sv where k = 's3');
select pg_temp.as_user('00000000-0000-0000-0000-0000000f5003');
set role authenticated;
select pg_temp.check((public.safari_finish((select (v->>'round')::uuid from sv where k = 's3'), pg_temp.pick('s3', true, 18), gen_random_uuid())->>'won')::int = 72, 'Difficile sans faute : 72 PK (144 avant)');
reset role;
select pg_temp.age('00000000-0000-0000-0000-0000000f5003', 'safari');
select pg_temp.as_user('00000000-0000-0000-0000-0000000f5003');
set role authenticated;
insert into sv values ('s2', public.safari_start(gen_random_uuid(), 2));
reset role;
update public.safari_rounds set started_at = now() - interval '25 seconds' where id = (select (v->>'round')::uuid from sv where k = 's2');
select pg_temp.as_user('00000000-0000-0000-0000-0000000f5003');
set role authenticated;
select pg_temp.check((public.safari_finish((select (v->>'round')::uuid from sv where k = 's2'), pg_temp.pick('s2', true, 10) || pg_temp.pick('s2', false, 4), gen_random_uuid())->>'won')::int = 26, 'Normal : 10 bons, 4 erreurs = 26 PK');
reset role;
select pg_temp.check(not exists (select 1 from public.ledger where kind = 'safari' and pk < 0 and user_id = '00000000-0000-0000-0000-0000000f5003'), 'Safari : aucune ligne négative au journal');

-- 6. Notifications : plus de « pièce ».
select pg_temp.check(position('Cartes éclair prêt' in (select prosrc from pg_proc where oid = 'public.push_due(timestamptz, int)'::regprocedure)) > 0
  and position('relancer la pièce' in (select prosrc from pg_proc where oid = 'public.push_due(timestamptz, int)'::regprocedure)) = 0, 'notification : « Cartes éclair prêt »');

-- Remise en état.
reset role;
update public.game_grades g set comp = s.comp, mega = s.mega from gg_save50 s where g.i = s.i;
