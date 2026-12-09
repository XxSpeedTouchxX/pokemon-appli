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

-- 1. Booster PK : toujours 100 PK.
do $$ declare i int; r jsonb; begin
  for i in 1..12 loop
    perform pg_temp.age('00000000-0000-0000-0000-0000000f5001', 'booster');
    perform pg_temp.as_user('00000000-0000-0000-0000-0000000f5001');
    set local role authenticated;
    r := public.open_booster(gen_random_uuid());
    reset role;
    if (r->>'won')::int <> 100 or (r->>'base')::int <> 100 then raise exception 'ÉCHEC : booster à %', r->>'won'; end if;
  end loop;
end $$;
select pg_temp.check(true, 'Booster PK : 12 ouvertures, toujours 100 PK');
select pg_temp.check((select count(*) from public.ledger where user_id = '00000000-0000-0000-0000-0000000f5001' and kind = 'booster' and pk = 100) = 12, 'journal : 12 boosters à 100 PK');
select pg_temp.as_user('00000000-0000-0000-0000-0000000f5001');
set role authenticated;
select pg_temp.check(pg_temp.fails('select public.open_booster(gen_random_uuid())', 'pas encore prêt'), 'Booster : délai du grade gardé');
reset role;
-- 2XP PK : 200 PK.
insert into public.pk_boosts (user_id, until) values ('00000000-0000-0000-0000-0000000f5001', now() + interval '1 day')
  on conflict (user_id) do update set until = excluded.until;
select pg_temp.age('00000000-0000-0000-0000-0000000f5001', 'booster');
select pg_temp.as_user('00000000-0000-0000-0000-0000000f5001');
set role authenticated;
insert into sv values ('b2', public.open_booster(gen_random_uuid()));
select pg_temp.check((v->>'won')::int = 200 and (v->>'base')::int = 100 and (v->>'boost')::boolean, 'Booster en 2XP PK : 200 PK') from sv where k = 'b2';
reset role;
delete from public.pk_boosts where user_id = '00000000-0000-0000-0000-0000000f5001';

-- 2. Super booster au 5ᵉ jour d'affilée.
update public.wallets set pa_day = public._game_today() - 1, pa_run = 3, pa_streak = 3 where user_id = '00000000-0000-0000-0000-0000000f5001';
update public.game_throttle set n = 0;
select pg_temp.as_user('00000000-0000-0000-0000-0000000f5001');
set role authenticated;
insert into sv values ('p4', public.claim_daily_pa(gen_random_uuid()));
select pg_temp.check((v->>'run')::int = 4 and not (v->>'super')::boolean, '4ᵉ jour d''affilée : pas de super booster') from sv where k = 'p4';
select pg_temp.check(pg_temp.fails('select public.open_super_booster(gen_random_uuid())', 'Pas de super booster'), 'aucun super booster à ouvrir');
reset role;
update public.wallets set pa_day = public._game_today() - 1 where user_id = '00000000-0000-0000-0000-0000000f5001';
update public.game_throttle set n = 0;
select pg_temp.as_user('00000000-0000-0000-0000-0000000f5001');
set role authenticated;
insert into sv values ('p5', public.claim_daily_pa(gen_random_uuid()));
select pg_temp.check((v->>'run')::int = 5 and (v->>'super')::boolean, '5ᵉ jour d''affilée : super booster gagné') from sv where k = 'p5';
select pg_temp.check((public.skill_state()->>'super_boosters')::int = 1, 'skill_state : 1 super booster');
insert into sv values ('s1', public.open_super_booster(gen_random_uuid()));
select pg_temp.check((v->>'won')::int = 300 and (v->>'left')::int = 0, 'super booster : 300 PK fixes') from sv where k = 's1';
select pg_temp.check(pg_temp.fails('select public.open_super_booster(gen_random_uuid())', 'Pas de super booster'), 'super booster : une seule fois');
reset role;
select pg_temp.check((select pk from public.ledger where user_id = '00000000-0000-0000-0000-0000000f5001' and kind = 'super_booster' order by id desc limit 1) = 300, 'journal : super booster 300 PK');
-- 10ᵉ jour : encore un ; un jour manqué remet la série à 1.
update public.wallets set pa_day = public._game_today() - 1, pa_run = 9 where user_id = '00000000-0000-0000-0000-0000000f5001';
update public.game_throttle set n = 0;
select pg_temp.as_user('00000000-0000-0000-0000-0000000f5001');
set role authenticated;
select pg_temp.check((public.claim_daily_pa(gen_random_uuid())->>'super')::boolean, '10ᵉ jour d''affilée : nouveau super booster');
reset role;
update public.wallets set pa_day = public._game_today() - 2, pa_run = 4 where user_id = '00000000-0000-0000-0000-0000000f5001';
update public.game_throttle set n = 0;
select pg_temp.as_user('00000000-0000-0000-0000-0000000f5001');
set role authenticated;
insert into sv values ('pm', public.claim_daily_pa(gen_random_uuid()));
select pg_temp.check((v->>'run')::int = 1 and not (v->>'super')::boolean, 'un jour manqué : série repartie à 1, pas de super booster') from sv where k = 'pm';
reset role;

-- 3. Pile ou face retiré, « Plus ou moins cher ? ».
update public.wallets set pk_earned = 0 where user_id = '00000000-0000-0000-0000-0000000f5001';  -- redevient Recrue
update public.game_throttle set n = 0;
select pg_temp.as_user('00000000-0000-0000-0000-0000000f5002');
set role authenticated;
select pg_temp.check(pg_temp.fails('select public.flip_coin(gen_random_uuid())', 'Pile ou face est retiré'), 'pile ou face refusé');
reset role;
select pg_temp.as_user('00000000-0000-0000-0000-0000000f5001');
set role authenticated;
select pg_temp.check(pg_temp.fails('select public.quiz_start(gen_random_uuid())', 'grade Chasseur'), 'Plus ou moins cher : fermé à la Recrue');
reset role;
select pg_temp.as_user('00000000-0000-0000-0000-0000000f5002');
set role authenticated;
insert into sv values ('q', public.quiz_start('00000000-0000-0000-0000-00000000c501'));
select pg_temp.check((v->>'seed')::int > 0 and (v->>'n')::int = 5, 'Plus ou moins cher : graine et 5 questions') from sv where k = 'q';
select pg_temp.check((public.quiz_start('00000000-0000-0000-0000-00000000c501')->>'seed') = (select v->>'seed' from sv where k = 'q'), 'même demande rejouée : même partie');
select pg_temp.check(pg_temp.fails(format('select public.quiz_finish(%L, 3, gen_random_uuid())', (select v->>'round' from sv where k = 'q')), 'pas encore finie'), 'fin trop rapide refusée');
reset role;
update public.quiz_rounds set started_at = now() - interval '30 seconds' where id = (select (v->>'round')::uuid from sv where k = 'q');
update public.game_throttle set n = 0;
select pg_temp.as_user('00000000-0000-0000-0000-0000000f5002');
set role authenticated;
insert into sv values ('qf', public.quiz_finish((select (v->>'round')::uuid from sv where k = 'q'), 9, gen_random_uuid()));
select pg_temp.check((v->>'good')::int = 5 and (v->>'won')::int = 50, 'bonnes réponses plafonnées à 5 : 50 PK') from sv where k = 'qf';
select pg_temp.check(pg_temp.fails(format('select public.quiz_finish(%L, 5, gen_random_uuid())', (select v->>'round' from sv where k = 'q')), 'déjà finie'), 'une seule fin par partie');
select pg_temp.check(pg_temp.fails('select public.quiz_start(gen_random_uuid())', 'pas encore prêt'), 'Plus ou moins cher : délai du grade (journal « coin »)');
reset role;
select pg_temp.check((select ref from public.ledger where user_id = '00000000-0000-0000-0000-0000000f5002' and kind = 'coin' order by id desc limit 1) like 'Plus ou moins cher 5/5%', 'journal : « Plus ou moins cher 5/5 »');
select pg_temp.age('00000000-0000-0000-0000-0000000f5002', 'coin');
select pg_temp.as_user('00000000-0000-0000-0000-0000000f5002');
set role authenticated;
insert into sv values ('q2', public.quiz_start(gen_random_uuid()));
reset role;
update public.quiz_rounds set started_at = now() - interval '30 seconds' where id = (select (v->>'round')::uuid from sv where k = 'q2');
select pg_temp.as_user('00000000-0000-0000-0000-0000000f5002');
set role authenticated;
select pg_temp.check((public.quiz_finish((select (v->>'round')::uuid from sv where k = 'q2'), -4, gen_random_uuid())->>'won')::int = 0, '0 bonne réponse (ou moins) : 0 PK, jamais de perte');
reset role;
select pg_temp.check((select pk from public.wallets where user_id = '00000000-0000-0000-0000-0000000f5002') = 1050, 'solde : 1 000 + 50, rien retiré');

-- 4. Mémo des cartes (ouvert à la Recrue).
select pg_temp.as_user('00000000-0000-0000-0000-0000000f5001');
set role authenticated;
insert into sv values ('m', public.memo_start(gen_random_uuid()));
select pg_temp.check(jsonb_array_length(v->'layout') = 12
  and (select bool_and(c = 2) from (select count(*) c from jsonb_array_elements_text(v->'layout') x group by x) t)
  and (select count(distinct x) from jsonb_array_elements_text(v->'layout') x) = 6, 'Mémo : 12 cartes, 6 paires') from sv where k = 'm';
select pg_temp.check(pg_temp.fails('select public.memo_start(gen_random_uuid())', 'pas encore prêt') = false, 'nouveau départ possible tant que rien n''est fini (l''ancienne partie est remplacée)');
reset role;
-- Coups parfaits d'une grille : chaque paire retournée d'un coup.
create or replace function pg_temp.perfect(lay jsonb) returns int[] language sql as $$
  select array_agg(i order by p, i) from (select (o - 1)::int as i, x::int as p from jsonb_array_elements_text(lay) with ordinality t(x, o)) s;
$$;
grant execute on function pg_temp.perfect(jsonb) to authenticated;
delete from sv where k = 'm';
select pg_temp.as_user('00000000-0000-0000-0000-0000000f5001');
set role authenticated;
insert into sv values ('m', public.memo_start(gen_random_uuid()));
reset role;
select pg_temp.check(pg_temp.fails(format('select public.memo_finish(%L, %L::int[], gen_random_uuid())', (select v->>'round' from sv where k = 'm'), pg_temp.perfect((select v->'layout' from sv where k = 'm'))), 'pas encore finie'), 'Mémo : fin trop rapide refusée');
update public.memo_rounds set started_at = now() - interval '40 seconds' where id = (select (v->>'round')::uuid from sv where k = 'm');
update public.game_throttle set n = 0;
select pg_temp.as_user('00000000-0000-0000-0000-0000000f5001');
set role authenticated;
select pg_temp.check(pg_temp.fails(format('select public.memo_finish(%L, %L::int[], gen_random_uuid())', (select v->>'round' from sv where k = 'm'), '{0,0}'), 'Coup impossible'), 'Mémo : même carte deux fois refusée');
insert into sv values ('mf', public.memo_finish((select (v->>'round')::uuid from sv where k = 'm'), pg_temp.perfect((select v->'layout' from sv where k = 'm')), gen_random_uuid()));
select pg_temp.check((v->>'moves')::int = 6 and (v->>'pairs')::int = 6 and (v->>'won')::int = 60, 'Mémo parfait : 6 coups, 60 PK') from sv where k = 'mf';
select pg_temp.check(pg_temp.fails('select public.memo_start(gen_random_uuid())', 'pas encore prêt'), 'Mémo : délai du grade');
reset role;
-- 9 coups (3 ratés puis les paires) : 40 PK ; partie pas finie : 0 PK.
create or replace function pg_temp.with_miss(lay jsonb, n int) returns int[] language plpgsql as $$
declare p int[] := pg_temp.perfect(lay); miss int[] := '{}'; k int;
begin
  for k in 1..n loop miss := miss || array[p[1], p[3]]; end loop;   -- p[1] et p[3] : deux paires différentes
  return miss || p;
end; $$;
grant execute on function pg_temp.with_miss(jsonb, int) to authenticated;
select pg_temp.age('00000000-0000-0000-0000-0000000f5001', 'memo');
select pg_temp.as_user('00000000-0000-0000-0000-0000000f5001');
set role authenticated;
insert into sv values ('m9', public.memo_start(gen_random_uuid()));
reset role;
update public.memo_rounds set started_at = now() - interval '40 seconds' where id = (select (v->>'round')::uuid from sv where k = 'm9');
select pg_temp.as_user('00000000-0000-0000-0000-0000000f5001');
set role authenticated;
select pg_temp.check((public.memo_finish((select (v->>'round')::uuid from sv where k = 'm9'), pg_temp.with_miss((select v->'layout' from sv where k = 'm9'), 3), gen_random_uuid())->>'won')::int = 40, 'Mémo en 9 coups : 40 PK');
reset role;
select pg_temp.age('00000000-0000-0000-0000-0000000f5001', 'memo');
select pg_temp.as_user('00000000-0000-0000-0000-0000000f5001');
set role authenticated;
insert into sv values ('m0', public.memo_start(gen_random_uuid()));
reset role;
update public.memo_rounds set started_at = now() - interval '40 seconds' where id = (select (v->>'round')::uuid from sv where k = 'm0');
select pg_temp.as_user('00000000-0000-0000-0000-0000000f5001');
set role authenticated;
select pg_temp.check((public.memo_finish((select (v->>'round')::uuid from sv where k = 'm0'), (pg_temp.perfect((select v->'layout' from sv where k = 'm0')))[1:6], gen_random_uuid())->>'won')::int = 0, 'Mémo pas fini (3 paires) : 0 PK');
select pg_temp.check((public.skill_state()->>'memo_h')::int > 0 and public.skill_state() ? 'memo_last', 'skill_state : délai et dernière partie du Mémo');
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
select pg_temp.check(position('Plus ou moins cher ? prêt' in (select prosrc from pg_proc where oid = 'public.push_due(timestamptz, int)'::regprocedure)) > 0
  and position('relancer la pièce' in (select prosrc from pg_proc where oid = 'public.push_due(timestamptz, int)'::regprocedure)) = 0, 'notification : « Plus ou moins cher ? prêt »');

-- Remise en état.
reset role;
update public.game_grades g set comp = s.comp, mega = s.mega from gg_save50 s where g.i = s.i;
