-- 059 : temps passé sur chaque page, par joueur (2026-12-26, porteur : « du tracking sur combien de temps chaque
-- utilisateur passe sur chaque page exactement, et optimiser ça par la suite » ; « Go version par joueur »).
-- Après 025 et 007 (Studio › SQL Editor › Run, puis 000_verifier.sql). Rejouable.
--   - Rien sans l'accord du joueur : réponse « oui » ou « non » gardée avec sa date (usage_consents). Le serveur refuse
--     toute mesure sans un « oui ». Jamais demandé ni mesuré avant 15 ans (ni quand l'âge est inconnu, sauf admins).
--   - Une ligne par visite d'une page : page, secondes, heure, séance (numéro tiré au hasard à chaque ouverture) et rang
--     dans la séance. Jamais le contenu de la page (ni carte, ni recherche, ni position, ni appareil).
--   - Effacé après 90 jours, dès que le joueur retire son accord, et avec son compte.
--   - Lecture : admins déverrouillés seulement (is_admin, 007). Les totaux ne comptent pas les comptes admin.

create table if not exists public.usage_consents (
  user_id uuid primary key references auth.users (id) on delete cascade,
  ok boolean not null,
  at timestamptz not null default now()
);
create table if not exists public.page_visits (
  user_id uuid not null references auth.users (id) on delete cascade,
  sess text not null check (sess ~ '^[a-z0-9]{8,32}$'),
  n int not null check (n between 0 and 100000),
  page text not null check (page ~ '^[a-z][a-z0-9_-]{0,31}$'),
  secs int not null check (secs between 0 and 7200),
  at timestamptz not null default now(),
  primary key (user_id, sess, n)
);
create index if not exists page_visits_at on public.page_visits (at);
alter table public.usage_consents enable row level security;
alter table public.page_visits enable row level security;
-- Aucune politique : ni lecture ni écriture directes, seulement par les fonctions ci-dessous.
revoke all on public.usage_consents, public.page_visits from public, anon, authenticated;

-- 1. Le joueur peut-il être mesuré (âge) ?
create or replace function public._usage_allowed(uid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles p where p.id = uid and p.status = 'active'
    and (p.role = 'admin' or (p.age_range is not null and p.age_range <> 'u15')));
$$;
revoke all on function public._usage_allowed(uuid) from public, anon, authenticated;

-- 2. État pour l'app : faut-il poser la question, et quelle a été la réponse ?
create or replace function public.usage_state() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'Connexion requise'; end if;
  return jsonb_build_object('allowed', public._usage_allowed(uid), 'ok', (select c.ok from public.usage_consents c where c.user_id = uid));
end; $$;

-- 3. Réponse du joueur. « Non » efface tout de suite ce qui avait été mesuré.
create or replace function public.usage_consent(yes boolean) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'Connexion requise'; end if;
  if yes is null then raise exception 'Réponse manquante'; end if;
  if yes and not public._usage_allowed(uid) then raise exception 'Mesure réservée aux 15 ans et plus'; end if;
  insert into public.usage_consents as c (user_id, ok, at) values (uid, yes, now())
    on conflict (user_id) do update set ok = excluded.ok, at = case when c.ok = excluded.ok then c.at else now() end;
  if not yes then delete from public.page_visits v where v.user_id = uid; end if;
  return public.usage_state();
end; $$;

-- 4. Envoi de l'app : visites de la séance [{ "n": rang, "p": page, "s": secondes }]. La visite en cours est renvoyée avec
--    son temps à jour : même rang, donc jamais comptée deux fois.
create or replace function public.page_track(sid text, visits jsonb) returns boolean
language plpgsql volatile security definer set search_path = '' as $$
declare uid uuid := auth.uid(); today int;
begin
  if uid is null then raise exception 'Connexion requise'; end if;
  if not public._usage_allowed(uid) or not exists (select 1 from public.usage_consents c where c.user_id = uid and c.ok) then return false; end if;
  if sid is null or sid !~ '^[a-z0-9]{8,32}$' or visits is null or jsonb_typeof(visits) <> 'array' or jsonb_array_length(visits) > 200 then
    raise exception 'Mesure illisible';
  end if;
  select count(*) into today from public.page_visits v where v.user_id = uid and v.at > now() - interval '24 hours';
  if today > 3000 then return true; end if;
  insert into public.page_visits as t (user_id, sess, n, page, secs, at)
    select distinct on (x.n) uid, sid, x.n, x.p, least(7200, x.s), now()
    from (select case when e->>'n' ~ '^\d{1,5}$' then (e->>'n')::int end as n, e->>'p' as p,
                 case when e->>'s' ~ '^\d{1,6}$' then (e->>'s')::int end as s
          from jsonb_array_elements(visits) e) x
    where x.n is not null and x.s is not null and x.p ~ '^[a-z][a-z0-9_-]{0,31}$'
    order by x.n, x.s desc
  on conflict (user_id, sess, n) do update set secs = greatest(t.secs, excluded.secs) where t.page = excluded.page;
  -- Ménage : 90 jours au plus, pour tout le monde.
  delete from public.page_visits v where v.at < now() - interval '90 days';
  return true;
end; $$;

-- 5. Admins : chiffres de chaque page sur « days » jours (sans les comptes admin).
create or replace function public.admin_pages(days int default 7) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare r jsonb; since timestamptz := now() - make_interval(days => greatest(1, least(coalesce(days, 7), 90)));
begin
  if not public.is_admin() then raise exception 'Réservé aux admins'; end if;
  with v as (
    select x.user_id, x.sess, x.n, x.page, x.secs,
      lag(x.page) over w as prev, lead(x.page) over w as nxt
    from public.page_visits x join public.profiles p on p.id = x.user_id and p.role <> 'admin'
    where x.at > since
    window w as (partition by x.user_id, x.sess order by x.n)
  ), g as (
    select page, count(*) as visits, count(distinct user_id) as users, sum(secs) as total,
      round(percentile_cont(0.5) within group (order by secs)) as med, count(*) filter (where nxt is null) as exits
    from v group by page
  ), nx as (
    select page, nxt as o, count(*) as c, row_number() over (partition by page order by count(*) desc, nxt) as k from v where nxt is not null group by page, nxt
  ), pv as (
    select page, prev as o, count(*) as c, row_number() over (partition by page order by count(*) desc, prev) as k from v where prev is not null group by page, prev
  )
  select jsonb_build_object(
    'yes', (select count(*) from public.usage_consents c join public.profiles p on p.id = c.user_id and p.role <> 'admin' where c.ok),
    'no', (select count(*) from public.usage_consents c join public.profiles p on p.id = c.user_id and p.role <> 'admin' where not c.ok),
    'users', (select count(distinct user_id) from v),
    'sessions', (select count(*) from (select distinct user_id, sess from v) z),
    'pages', coalesce((select jsonb_agg(jsonb_build_object('p', g.page, 'visits', g.visits, 'users', g.users, 'total', g.total, 'med', g.med, 'exits', g.exits,
        'next', coalesce((select jsonb_agg(jsonb_build_object('p', nx.o, 'n', nx.c) order by nx.k) from nx where nx.page = g.page and nx.k <= 3), '[]'::jsonb),
        'prev', coalesce((select jsonb_agg(jsonb_build_object('p', pv.o, 'n', pv.c) order by pv.k) from pv where pv.page = g.page and pv.k <= 3), '[]'::jsonb)
      ) order by g.total desc, g.page) from g), '[]'::jsonb)) into r;
  return r;
end; $$;

-- 6. Admins : pages d'un joueur (admins compris, pour essayer).
create or replace function public.admin_player_pages(uid uuid, days int default 30) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare since timestamptz := now() - make_interval(days => greatest(1, least(coalesce(days, 30), 90)));
begin
  if not public.is_admin() then raise exception 'Réservé aux admins'; end if;
  return jsonb_build_object(
    'ok', (select c.ok from public.usage_consents c where c.user_id = uid),
    'pages', coalesce((select jsonb_agg(jsonb_build_object('p', z.page, 'visits', z.visits, 'total', z.total) order by z.total desc, z.page)
      from (select v.page, count(*) as visits, sum(v.secs) as total from public.page_visits v where v.user_id = uid and v.at > since group by v.page) z), '[]'::jsonb));
end; $$;

revoke all on function public.usage_state(), public.usage_consent(boolean), public.page_track(text, jsonb), public.admin_pages(int), public.admin_player_pages(uuid, int) from public, anon;
grant execute on function public.usage_state(), public.usage_consent(boolean), public.page_track(text, jsonb), public.admin_pages(int), public.admin_player_pages(uuid, int) to authenticated;
notify pgrst, 'reload schema';
