-- 064 (2026-12-28, porteur) : PK shop. Ticket Bronze et booster dès Chasseur (Recrue avant), Argent dès Collectionneur, Or et item au
-- choix dès Dresseur Pokémon, ETB dès Maître Pokémon ; et « Tous les items du PK shop débloqués » avec le DropiPass : un
-- abonné n'a plus besoin du grade (prix en PK, stock, limites et vérifications inchangés). Comprend 062.
-- Supabase Studio › SQL Editor › Run (après 040 et 042). Rejouable. Tests : tests/test_064.sql.
update public.game_items set min_grade = case id when 'ticket-bronze' then 1 when 'achat-booster' then 1 when 'ticket-argent' then 2 when 'achat-etb-30' then 4 else 3 end
 where id in ('ticket-bronze', 'achat-booster', 'ticket-argent', 'ticket-or', 'achat-rare', 'achat-etb-30');
do $$ declare d text; begin
  d := pg_get_functiondef('public.buy_item(text,uuid,text)'::regprocedure);
  if d not like '%_premium_on(uid) and public._game_grade%' then
    d := replace(d, 'if not free and public._game_grade(uid) < it.min_grade', 'if not free and not public._premium_on(uid) and public._game_grade(uid) < it.min_grade');
    if d not like '%_premium_on(uid) and public._game_grade%' then raise exception 'Vérification du grade introuvable : installe d''abord 040'; end if;
    execute d;
  end if;
end $$;
