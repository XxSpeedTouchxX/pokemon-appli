-- 046 — Lots de la saison, nouvelle grille (2026-12-03, porteur).
-- 1ʳᵉ place : 3 boosters Règne Delta ; 2ᵉ : 1 booster Règne Delta + 1 mois de DropiPass ; 3ᵉ : 1 mois de DropiPass ;
-- 4ᵉ et 5ᵉ : 1 ticket Or offert ; 6ᵉ et 7ᵉ : 1 ticket Argent offert ; 8ᵉ à 10ᵉ : 1 ticket Bronze offert.
-- La saison ne commence qu'à 100 dresseurs inscrits : le seuil de 50 joueurs classés (028) est retiré.
-- Seule la liste des gagnants pour Studio change (aucune donnée touchée). Rejouable.
--   select * from public.season_winners(1);
create or replace function public.season_winners(season int) returns table (rang int, pseudo text, email text, pl bigint, lot text)
language sql stable security definer set search_path = '' as $$
  with sc as (select * from public._pl_scores(greatest(season, 1)) where pl > 0),
       rk as (select sc.user_id, sc.pl, (rank() over (order by sc.pl desc, sc.last_at asc nulls last))::int as r from sc)
  select rk.r, p.pseudo, u.email::text, rk.pl,
         case when rk.r = 1 then '3 boosters Règne Delta'
              when rk.r = 2 then '1 booster Règne Delta + 1 mois de DropiPass'
              when rk.r = 3 then '1 mois de DropiPass'
              when rk.r <= 5 then '1 ticket Or offert'
              when rk.r <= 7 then '1 ticket Argent offert'
              else '1 ticket Bronze offert' end
  from rk join public.profiles p on p.id = rk.user_id join auth.users u on u.id = rk.user_id
  where rk.r <= 10 order by rk.r, p.pseudo;
$$;
revoke all on function public.season_winners(int) from public, anon, authenticated;
