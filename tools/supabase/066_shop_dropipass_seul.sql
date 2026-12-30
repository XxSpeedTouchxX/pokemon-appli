-- 066 (2026-12-29, porteur) : le PK shop est réservé au DropiPass. Plus aucun grade n'ouvre un article : tickets, booster, item
-- semi-rare, item rare et boîte mystère payée en PA demandent un DropiPass actif (mode Admin toujours ouvert). Prix, stock,
-- limites et vérifications inchangés ; une boîte mystère offerte (7 jours d'affilée) s'ouvre toujours sans DropiPass.
-- Remplace 062, 063 et 064 (boîte mystère à 1 000 PA comprise) : ils ne sont plus à installer.
-- Corrigé le 2026-12-30 : l'ancienne recherche effaçait aussi les vérifications d'après (adresse, ticket du mois, stock) ;
-- 068 remet la fonction d'achat complète si l'ancienne version a été installée.
-- Supabase Studio › SQL Editor › Run (après 040, 042 et 045). Rejouable. Tests : tests/test_066.sql.
update public.game_items set min_grade = 0 where id in ('ticket-bronze', 'ticket-argent', 'ticket-or', 'achat-booster', 'achat-rare', 'achat-etb-30');
do $$ declare d text; begin
  d := pg_get_functiondef('public.buy_item(text,uuid,text)'::regprocedure);
  if d not like '%réservé au DropiPass%' then
    d := regexp_replace(d, 'if not free and (not public\._premium_on\(uid\) and )?public\._game_grade\(uid\) < it\.min_grade then([^;]|;(?!\s*end if))*;\s*end if;',
      'if not free and not public._premium_on(uid) then raise exception ''Le PK shop est réservé au DropiPass'' using errcode = ''P0001''; end if;');
    if d not like '%réservé au DropiPass%' then raise exception 'Vérification du grade introuvable : installe d''abord 040'; end if;
    if d not like '%Ticket déjà acheté%' or d not like '%shop_stock where item%' then raise exception 'Vérifications d''achat perdues : rien n''est changé, préviens Claude'; end if;
    execute d;
  end if;
  d := regexp_replace(pg_get_functiondef('public._mystery_open(uuid,boolean)'::regprocedure), 'else -(300|800) end', 'else -1000 end');
  if d not like '%else -1000 end%' then raise exception 'Prix de la boîte introuvable : installe d''abord 023'; end if;
  if d not like '%réservée au DropiPass%' then
    d := replace(d, 'select boxes into gb from', 'select boxes into gb /* 066 */ from');
    d := regexp_replace(d, '(\n\s*)if gift then(\s+)select boxes into gb /\* 066 \*/ from',
      '\1if not gift and not prem and not public._game_free(uid) then raise exception ''La boîte mystère est réservée au DropiPass'' using errcode = ''P0001''; end if;\1if gift then\2select boxes into gb from');
    if d not like '%réservée au DropiPass%' then raise exception 'Ouverture de la boîte introuvable : installe d''abord 023'; end if;
  end if;
  execute d;
  d := regexp_replace(pg_get_functiondef('public.mystery_state()'::regprocedure), '''price_pa'', (300|800)\M', '''price_pa'', 1000');
  if d not like '%''price_pa'', 1000%' then raise exception 'Prix annoncé introuvable : installe d''abord 023'; end if;
  execute d;
end $$;
