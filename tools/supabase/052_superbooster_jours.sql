-- 052_superbooster_jours.sql — Superbooster par jours d'affilée (2026-12-09, porteur : « ouvre au moins 1 booster chaque
-- jour pendant 5 j pour avoir un Superbooster (300 PK) »).
-- Après 050 et 051 (Studio › SQL Editor › Run). Rejouable.
--   - Série = jours d'affilée (heure de Paris) avec au moins une ouverture du Booster PK, de 0 à 5.
--     Plusieurs ouvertures le même jour comptent pour un seul jour.
--   - Au bout de 5 jours, l'ouverture suivante est un Superbooster : 300 PK (600 en 2XP PK) au lieu de 100 PK.
--     La série repart alors à 0 ; le jour du Superbooster ne compte pas pour la série suivante.
--   - Un jour sans booster remet la série à 0 (avant d'atteindre 5). Un Superbooster gagné reste acquis jusqu'à son
--     ouverture, même après un jour manqué.
--   - Remplace la règle de 050 (5 boosters d'affilée, série coupée après plus de 24 h sans connexion) : le déclencheur
--     sur le temps passé est retiré. Délais du Booster PK selon le grade : inchangés.
do $$ begin
  if to_regprocedure('public.skill_state()') is null then
    raise exception 'Installe d''abord 050 (install_049_050.sql)';
  end if;
end $$;

alter table public.booster_runs add column if not exists last_day date;

drop trigger if exists app_time_booster_seen on public.app_time;
drop function if exists public._booster_seen();

-- Jours de la série en cours, vus aujourd'hui : 5 (Superbooster prêt) reste acquis ; sinon 0 si le dernier jour avec un
-- booster n'est ni aujourd'hui ni hier.
create or replace function public._booster_run(uid uuid) returns int
language sql stable security definer set search_path = '' as $$
  select coalesce((select case
      when b.n >= 5 then 5
      when b.last_day is null or b.last_day < public._game_today() - 1 then 0
      else b.n end
    from public.booster_runs b where b.user_id = uid), 0);
$$;
revoke all on function public._booster_run(uuid) from public, anon, authenticated;

create or replace function public.open_booster(req uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare uid uuid := public._game_begin(); gr public.game_grades%rowtype; last timestamptz; won int; m int; r jsonb;
  had int; jack boolean; today date := public._game_today(); lday date; nn int;
begin
  r := public._game_replay(uid, req); if r is not null then return r; end if;
  select * into gr from public.game_grades where i = public._game_grade(uid);
  select max(at) into last from public.ledger where user_id = uid and kind = 'booster';
  if not public._game_free(uid) and last is not null and last + make_interval(hours => gr.booster_h) > now() then
    raise exception 'Booster pas encore prêt' using errcode = 'P0001';
  end if;
  had := public._booster_run(uid);
  select b.last_day into lday from public.booster_runs b where b.user_id = uid;
  jack := had >= 5;
  if jack then nn := 0;                            -- Superbooster : la série repart, ce jour ne compte pas
  elsif lday = today then nn := had;               -- déjà un booster aujourd'hui
  elsif lday = today - 1 then nn := had + 1;       -- jour suivant d'affilée
  else nn := 1; end if;                            -- premier jour d'une nouvelle série
  won := case when jack then 300 else 100 end;
  insert into public.booster_runs as b (user_id, n, seen_at, last_day) values (uid, nn, now(), today)
  on conflict (user_id) do update set n = nn, seen_at = now(), last_day = today;
  m := case when public._pk_boost_on(uid) then 2 else 1 end;
  return public._game_move(uid, 'booster', won * m, 0,
      case when jack then 'Superbooster' else 'Série ' || nn || '/5 jours' end || case when m = 2 then ' · 2XP PK' else '' end, req)
    || jsonb_build_object('won', won * m, 'base', won, 'boost', m = 2, 'jackpot', jack, 'run', nn, 'day', today,
      'next', now() + make_interval(hours => gr.booster_h));
end; $$;
revoke all on function public.open_booster(uuid) from public, anon;
grant execute on function public.open_booster(uuid) to authenticated;
comment on function public.open_booster(uuid) is '052 : Booster PK à 100 PK, Superbooster 300 PK après 5 jours d''affilée';

create or replace function public.skill_state() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := auth.uid(); gr public.game_grades%rowtype; free boolean;
begin
  if uid is null then raise exception 'Connexion requise' using errcode = '28000'; end if;
  free := public._game_free(uid);
  select * into gr from public.game_grades where i = public._game_grade(uid);
  return jsonb_build_object(
    'booster_run', public._booster_run(uid),
    'booster_day', (select last_day from public.booster_runs where user_id = uid),
    'memo_last', case when not free then (select max(at) from public.ledger where user_id = uid and kind = 'coin') end,
    'memo_h', gr.coin_h,
    'run', coalesce((select pa_run from public.wallets where user_id = uid), 0),
    'pa_day', (select pa_day from public.wallets where user_id = uid),
    'today', public._game_today());
end; $$;
revoke all on function public.skill_state() from public, anon;
grant execute on function public.skill_state() to authenticated;
comment on function public.skill_state() is '052 : Superbooster par jours d''affilée';
