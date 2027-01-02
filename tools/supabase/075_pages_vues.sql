-- 075 : pages vues, en totaux anonymes, comptées pour tout le monde (2027-01-02, porteur : « que ce soit automatique »,
-- « on ne volera aucune information personnelle, c'est uniquement à but de développement »).
-- Après 007 (Studio › SQL Editor › Run, puis 000_verifier.sql). Rejouable. Indépendant de 059 (temps par page relié au
-- compte, seulement avec l'accord du joueur), qui ne change pas.
--   - Une seule ligne par jour et par page : nombre d'ouvertures et secondes passées, additionnés pour tous.
--   - Jamais de compte, de pseudo, d'appareil, de séance, d'heure ni d'ordre des pages : on ne peut pas revenir à une
--     personne. L'app appelle page_count SANS le jeton du compte (rôle « anon ») : la fonction ne sait pas qui envoie.
--   - Effacé après 25 mois (durée maximale recommandée par la CNIL pour la mesure d'audience sans accord).
--   - Lecture : admins déverrouillés seulement (is_admin, 007).
create table if not exists public.page_totals (
  day date not null,
  page text not null check (page ~ '^[a-z][a-z0-9_-]{0,31}$'),
  opens bigint not null default 0 check (opens >= 0),
  secs bigint not null default 0 check (secs >= 0),
  primary key (day, page)
);
alter table public.page_totals enable row level security;
-- Aucune politique : ni lecture ni écriture directes, seulement par les fonctions ci-dessous.
revoke all on public.page_totals from public, anon, authenticated;

-- 1. Envoi de l'app : [{ "p": page, "o": ouvertures, "s": secondes }], ajoutés aux totaux du jour (heure de Paris).
--    Valeurs plafonnées, et 80 pages différentes au plus par jour : un envoi inventé ne peut pas remplir la base.
create or replace function public.page_count(pages jsonb) returns boolean
language plpgsql volatile security definer set search_path = '' as $$
declare today date := (now() at time zone 'Europe/Paris')::date; known int;
begin
  if pages is null or jsonb_typeof(pages) <> 'array' or jsonb_array_length(pages) > 60 then raise exception 'Mesure illisible'; end if;
  select count(*) into known from public.page_totals t where t.day = today;
  insert into public.page_totals as t (day, page, opens, secs)
    select today, x.p, least(100, sum(x.o)), least(7200, sum(x.s))
    from (select e->>'p' as p,
                 case when e->>'o' ~ '^\d{1,6}$' then (e->>'o')::int end as o,
                 case when e->>'s' ~ '^\d{1,6}$' then (e->>'s')::int end as s
          from jsonb_array_elements(pages) e) x
    where x.p ~ '^[a-z][a-z0-9_-]{0,31}$' and x.o is not null and x.s is not null and x.o + x.s > 0
      and (known < 80 or exists (select 1 from public.page_totals k where k.day = today and k.page = x.p))
    group by x.p order by x.p
  on conflict (day, page) do update set opens = t.opens + excluded.opens, secs = t.secs + excluded.secs;
  delete from public.page_totals t where t.day < (today - interval '25 months')::date;
  return true;
end; $$;

-- 2. Admins : totaux de chaque page sur « days » jours, aujourd'hui compris (1 = aujourd'hui seulement).
--    « n » : jours réellement mesurés sur la période, pour la moyenne par jour.
create or replace function public.admin_page_totals(days int default 7) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare today date := (now() at time zone 'Europe/Paris')::date; d int := greatest(1, least(coalesce(days, 7), 760)); first date;
begin
  if not public.is_admin() then raise exception 'Réservé aux admins'; end if;
  select min(t.day) into first from public.page_totals t;
  return jsonb_build_object(
    'n', case when first is null then 0 else least(d, today - first + 1) end,
    'first', first,
    'pages', coalesce((select jsonb_agg(jsonb_build_object('p', z.page, 'opens', z.o, 'secs', z.s) order by z.o desc, z.s desc, z.page)
      from (select t.page, sum(t.opens) as o, sum(t.secs) as s from public.page_totals t where t.day > today - d group by t.page) z), '[]'::jsonb));
end; $$;

revoke all on function public.page_count(jsonb), public.admin_page_totals(int) from public, anon, authenticated;
grant execute on function public.page_count(jsonb) to anon, authenticated;
grant execute on function public.admin_page_totals(int) to authenticated;
notify pgrst, 'reload schema';
