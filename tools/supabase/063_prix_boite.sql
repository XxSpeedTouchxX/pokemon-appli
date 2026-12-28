-- 063 (2026-12-28, porteur) : boîte mystère à 800 PA (300 avant). Remplace seulement le prix dans les deux fonctions de 023
-- (débit et prix annoncé à l'app) ; chances, lots et boîtes offertes inchangés. Supabase Studio › SQL Editor › Run
-- (après 023). Rejouable. Tests : tests/test_063.sql.
do $$ declare d text; begin
  d := replace(pg_get_functiondef('public._mystery_open(uuid,boolean)'::regprocedure), 'else -300 end', 'else -800 end');
  if d not like '%else -800 end%' then raise exception 'Prix de la boîte introuvable : installe d''abord 023'; end if;
  execute d;
  d := replace(pg_get_functiondef('public.mystery_state()'::regprocedure), '''price_pa'', 300', '''price_pa'', 800');
  if d not like '%''price_pa'', 800%' then raise exception 'Prix annoncé introuvable : installe d''abord 023'; end if;
  execute d;
end $$;
