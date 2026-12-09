-- Tests de 052_superbooster_jours.sql (sur une base où 001 à 051 puis 052 sont installés).
-- Un « jour qui passe » est simulé en reculant d'un jour la date du dernier booster (last_day).
\set ON_ERROR_STOP 1
reset role;
create or replace function pg_temp.check(ok boolean, label text) returns text language plpgsql as $$
begin if not ok then raise exception 'ÉCHEC : %', label; end if; return 'OK ' || label; end; $$;
grant execute on function pg_temp.check(boolean, text) to authenticated, anon, service_role;

select pg_temp.check(obj_description('public.skill_state()'::regprocedure, 'pg_proc') like '052%', '052 installé (repère de 000_verifier.sql)');
select pg_temp.check(not exists (select 1 from pg_trigger where tgname = 'app_time_booster_seen'), 'déclencheur des 24 h sans connexion retiré');

insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000f5201', 'superb52@gmail.com') on conflict do nothing;
update public.wallets set pk = 1000 where user_id = '00000000-0000-0000-0000-0000000f5201';

create or replace function pg_temp.open1(uid uuid) returns jsonb language plpgsql as $$
declare r jsonb; begin
  alter table public.ledger disable trigger ledger_no_change;
  update public.ledger set at = now() - interval '30 hours' where user_id = uid and kind = 'booster';
  alter table public.ledger enable trigger ledger_no_change;
  update public.game_throttle set n = 0;
  perform set_config('request.jwt.claim.sub', uid::text, false);
  set local role authenticated;
  r := public.open_booster(gen_random_uuid());
  reset role;
  return r;
end; $$;
-- Un jour passe : le dernier booster date de la veille.
create or replace function pg_temp.next_day(uid uuid, k int default 1) returns void language sql as $$
  update public.booster_runs set last_day = last_day - k where user_id = uid;
$$;
create or replace function pg_temp.state(uid uuid) returns jsonb language plpgsql as $$
declare r jsonb; begin
  perform set_config('request.jwt.claim.sub', uid::text, false);
  set local role authenticated;
  r := public.skill_state();
  reset role;
  return r;
end; $$;

-- 1. Cinq jours d'affilée, puis le Superbooster.
do $$ declare u uuid := '00000000-0000-0000-0000-0000000f5201'; r jsonb; d int; begin
  for d in 1..5 loop
    if d > 1 then perform pg_temp.next_day(u); end if;
    r := pg_temp.open1(u);
    if (r->>'won')::int <> 100 or (r->>'run')::int <> d or (r->>'jackpot')::boolean then
      raise exception 'ÉCHEC : jour % : % PK, série %', d, r->>'won', r->>'run';
    end if;
  end loop;
end $$;
select pg_temp.check(true, '5 jours d''affilée : 100 PK chaque jour, série 1 à 5');
-- Le jour 5, deuxième ouverture (délai écoulé) : c'est déjà le Superbooster.
select pg_temp.check((pg_temp.state('00000000-0000-0000-0000-0000000f5201')->>'booster_run')::int = 5, 'skill_state : Superbooster prêt (5)');
create temp table sv (k text primary key, v jsonb);
insert into sv values ('s1', pg_temp.open1('00000000-0000-0000-0000-0000000f5201'));
select pg_temp.check((v->>'won')::int = 300 and (v->>'jackpot')::boolean and (v->>'run')::int = 0, 'Superbooster : 300 PK, série repartie à 0') from sv where k = 's1';
select pg_temp.check((select ref from public.ledger where user_id = '00000000-0000-0000-0000-0000000f5201' and kind = 'booster' order by at desc limit 1) like 'Superbooster%', 'journal : « Superbooster »');
-- Le jour du Superbooster ne compte pas : nouvelle ouverture le même jour, série toujours à 0.
insert into sv values ('s2', pg_temp.open1('00000000-0000-0000-0000-0000000f5201'));
select pg_temp.check((v->>'won')::int = 100 and (v->>'run')::int = 0, 'même jour que le Superbooster : 100 PK, série à 0') from sv where k = 's2';
-- Le lendemain : jour 1 de la nouvelle série.
select pg_temp.next_day('00000000-0000-0000-0000-0000000f5201');
insert into sv values ('s3', pg_temp.open1('00000000-0000-0000-0000-0000000f5201'));
select pg_temp.check((v->>'run')::int = 1, 'lendemain : série 1/5') from sv where k = 's3';

-- 2. Plusieurs boosters le même jour comptent pour un seul jour.
insert into sv values ('s4', pg_temp.open1('00000000-0000-0000-0000-0000000f5201'));
select pg_temp.check((v->>'run')::int = 1 and (v->>'won')::int = 100, '2ᵉ booster du même jour : série toujours 1/5') from sv where k = 's4';

-- 3. Un jour manqué remet la série à zéro.
select pg_temp.next_day('00000000-0000-0000-0000-0000000f5201');
select pg_temp.open1('00000000-0000-0000-0000-0000000f5201');
select pg_temp.next_day('00000000-0000-0000-0000-0000000f5201', 2);
select pg_temp.check((pg_temp.state('00000000-0000-0000-0000-0000000f5201')->>'booster_run')::int = 0, 'un jour manqué : skill_state à 0');
insert into sv values ('s5', pg_temp.open1('00000000-0000-0000-0000-0000000f5201'));
select pg_temp.check((v->>'run')::int = 1, 'après un jour manqué : nouvelle série 1/5') from sv where k = 's5';

-- 4. Un Superbooster gagné reste acquis même après un jour manqué.
update public.booster_runs set n = 5, last_day = public._game_today() - 3 where user_id = '00000000-0000-0000-0000-0000000f5201';
select pg_temp.check((pg_temp.state('00000000-0000-0000-0000-0000000f5201')->>'booster_run')::int = 5, 'Superbooster gardé après des jours manqués');
insert into sv values ('s6', pg_temp.open1('00000000-0000-0000-0000-0000000f5201'));
select pg_temp.check((v->>'won')::int = 300, 'Superbooster gardé : 300 PK') from sv where k = 's6';

-- 5. 2XP PK : 200 et 600 PK.
insert into public.pk_boosts (user_id, until) values ('00000000-0000-0000-0000-0000000f5201', now() + interval '1 day') on conflict (user_id) do update set until = excluded.until;
select pg_temp.next_day('00000000-0000-0000-0000-0000000f5201');
insert into sv values ('x1', pg_temp.open1('00000000-0000-0000-0000-0000000f5201'));
select pg_temp.check((v->>'won')::int = 200 and (v->>'base')::int = 100, '2XP PK : 200 PK') from sv where k = 'x1';
update public.booster_runs set n = 5 where user_id = '00000000-0000-0000-0000-0000000f5201';
insert into sv values ('x2', pg_temp.open1('00000000-0000-0000-0000-0000000f5201'));
select pg_temp.check((v->>'won')::int = 600 and (v->>'base')::int = 300, '2XP PK : Superbooster à 600 PK') from sv where k = 'x2';
delete from public.pk_boosts where user_id = '00000000-0000-0000-0000-0000000f5201';

-- 6. Sécurité : le joueur ne change pas sa série ; skill_state donne le jour du dernier booster.
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000f5201', false);
set role authenticated;
create or replace function pg_temp.fails(q text, msg text) returns boolean language plpgsql as $$
begin execute q; return false; exception when others then return position(msg in sqlerrm) > 0; end; $$;
select pg_temp.check(pg_temp.fails('update public.booster_runs set n = 5', 'permission'), 'le joueur ne peut pas changer sa série');
select pg_temp.check((public.skill_state()->>'booster_day') = (public.skill_state()->>'today'), 'skill_state : jour du dernier booster');
reset role;
