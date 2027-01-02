-- 090 (2027-01-02) : récapitulatif du dimanche, valeur pour le widget et rappels des sorties suivies (porteur, points I1, I2
-- et I4 de la liste du 2 janvier). Après 036 (notifications). Rejouable (Studio › SQL Editor › New query › colle TOUT › Run).
-- Puis réinstaller la fonction « push » (install-push.sh, docs/46). Tests : tests/test_090.sql.
--   - collection_recap : la valeur de la collection de chaque joueur connecté, telle que son app l'affiche, avec ses cartes
--     les plus chères. Chaque matin, la fonction « push » la recalcule avec les cotes du jour (web/data/hist, sealed.json).
--   - Dimanche, entre 18 h et 21 h : « Ta collection : +34 € cette semaine », « Elle vaut 1 234 €. Ta carte star :
--     Pikachu-ex (+8 €). » Une fois par dimanche, jamais après 30 jours sans ouvrir l'app, case « Récapitulatif du
--     dimanche » dans Mon profil › Notifications. Montants cachés si le joueur les a masqués dans l'app.
--   - La variation ne compte que les prix (les mêmes cartes, il y a 7 jours et aujourd'hui), jamais les achats.
--   - push_alerts : rappels des sorties et des boutiques suivies, préparés par l'app, envoyés le jour dit à partir de 10 h.
--   - widget_value : valeur lue par le widget du téléphone avec un jeton secret, qui ne donne accès à rien d'autre.
-- La fonction push_due n'est pas modifiée : ces notifications passent par push_due_extra, appelée juste après.

do $$ begin
  if to_regclass('public.push_subs') is null then raise exception 'Installe d''abord 036_notifications_push.sql (docs/46)'; end if;
end $$;

create table if not exists public.collection_recap (
  user_id uuid primary key references auth.users (id) on delete cascade,
  token text not null unique default encode(extensions.gen_random_bytes(24), 'hex'),
  enabled boolean not null default true,
  masked boolean not null default false,
  day date not null,                       -- jour des montants envoyés par l'app
  rest bigint not null default 0,          -- centimes : articles hors de la liste, comptés sans variation
  items jsonb not null default '[]'::jsonb, -- [[extension, article, centimes, nom], …], 400 au plus
  calc_day date,                           -- jour du dernier calcul du serveur (null : à faire)
  v bigint, v7 bigint, pts jsonb,          -- centimes : aujourd'hui, il y a 7 jours, 8 derniers jours
  star text, star_d bigint,                -- carte star et sa variation sur 7 jours
  sent_on date,
  seen_at timestamptz not null default now(),
  widget_at timestamptz
);
create table if not exists public.push_alerts (
  user_id uuid not null references auth.users (id) on delete cascade,
  key text not null check (length(key) between 1 and 160),
  day date not null,
  title text not null check (length(title) between 1 and 140),
  body text not null check (length(body) <= 240),
  sent_at timestamptz,
  primary key (user_id, key)
);
alter table public.collection_recap enable row level security;
alter table public.push_alerts enable row level security;
revoke all on public.collection_recap, public.push_alerts from public, anon, authenticated;

-- 1. App : valeur du moment. Rend le jeton du widget.
create or replace function public.recap_set(p jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare uid uuid := auth.uid(); tk text; d date; today date := (now() at time zone 'Europe/Paris')::date;
begin
  if uid is null then raise exception 'Connexion requise' using errcode = '28000'; end if;
  if p is null or jsonb_typeof(p -> 'items') is distinct from 'array' or jsonb_array_length(p -> 'items') > 400
     or octet_length(p::text) > 80000 or jsonb_typeof(p -> 'rest') is distinct from 'number' then
    raise exception 'Valeur illisible' using errcode = '22023';
  end if;
  if exists (select 1 from jsonb_array_elements(p -> 'items') e where jsonb_typeof(e) <> 'array' or jsonb_array_length(e) <> 4
      or jsonb_typeof(e -> 2) <> 'number' or (e ->> 2)::numeric not between 0 and 100000000000) then
    raise exception 'Valeur illisible' using errcode = '22023';
  end if;
  d := least(greatest(coalesce((p ->> 'day')::date, today), today - 1), today + 1);
  insert into public.collection_recap as c (user_id, enabled, masked, day, rest, items)
  values (uid, coalesce((p ->> 'on')::boolean, true), coalesce((p ->> 'masked')::boolean, false), d, greatest(0, (p ->> 'rest')::numeric)::bigint, p -> 'items')
  on conflict (user_id) do update set enabled = excluded.enabled, masked = excluded.masked, day = excluded.day, rest = excluded.rest,
    items = excluded.items, calc_day = null, seen_at = now()
  returning c.token into tk;
  return jsonb_build_object('ok', true, 'token', tk);
end; $$;

-- 2. App : rappels des sorties et boutiques suivies (la liste remplace la précédente ; un rappel déjà envoyé ne repart pas).
create or replace function public.push_alerts_set(items jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare uid uuid := auth.uid(); today date := (now() at time zone 'Europe/Paris')::date; n int;
begin
  if uid is null then raise exception 'Connexion requise' using errcode = '28000'; end if;
  if items is null or jsonb_typeof(items) <> 'array' or jsonb_array_length(items) > 60 then raise exception 'Rappels illisibles' using errcode = '22023'; end if;
  delete from public.push_alerts a where a.user_id = uid and a.sent_at is null;
  delete from public.push_alerts a where a.user_id = uid and a.day < today - 60;
  insert into public.push_alerts (user_id, key, day, title, body)
  select distinct on (e ->> 'k') uid, e ->> 'k', (e ->> 'd')::date, left(e ->> 't', 140), left(coalesce(e ->> 'b', ''), 240)
  from jsonb_array_elements(items) e where (e ->> 'd')::date between today and today + 400
  on conflict (user_id, key) do nothing;
  get diagnostics n = row_count;
  return jsonb_build_object('ok', true, 'n', n);
end; $$;

-- 3. Widget : valeur du joueur, avec son jeton (48 caractères au hasard).
create or replace function public.widget_value(p_token text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare c public.collection_recap%rowtype;
begin
  if p_token is null or p_token !~ '^[0-9a-f]{48}$' then return null; end if;
  update public.collection_recap set widget_at = now() where token = p_token returning * into c;
  if not found or c.v is null then return null; end if;
  return jsonb_build_object('v', c.v, 'd7', c.v - c.v7, 'pts', c.pts, 'jour', coalesce(c.calc_day, c.day), 'masque', c.masked);
end; $$;

-- 4. Serveur : collections à recalculer (jamais calculées, changées, ou d'un jour passé, dès 8 h).
create or replace function public.recap_todo(now_at timestamptz default now(), max_rows int default 200)
returns table (user_id uuid, day date, rest bigint, items jsonb)
language sql stable security definer set search_path = '' as $$
  select c.user_id, c.day, c.rest, c.items from public.collection_recap c
  where (c.calc_day is null or (c.calc_day < (now_at at time zone 'Europe/Paris')::date and extract(hour from now_at at time zone 'Europe/Paris') >= 8))
    and (c.seen_at > now_at - interval '31 days' or c.widget_at > now_at - interval '3 days')
  order by c.calc_day nulls first limit greatest(1, max_rows);
$$;
create or replace function public.recap_store(results jsonb) returns int
language plpgsql volatile security definer set search_path = '' as $$
declare n int;
begin
  update public.collection_recap c set v = (r ->> 'v')::bigint, v7 = (r ->> 'v7')::bigint, pts = r -> 'pts', star = left(r ->> 'star', 80),
    star_d = (r ->> 'star_d')::bigint, calc_day = (r ->> 'calc')::date
  from jsonb_array_elements(coalesce(results, '[]'::jsonb)) r
  where c.user_id = (r ->> 'uid')::uuid and c.day = (r ->> 'day')::date;
  get diagnostics n = row_count;
  return n;
end; $$;

-- 5. Serveur : notifications en plus de push_due, mêmes colonnes. Notées comme envoyées au moment où elles sont rendues.
create or replace function public._eur(c bigint) returns text language sql immutable set search_path = '' as $$
  select case when abs(c) >= 1000 then replace(to_char(round(abs(c) / 100.0), 'FM999,999,999,990'), ',', ' ')
    else replace(to_char(abs(c) / 100.0, 'FM990.00'), '.', ',') end || ' ' || '€';
$$;
create or replace function public._eur_signed(c bigint) returns text language sql immutable set search_path = '' as $$
  select case when c < 0 then '−' else '+' end || public._eur(c);
$$;
create or replace function public.push_due_extra(now_at timestamptz default now(), max_rows int default 2000)
returns table (sub_id bigint, endpoint text, p256dh text, auth text, user_id uuid, kind text, title text, body text, url text)
language plpgsql volatile security definer set search_path = '' as $$
declare loc timestamp := now_at at time zone 'Europe/Paris'; h int := extract(hour from loc)::int; today date := loc::date;
begin
  if h < 9 or h >= 22 then return; end if;  -- heures calmes, comme push_due
  if extract(isodow from loc) = 7 and h between 18 and 20 then
    return query
    with pick as (
      select c.user_id as uid from public.collection_recap c join public.profiles p on p.id = c.user_id and p.status = 'active'
      where c.enabled and c.calc_day = today and c.v > 0 and c.sent_on is distinct from today and c.seen_at > now_at - interval '30 days'
        and exists (select 1 from public.push_subs s where s.user_id = c.user_id)
      order by c.user_id limit greatest(1, max_rows) for update of c skip locked
    ), ins as (
      update public.collection_recap c set sent_on = today from pick where c.user_id = pick.uid returning c.*
    )
    select s.id, s.endpoint, s.p256dh, s.auth, i.user_id, 'recap'::text,
      case when i.masked then 'Ta collection cette semaine' when i.v = i.v7 then 'Ta collection est stable cette semaine'
        else 'Ta collection : ' || public._eur_signed(i.v - i.v7) || ' cette semaine' end,
      case when i.masked then 'Viens voir où elle en est sur Dropicards.' else 'Elle vaut ' || public._eur(i.v) || '.' end
        || case when coalesce(i.star, '') = '' then '' else ' Ta carte star : ' || i.star
          || case when i.star_d > 0 and not i.masked then ' (' || public._eur_signed(i.star_d) || ')' else '' end || '.' end,
      './'::text
    from ins i join public.push_subs s on s.user_id = i.user_id;
  end if;
  if h >= 10 then
    return query
    with pick as (
      select a.user_id as uid, a.key as k from public.push_alerts a join public.profiles p on p.id = a.user_id and p.status = 'active'
      left join public.push_prefs pp on pp.user_id = a.user_id
      where a.day = today and a.sent_at is null and coalesce(pp.alerts, true)
        and exists (select 1 from public.push_subs s where s.user_id = a.user_id)
      order by a.user_id, a.key limit greatest(1, max_rows) for update of a skip locked
    ), ins as (
      update public.push_alerts a set sent_at = now_at from pick where a.user_id = pick.uid and a.key = pick.k returning a.*
    )
    select s.id, s.endpoint, s.p256dh, s.auth, i.user_id, 'alert-' || md5(i.key), i.title, i.body, './'::text
    from ins i join public.push_subs s on s.user_id = i.user_id;
  end if;
end; $$;

revoke all on function public.recap_set(jsonb), public.push_alerts_set(jsonb), public.widget_value(text), public.recap_todo(timestamptz, int),
  public.recap_store(jsonb), public._eur(bigint), public._eur_signed(bigint), public.push_due_extra(timestamptz, int) from public, anon, authenticated;
grant execute on function public.recap_set(jsonb), public.push_alerts_set(jsonb) to authenticated;
grant execute on function public.widget_value(text) to anon, authenticated;
grant execute on function public.recap_todo(timestamptz, int), public.recap_store(jsonb), public.push_due_extra(timestamptz, int) to service_role;
notify pgrst, 'reload schema';
