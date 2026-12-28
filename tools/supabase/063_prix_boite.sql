-- 063 (2026-12-28, porteur) : boîte mystère à 1 000 PA (300 avant ; 800 dans une première version de ce fichier, le même
-- jour). Remplace seulement le prix dans les deux fonctions de 023 (débit et prix annoncé à l'app) ; chances, lots et boîtes
-- offertes inchangés. Supabase Studio › SQL Editor › Run (après 023). Rejouable. Tests : tests/test_063.sql.
do $$ declare d text; begin
  d := regexp_replace(pg_get_functiondef('public._mystery_open(uuid,boolean)'::regprocedure), 'else -(300|800) end', 'else -1000 end');
  if d not like '%else -1000 end%' then raise exception 'Prix de la boîte introuvable : installe d''abord 023'; end if;
  execute d;
  d := regexp_replace(pg_get_functiondef('public.mystery_state()'::regprocedure), '''price_pa'', (300|800)\M', '''price_pa'', 1000');
  if d not like '%''price_pa'', 1000%' then raise exception 'Prix annoncé introuvable : installe d''abord 023'; end if;
  execute d;
end $$;
