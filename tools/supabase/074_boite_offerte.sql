-- 074 : boîte mystère offerte (2026-12-31, porteur : « pour la boîte mystère offerte au bout de 7 jours de connexion
-- d'affilée, je veux que uniquement il y ait un double XP PK pendant 2 jours qui soit offert, rien d'autre »).
-- Après 066. Rejouable. Supabase Studio › SQL Editor › colle tout ce fichier › Run.
--   - La boîte offerte donne toujours 2XP PK pendant 2 jours : aucun tirage. Les jours s'ajoutent à un 2XP en cours.
--   - Les boîtes offertes déjà gagnées et pas encore ouvertes suivent la même règle.
--   - La boîte payée en PA (1 000 PA, DropiPass) ne change pas : mêmes lots, mêmes chances.
do $$
begin
  if to_regclass('public.mystery_gifts') is null or to_regprocedure('public._mystery_weights(uuid,boolean)') is null then
    raise exception 'Installe d''abord 019 et 023 (000_verifier.sql liste ce qui manque)';
  end if;
end $$;

create or replace function public.open_gift_box(req uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare uid uuid := public._game_begin(); r jsonb; gb int; cur timestamptz; nu timestamptz;
begin
  r := public._game_replay(uid, req); if r is not null then return r; end if;
  select boxes into gb from public.mystery_gifts where user_id = uid for update;
  if coalesce(gb, 0) < 1 then raise exception 'Pas de boîte offerte' using errcode = 'P0001'; end if;
  update public.mystery_gifts set boxes = boxes - 1, updated_at = now() where user_id = uid;
  r := public._game_move(uid, 'mystery', 0, 0, 'xp-2 · offerte', req);
  select until into cur from public.pk_boosts where user_id = uid for update;
  nu := greatest(coalesce(cur, now()), now()) + make_interval(days => 2);
  insert into public.pk_boosts (user_id, until) values (uid, nu) on conflict (user_id) do update set until = excluded.until, updated_at = now();
  return r || jsonb_build_object('lot', 'xp-2', 'label', '2XP PK · 2 jours', 'xp_days', 2, 'until', nu, 'won_pk', null, 'pa_until', null,
    'pokemon', null, 'scan_bonus', coalesce((select scans from public.scan_bonus where user_id = uid), 0), 'gift', true, 'free_boxes', gb - 1);
end; $$;
revoke all on function public.open_gift_box(uuid) from public, anon;
grant execute on function public.open_gift_box(uuid) to authenticated;
comment on function public.open_gift_box(uuid) is '074 : boîte offerte, toujours 2XP PK pendant 2 jours';
notify pgrst, 'reload schema';
