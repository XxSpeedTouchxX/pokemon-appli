-- 076 : « J'en ai trouvé ici » (2027-01-02, porteur, point L2 : « bonne idée, applique »).
-- Un joueur connecté signale qu'il a trouvé du Pokémon dans une boutique du Radar ; les autres le voient pendant 24 h.
-- Après 001 et 007 (Studio › SQL Editor › Run, puis 000_verifier.sql). Rejouable.
--   - Produit choisi dans une liste (booster, ETB, display, UPC, autre) : aucun texte libre, aucune photo.
--   - Jamais de position : seulement l'identifiant public de la boutique (OpenStreetMap). L'app demande toujours la liste
--     de toute la France : le serveur ne sait pas quelles boutiques un joueur regarde.
--   - Les joueurs ne voient jamais qui a signalé. Un compte suspendu disparaît tout de suite de la liste.
--   - Limites : 5 signalements par jour et par joueur, un seul par boutique toutes les 24 h.
--   - Effacé après 48 h, et tout de suite avec le compte.
create table if not exists public.shop_found (
  user_id uuid not null references auth.users (id) on delete cascade,
  shop text not null check (shop ~ '^[nwr][0-9]{1,14}$'),
  prod text not null check (prod in ('BST', 'ETB', 'DSP', 'UPC', 'other')),
  created_at timestamptz not null default now(),
  gone boolean not null default false, -- retiré par son auteur : n'est plus montré, mais compte encore dans la limite
  primary key (user_id, shop)
);
create index if not exists shop_found_at on public.shop_found (created_at desc);
alter table public.shop_found enable row level security;
-- Aucune politique : ni lecture ni écriture directes, seulement par les fonctions ci-dessous.
revoke all on public.shop_found from public, anon, authenticated;

-- 1. Signalements des dernières 24 h : boutique, produit, heure du plus récent, nombre de joueurs, « c'est le mien ».
create or replace function public.shop_finds() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'Connecte-toi à ton compte Dropicards.' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('s', z.shop, 'p', z.prod, 'at', z.at, 'n', z.n, 'me', z.me) order by z.at desc)
    from (select f.shop, f.prod, floor(extract(epoch from max(f.created_at)))::bigint as at, count(*) as n, bool_or(f.user_id = uid) as me
          from public.shop_found f join public.profiles p on p.id = f.user_id and p.status = 'active'
          where not f.gone and f.created_at > now() - interval '24 hours'
          group by f.shop, f.prod order by at desc limit 3000) z), '[]'::jsonb);
end; $$;

-- 2. « J'en ai trouvé ici ». Rend la liste à jour.
create or replace function public.shop_find_add(shop text, prod text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
#variable_conflict use_column
declare uid uuid := auth.uid(); sh text := shop; pr text := prod; n int;
begin
  if uid is null then raise exception 'Connecte-toi à ton compte Dropicards.' using errcode = '42501'; end if;
  if not exists (select 1 from public.profiles p where p.id = uid and p.status = 'active') then raise exception 'Compte suspendu.' using errcode = '42501'; end if;
  if sh is null or sh !~ '^[nwr][0-9]{1,14}$' then raise exception 'Boutique inconnue.' using errcode = 'P0001'; end if;
  if pr is null or pr not in ('BST', 'ETB', 'DSP', 'UPC', 'other') then raise exception 'Choisis un des produits proposés.' using errcode = 'P0001'; end if;
  perform pg_advisory_xact_lock(hashtextextended('shop_found:' || uid::text, 0)); -- deux envois en même temps : un seul à la fois
  delete from public.shop_found f where f.created_at < now() - interval '48 hours';
  if exists (select 1 from public.shop_found f where f.user_id = uid and f.shop = sh and not f.gone and f.created_at > now() - interval '24 hours') then
    raise exception 'Tu as déjà signalé cette boutique aujourd''hui.' using errcode = 'P0001';
  end if;
  select count(*) into n from public.shop_found f where f.user_id = uid and f.created_at > now() - interval '24 hours' and f.shop <> sh;
  if n >= 5 then raise exception 'Tu as déjà envoyé 5 signalements aujourd''hui : merci, reviens demain.' using errcode = 'P0001'; end if;
  insert into public.shop_found as f (user_id, shop, prod) values (uid, sh, pr)
    on conflict (user_id, shop) do update set prod = excluded.prod, created_at = now(), gone = false;
  return public.shop_finds();
end; $$;

-- 3. Annuler son signalement (erreur). Rend la liste à jour.
create or replace function public.shop_find_undo(shop text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare uid uuid := auth.uid(); sh text := shop;
begin
  if uid is null then raise exception 'Connecte-toi à ton compte Dropicards.' using errcode = '42501'; end if;
  update public.shop_found f set gone = true where f.user_id = uid and f.shop = sh;
  return public.shop_finds();
end; $$;

revoke all on function public.shop_finds(), public.shop_find_add(text, text), public.shop_find_undo(text) from public, anon, authenticated;
grant execute on function public.shop_finds(), public.shop_find_add(text, text), public.shop_find_undo(text) to authenticated;

-- Fin : l'API de Supabase relit la liste des fonctions.
notify pgrst, 'reload schema';
