-- Tests de 046_lots_saison.sql (après 028 et 046) : nouvelle grille des lots, sans seuil de 50 joueurs classés.
\set ON_ERROR_STOP 1
reset role;
create or replace function pg_temp.check(ok boolean, label text) returns text language plpgsql as $$
begin if not ok then raise exception 'ÉCHEC : %', label; end if; return 'OK ' || label; end; $$;
do $$ declare i int; u uuid; begin
  for i in 1..12 loop
    u := gen_random_uuid();
    insert into auth.users (id, email) values (u, 't046-' || i || '@test.fr');
    update public.profiles set pseudo = 'T046_' || i where id = u;
    if not found then insert into public.profiles (id, pseudo) values (u, 'T046_' || i); end if;
    insert into public.pl_ledger (user_id, season, pl, kind) values (u, 977, 1000 - i * 10, 'social');
  end loop; end $$;
select pg_temp.check((select count(*) from public.season_winners(977)) = 10, 'top 10 seulement');
select pg_temp.check((select lot from public.season_winners(977) where rang = 1) = '3 boosters Règne Delta', '1re place : 3 boosters (même avec 12 joueurs)');
select pg_temp.check((select lot from public.season_winners(977) where rang = 2) = '1 booster Règne Delta + 1 mois de DropiPass', '2e place : booster + DropiPass');
select pg_temp.check((select lot from public.season_winners(977) where rang = 3) = '1 mois de DropiPass', '3e place : DropiPass');
select pg_temp.check((select count(*) from public.season_winners(977) where rang in (4, 5) and lot = '1 ticket Or offert') = 2, '4e et 5e : ticket Or');
select pg_temp.check((select count(*) from public.season_winners(977) where rang in (6, 7) and lot = '1 ticket Argent offert') = 2, '6e et 7e : ticket Argent');
select pg_temp.check((select count(*) from public.season_winners(977) where rang between 8 and 10 and lot = '1 ticket Bronze offert') = 3, '8e à 10e : ticket Bronze');
select pg_temp.check(not has_function_privilege('authenticated', 'public.season_winners(int)', 'execute'), 'liste des gagnants fermée aux joueurs');
