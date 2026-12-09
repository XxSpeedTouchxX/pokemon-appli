-- 051_paliers_grades.sql — Nouveaux paliers des grades (2026-12-09, porteur : « pour le grade Dresseur Pokémon il faut
-- atteindre 25 000 PK, pour le grade Maître Pokémon 50 000 PK et pour Grand maître Pokémon 150 000 PK »).
-- Après 050 (un seul fichier : install_051.sql, ou ce fichier tel quel). Rejouable (Studio › SQL Editor › Run).
--   - PK gagnés au total demandés : Recrue 0, Chasseur 1 500, Collectionneur 7 500 (inchangés), Dresseur Pokémon 25 000
--     (15 000 avant), Maître Pokémon 50 000 (30 000 avant), Grand maître Pokémon 150 000 (100 000 avant).
--   - Pokémon et méga-évolutions demandés, délais des jeux et avantages : inchangés.
--   - Un joueur déjà au-dessus d'un ancien palier mais sous le nouveau redescend d'un grade jusqu'à ce qu'il l'atteigne
--     (le grade est recalculé à chaque action d'après ses PK gagnés au total). Rien n'est retiré de ses soldes.
do $$ begin
  if to_regprocedure('public.skill_state()') is null then
    raise exception 'Installe d''abord 050 (install_049_050.sql)';
  end if;
end $$;

update public.game_grades set pk_earned = v.pk
from (values (3, 25000), (4, 50000), (5, 150000)) as v(i, pk)
where public.game_grades.i = v.i;

comment on table public.game_grades is '051 : paliers Dresseur 25 000, Maître 50 000, Grand maître 150 000 PK';
