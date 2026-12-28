-- 062 (2026-12-28, porteur) : grades demandés au PK shop. Ticket Argent dès Collectionneur (inchangé), ticket Or et item au
-- choix dès Dresseur Pokémon (Or : Maître Pokémon avant ; item au choix : Collectionneur avant). Bronze, booster (Recrue)
-- et ETB (Maître Pokémon) inchangés. À coller dans Supabase Studio › SQL Editor › Run (après 042). Rejouable.
-- Tests : tests/test_062.sql.
update public.game_items set min_grade = 2 where id = 'ticket-argent';
update public.game_items set min_grade = 3 where id in ('ticket-or', 'achat-rare');
select id as article, (select name from public.game_grades g where g.i = min_grade) as grade_demande from public.game_items where active or id like 'achat-%' order by min_grade, id;
