-- Tests de 067_lots_ligue.sql : lots des 5 premiers.
\set ON_ERROR_STOP 1
reset role;
create or replace function pg_temp.check(ok boolean, label text) returns text language plpgsql as $$
begin if not ok then raise exception 'ÉCHEC : %', label; end if; return 'OK ' || label; end; $$;
do $$ declare i int; u uuid; begin
  for i in 1..12 loop
    u := gen_random_uuid();
    insert into auth.users (id, email) values (u, 't067-' || i || '@test.fr');
    update public.profiles set pseudo = 'T067_' || i where id = u;
    if not found then insert into public.profiles (id, pseudo) values (u, 'T067_' || i); end if;
    insert into public.pl_ledger (user_id, season, pl, kind) values (u, 978, 1000 - i * 10, 'social');
  end loop; end $$;
select pg_temp.check((select count(*) from public.season_winners(978)) = 5, 'top 5 seulement (12 joueurs classés)');
select pg_temp.check((select string_agg(lot, ' | ' order by rang) from public.season_winners(978)) = '3 boosters Règne Delta | 2 boosters Règne Delta | 1 booster Règne Delta | 1 mois de DropiPass offert | 1 mois de DropiPass offert', 'grille du porteur');
select pg_temp.check(not has_function_privilege('authenticated', 'public.season_winners(int)', 'execute') and not has_function_privilege('anon', 'public.season_winners(int)', 'execute'), 'liste des gagnants fermée aux joueurs');
