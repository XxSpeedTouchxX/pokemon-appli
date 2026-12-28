-- Tests de 062_grades_shop.sql.
\set ON_ERROR_STOP 1
reset role;
do $$ declare w jsonb := '{"ticket-bronze":0,"achat-booster":0,"ticket-argent":2,"ticket-or":3,"achat-rare":3,"achat-etb-30":4}'; k text; g int; begin
  for k in select jsonb_object_keys(w) loop
    select min_grade into g from public.game_items where id = k;
    if g is distinct from (w->>k)::int then raise exception 'ÉCHEC : % au grade %, attendu %', k, g, w->>k; end if;
    raise notice 'OK % : grade %', k, g;
  end loop;
  if (select name from public.game_grades where i = 3) <> 'Dresseur Pokémon' or (select name from public.game_grades where i = 2) <> 'Collectionneur' then raise exception 'ÉCHEC : noms des grades'; end if;
end $$;
