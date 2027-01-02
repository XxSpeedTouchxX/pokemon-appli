-- 085 (2027-01-02, C1, porteur : « que l'utilisateur ne perde pas tout son classeur, quoi qu'il arrive »).
-- Complète 065 :
--   - la copie de chaque jour est désormais la version la plus complète du jour, et pas seulement la première : un
--     classeur vidé par erreur dans la journée se retrouve entier ;
--   - 7 derniers jours modifiés gardés, plus la copie la plus complète de toutes, quel que soit son âge ;
--   - le joueur voit la liste de ses copies et en relit une (Réglages › « Il me manque des cartes ») ;
--   - taille maximale du classeur en ligne : 6 → 15 Mo (très gros classeurs).
-- Supabase Studio › SQL Editor › New query › colle TOUT ce fichier › Run. Rejouable. Il faut 065 avant. Ne pas relancer 065 après. Sans ce script,
-- l'app marche : elle propose seulement les copies du téléphone.

create or replace function public.binder_count(p_data jsonb) returns integer
language sql immutable set search_path = '' as $$
  select coalesce(sum(case when l->>'qty' ~ '^[0-9]{1,6}$' then (l->>'qty')::integer else 1 end), 0)::integer
  from jsonb_array_elements(case when jsonb_typeof(p_data->'purchases') = 'array' then p_data->'purchases' else '[]'::jsonb end) a,
       jsonb_array_elements(case when jsonb_typeof(a->'lines') = 'array' then a->'lines' else '[]'::jsonb end) l;
$$;

create or replace function public.binder_save(p_rev bigint, p_data jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare uid uuid := auth.uid(); c public.collection_saves%rowtype; today date := (now() at time zone 'Europe/Paris')::date;
begin
  if uid is null then raise exception 'Connecte-toi à ton compte Dropicards.'; end if;
  if p_data is null or jsonb_typeof(p_data) <> 'object' or jsonb_typeof(p_data->'purchases') is distinct from 'array'
     or jsonb_typeof(p_data->'sales') is distinct from 'array' then raise exception 'Classeur illisible'; end if;
  if octet_length(p_data::text) > 15000000 then raise exception 'Classeur trop volumineux pour être gardé en ligne'; end if;
  insert into public.collection_saves (user_id, rev, data) select uid, 1, p_data where coalesce(p_rev, 0) = 0
    on conflict (user_id) do nothing;
  if found then return jsonb_build_object('ok', true, 'rev', 1); end if;
  select * into c from public.collection_saves where user_id = uid for update;
  if not found then return jsonb_build_object('ok', false, 'rev', 0); end if;
  if c.rev is distinct from p_rev then return jsonb_build_object('ok', false, 'rev', c.rev, 'data', c.data); end if;
  if c.data = p_data then return jsonb_build_object('ok', true, 'rev', c.rev); end if;
  -- La version remplacée rejoint la copie du jour si elle est plus complète que celle déjà gardée.
  insert into public.collection_history as h (user_id, day, data) values (uid, today, c.data)
    on conflict (user_id, day) do update set data = excluded.data
    where public.binder_count(excluded.data) > public.binder_count(h.data);
  if found then
    delete from public.collection_history h where h.user_id = uid
      and h.day not in (select k.day from public.collection_history k where k.user_id = uid order by k.day desc limit 7)
      and h.day <> (select k.day from public.collection_history k where k.user_id = uid order by public.binder_count(k.data) desc, k.day desc limit 1);
  end if;
  update public.collection_saves set data = p_data, rev = c.rev + 1, saved_at = now() where user_id = uid;
  return jsonb_build_object('ok', true, 'rev', c.rev + 1);
end; $$;

-- Liste des copies du joueur (jour, nombre de cartes et d'items), la plus récente d'abord.
create or replace function public.binder_history() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('day', h.day, 'n', public.binder_count(h.data)) order by h.day desc), '[]'::jsonb)
  from public.collection_history h where h.user_id = auth.uid();
$$;
-- Une copie, à réunir avec le classeur du téléphone (rien n'est écrit ici).
create or replace function public.binder_history_get(p_day date) returns jsonb
language sql stable security definer set search_path = '' as $$
  select h.data from public.collection_history h where h.user_id = auth.uid() and h.day = p_day;
$$;

revoke all on function public.binder_count(jsonb), public.binder_save(bigint, jsonb), public.binder_history(), public.binder_history_get(date) from public, anon, authenticated;
grant execute on function public.binder_save(bigint, jsonb), public.binder_history(), public.binder_history_get(date) to authenticated;
notify pgrst, 'reload schema';
