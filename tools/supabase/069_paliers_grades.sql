-- 069_paliers_grades.sql — Paliers des grades relevés (2026-12-30, porteur : « Dresseur Pokémon 30 000 PK, Maître Pokémon
-- 100 000 PK, Grand maître Pokémon 200 000 PK »).
--   - PK gagnés au total demandés : Recrue 0, Chasseur 1 500, Collectionneur 7 500 (inchangés), Dresseur Pokémon 30 000
--     (25 000 avant), Maître Pokémon 100 000 (50 000 avant), Grand maître Pokémon 200 000 (150 000 avant).
--   - Pokémon et méga-évolutions demandés : inchangés. Délais des jeux : déjà ceux demandés par le porteur, réécrits ici
--     pour être sûr (Booster PK 24, 20, 12, 8, 6, 4 h ; Safari éclair 24, 24, 12, 8, 6, 4 h ; Cartes éclair dès
--     Collectionneur 24, 12, 6, 4 h). Places du classeur et scans : dans l'app (profile.js), déjà à jour.
--   - Personne ne perd son grade : un joueur qui a déjà atteint Dresseur, Maître ou Grand maître voit son compteur
--     « PK gagnés au total » relevé au nouveau palier de ce grade. Son solde de PK à dépenser ne change pas. Chaque compte
--     relevé est noté dans le journal admin (ancien compteur compris).
-- Indépendant de 065 à 068 : peut être lancé avant ou après. Demande 045, 051 et 055.
-- Supabase Studio › SQL Editor › New query › colle TOUT ce fichier › Run. Rejouable. Tests : tests/test_069.sql.
do $$
declare r record; n int := 0;
begin
  if to_regprocedure('public._game_grade_natural(uuid)') is null or coalesce(obj_description(to_regprocedure('public.memo_start(uuid)'), 'pg_proc'), '') not like '055%' then
    raise exception 'Installe d''abord 045, 051 et 055 (install_055_a_060.sql)';
  end if;
  create temp table _g069 on commit drop as
    select user_id, public._game_grade_natural(user_id) as g, pk_earned from public.wallets;
  update public.game_grades t set pk_earned = v.pk, booster_h = v.b, safari_h = v.s, coin_h = v.c
  from (values (0, 0, 24, 24, 0), (1, 1500, 20, 24, 0), (2, 7500, 12, 12, 24), (3, 30000, 8, 8, 12), (4, 100000, 6, 6, 6), (5, 200000, 4, 4, 4)) as v(i, pk, b, s, c)
  where t.i = v.i;
  for r in select x.user_id, x.g, x.pk_earned as old, gr.pk_earned as pk, gr.name from _g069 x join public.game_grades gr on gr.i = x.g
           where x.pk_earned < gr.pk_earned loop
    update public.wallets set pk_earned = r.pk, updated_at = now() where user_id = r.user_id;
    insert into public.admin_log (admin_id, action, target_user, details, reason)
    values (null, 'grade', r.user_id, jsonb_build_object('grade', r.name, 'pk_earned_avant', r.old, 'pk_earned', r.pk), 'Grade gardé : paliers relevés le 2026-12-30 (069)');
    n := n + 1;
  end loop;
  raise notice 'Paliers à jour. Grades gardés : % compte(s).', n;
end $$;
comment on table public.game_grades is '069 : paliers Dresseur 30 000, Maître 100 000, Grand maître 200 000 PK';
select name as grade, pk_earned as pk_demandes, booster_h, safari_h, coin_h as cartes_eclair_h,
  (select count(*) from public.wallets w where public._game_grade_natural(w.user_id) = g.i) as joueurs
from public.game_grades g order by i;
