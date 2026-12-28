-- 063 (2026-12-28) : classeur gardé avec le compte (« go » du porteur ; un joueur perdait ses cartes à chaque ouverture).
-- Jusqu'ici, les cartes n'étaient enregistrées que sur le téléphone. L'app (tools/web/binder.js) envoie désormais le
-- classeur du joueur connecté, et le remet sur le téléphone à la connexion.
--   - collection_saves : le classeur actuel de chaque compte (achats, ventes, cartes citées), avec un numéro de version :
--     un téléphone qui n'a pas la dernière version ne peut pas l'écraser, il la reçoit et réunit les deux.
--   - collection_history : l'état du classeur avant la première modification de chaque jour, 7 derniers jours modifiés.
-- Un joueur ne lit et n'écrit que le sien, par les fonctions seulement. Tout s'efface avec le compte (017).
-- La table collection_items (001), jamais utilisée par l'app, n'est pas touchée.
-- Supabase Studio › SQL Editor › New query › colle TOUT ce fichier › Run. Rejouable. L'app marche sans ce script
-- (classeur sur le téléphone seulement, comme avant).
--
-- Remettre à la main une copie d'un joueur (remplacer l'adresse et le jour) :
--   update public.collection_saves c set data = h.data, rev = c.rev + 1, saved_at = now()
--   from public.collection_history h join auth.users u on u.id = h.user_id
--   where c.user_id = h.user_id and u.email = 'adresse@exemple.fr' and h.day = '2026-12-28';

create table if not exists public.collection_saves (
  user_id uuid primary key references auth.users (id) on delete cascade,
  rev bigint not null default 1,
  data jsonb not null,
  saved_at timestamptz not null default now()
);
create table if not exists public.collection_history (
  user_id uuid not null references auth.users (id) on delete cascade,
  day date not null,
  data jsonb not null,
  primary key (user_id, day)
);
alter table public.collection_saves enable row level security;
alter table public.collection_history enable row level security;
revoke all on public.collection_saves, public.collection_history from public, anon, authenticated;

-- Lecture : le classeur n'est renvoyé que si le téléphone n'a pas déjà cette version.
create or replace function public.binder_get(p_rev bigint default 0) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := auth.uid(); c public.collection_saves%rowtype;
begin
  if uid is null then raise exception 'Connecte-toi à ton compte Dropicards.'; end if;
  select * into c from public.collection_saves where user_id = uid;
  if not found then return jsonb_build_object('rev', 0); end if;
  if c.rev = p_rev then return jsonb_build_object('rev', c.rev); end if;
  return jsonb_build_object('rev', c.rev, 'data', c.data);
end; $$;

-- Écriture : p_rev est la version connue du téléphone. Version différente : rien n'est écrit, la version du serveur est renvoyée.
create or replace function public.binder_save(p_rev bigint, p_data jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare uid uuid := auth.uid(); c public.collection_saves%rowtype; today date := (now() at time zone 'Europe/Paris')::date;
begin
  if uid is null then raise exception 'Connecte-toi à ton compte Dropicards.'; end if;
  if p_data is null or jsonb_typeof(p_data) <> 'object' or jsonb_typeof(p_data->'purchases') is distinct from 'array'
     or jsonb_typeof(p_data->'sales') is distinct from 'array' then raise exception 'Classeur illisible'; end if;
  if octet_length(p_data::text) > 6000000 then raise exception 'Classeur trop volumineux pour être gardé en ligne'; end if;
  insert into public.collection_saves (user_id, rev, data) select uid, 1, p_data where coalesce(p_rev, 0) = 0
    on conflict (user_id) do nothing;
  if found then return jsonb_build_object('ok', true, 'rev', 1); end if;
  select * into c from public.collection_saves where user_id = uid for update;
  if not found then return jsonb_build_object('ok', false, 'rev', 0); end if;
  if c.rev is distinct from p_rev then return jsonb_build_object('ok', false, 'rev', c.rev, 'data', c.data); end if;
  if c.data = p_data then return jsonb_build_object('ok', true, 'rev', c.rev); end if;
  insert into public.collection_history (user_id, day, data) values (uid, today, c.data) on conflict do nothing;
  if found then
    delete from public.collection_history h where h.user_id = uid and h.day not in
      (select k.day from public.collection_history k where k.user_id = uid order by k.day desc limit 7);
  end if;
  update public.collection_saves set data = p_data, rev = c.rev + 1, saved_at = now() where user_id = uid;
  return jsonb_build_object('ok', true, 'rev', c.rev + 1);
end; $$;

revoke all on function public.binder_get(bigint), public.binder_save(bigint, jsonb) from public, anon;
grant execute on function public.binder_get(bigint), public.binder_save(bigint, jsonb) to authenticated;
notify pgrst, 'reload schema';
