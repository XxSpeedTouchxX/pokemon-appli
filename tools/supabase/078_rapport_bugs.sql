-- 078 : rapport de bug automatique, sans donnée personnelle (2027-01-02, porteur : « oui rapport de bug », point J2).
-- Après 007 (Studio › SQL Editor › Run, puis 000_verifier.sql). Rejouable.
--   - Une ligne par jour et par bug (page, version de l'app et famille d'appareil comprises) : nombre de fois et nombre
--     d'ouvertures de l'app touchées, additionnés pour tous.
--   - Jamais de compte, de pseudo, d'e-mail, de numéro d'appareil, d'adresse internet ni d'heure. L'app appelle bug_count
--     SANS le jeton du compte (rôle « anon ») : la fonction ne sait pas qui envoie. Le message est nettoyé par l'app
--     (bugs-core.js), puis revérifié ici.
--   - Effacé après 90 jours. Lecture : admins déverrouillés seulement (is_admin, 007).
--   - Chaque matin à 8 h (Paris), la liste de la veille part par e-mail à contact@dropicards.fr (route /notify/bugs,
--     fonction notify à réinstaller) ; aucun e-mail les jours sans bug.
create table if not exists public.bug_totals (
  day date not null,
  kind text not null check (kind in ('js', 'promesse', 'affichage', 'demarrage')),
  msg text not null check (char_length(msg) between 1 and 200 and msg !~ '[<>@"]|://'),
  place text not null default '' check (place ~ '^[A-Za-z0-9_./-]{0,60}(:\d{1,6}:\d{1,8})?$'),
  page text not null check (page ~ '^[a-z][a-z0-9_-]{0,31}$'),
  version text not null check (version ~ '^[A-Za-z0-9._-]{1,24}$'),
  device text not null check (char_length(device) between 1 and 60 and device !~ '[<>@"/;()]'),
  hits bigint not null default 0 check (hits >= 0),
  opens bigint not null default 0 check (opens >= 0),
  primary key (day, kind, msg, place, page, version, device)
);
create table if not exists public.bug_mails (day date primary key, claimed_at timestamptz not null default now());
alter table public.bug_totals enable row level security;
alter table public.bug_mails enable row level security;
-- Aucune politique : ni lecture ni écriture directes, seulement par les fonctions ci-dessous.
revoke all on public.bug_totals, public.bug_mails from public, anon, authenticated;

-- 1. Envoi de l'app : { "v": version, "d": appareil, "bugs": [{ k, m, w, p, n, o }] }, ajoutés aux totaux du jour.
--    Un envoi inventé ne peut ni remplir la base (300 lignes au plus par jour) ni écrire n'importe quoi.
create or replace function public.bug_count(v text, d text, bugs jsonb) returns boolean
language plpgsql volatile security definer set search_path = '' as $$
declare today date := (now() at time zone 'Europe/Paris')::date; known int; b jsonb; m text; w text; p text; k text; n int; o int;
begin
  if bugs is null or jsonb_typeof(bugs) <> 'array' or jsonb_array_length(bugs) > 20
    or v is null or v !~ '^[A-Za-z0-9._-]{1,24}$' or d is null or char_length(d) not between 1 and 60 or d ~ '[<>@"/;()]' then raise exception 'Rapport illisible'; end if;
  select count(*) into known from public.bug_totals t where t.day = today;
  for b in select e from jsonb_array_elements(bugs) e loop
    continue when jsonb_typeof(b) <> 'object';
    k := b->>'k'; p := b->>'p'; w := coalesce(b->>'w', '');
    -- Deuxième passage après celui de l'app : ni balise, ni adresse, ni e-mail, ni long nombre.
    m := left(btrim(regexp_replace(regexp_replace(regexp_replace(coalesce(b->>'m', ''), '\S*(@|://)\S*', '…', 'g'), '\d{4,}', '#', 'g'), '[<>"[:cntrl:]]', '', 'g')), 200);
    n := case when b->>'n' ~ '^\d{1,6}$' then least(50, (b->>'n')::int) end;
    o := case when b->>'o' ~ '^\d{1,6}$' then least(1, (b->>'o')::int) end;
    continue when m = '' or n is null or o is null or n < 1 or k is null or k not in ('js', 'promesse', 'affichage', 'demarrage')
      or p is null or p !~ '^[a-z][a-z0-9_-]{0,31}$' or w !~ '^[A-Za-z0-9_./-]{0,60}(:\d{1,6}:\d{1,8})?$';
    update public.bug_totals t set hits = t.hits + n, opens = t.opens + o
      where t.day = today and t.kind = k and t.msg = m and t.place = w and t.page = p and t.version = v and t.device = d;
    if not found and known < 300 then
      insert into public.bug_totals as t (day, kind, msg, place, page, version, device, hits, opens) values (today, k, m, w, p, v, d, n, o)
        on conflict (day, kind, msg, place, page, version, device) do update set hits = t.hits + excluded.hits, opens = t.opens + excluded.opens;
      known := known + 1;
    end if;
  end loop;
  delete from public.bug_totals t where t.day < today - 90;
  delete from public.bug_mails t where t.day < today - 90;
  return true;
end; $$;

-- 2. Bugs d'une période, regroupés par sorte et message, des plus fréquents aux plus rares. « fresh » : jamais vu avant
--    la période. Endroit et version : ceux de la ligne la plus récente. Interne (admins et e-mail du matin).
create or replace function public.bug_list(from_day date, to_day date) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(z.j order by z.o desc, z.h desc, z.msg), '[]'::jsonb) from (
    select t.msg, sum(t.opens) as o, sum(t.hits) as h, jsonb_build_object(
      'k', t.kind, 'm', t.msg, 'hits', sum(t.hits), 'opens', sum(t.opens), 'first', min(t.day), 'last', max(t.day),
      'w', (array_agg(t.place order by t.day desc, t.opens desc))[1], 'v', (array_agg(t.version order by t.day desc, t.opens desc))[1],
      'fresh', not exists (select 1 from public.bug_totals b where b.kind = t.kind and b.msg = t.msg and b.day < from_day),
      'pages', (select jsonb_agg(x.page order by x.s desc, x.page) from (select a.page, sum(a.opens) as s from public.bug_totals a where a.kind = t.kind and a.msg = t.msg and a.day between from_day and to_day group by a.page order by 2 desc, 1 limit 4) x),
      'devices', (select jsonb_agg(x.device order by x.s desc, x.device) from (select a.device, sum(a.opens) as s from public.bug_totals a where a.kind = t.kind and a.msg = t.msg and a.day between from_day and to_day group by a.device order by 2 desc, 1 limit 4) x)) as j
    from public.bug_totals t where t.day between from_day and to_day group by t.kind, t.msg order by 2 desc, 3 desc, 1 limit 60) z;
$$;

-- 3. Admins : « days » derniers jours, aujourd'hui compris.
create or replace function public.admin_bugs(days int default 7) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare today date := (now() at time zone 'Europe/Paris')::date;
begin
  if not public.is_admin() then raise exception 'Réservé aux admins'; end if;
  return jsonb_build_object('bugs', public.bug_list(today - greatest(1, least(coalesce(days, 7), 90)) + 1, today));
end; $$;

-- 4. E-mail du matin : bugs de la veille, donnés une seule fois, à partir de 8 h (Paris). null : rien à envoyer.
create or replace function public.bug_mail_claim() returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare t timestamp := now() at time zone 'Europe/Paris'; y date := t::date - 1; list jsonb;
begin
  if extract(hour from t) < 8 then return null; end if;
  list := public.bug_list(y, y);
  if jsonb_array_length(list) = 0 then return null; end if;
  insert into public.bug_mails (day) values (y) on conflict (day) do nothing;
  if not found then return null; end if;
  return jsonb_build_object('day', y, 'bugs', list);
end; $$;
-- Envoi raté : la liste est rendue, le passage suivant réessaie.
create or replace function public.bug_mail_release(d date) returns boolean
language sql volatile security definer set search_path = '' as $$ with x as (delete from public.bug_mails t where t.day = d returning 1) select exists (select 1 from x); $$;

revoke all on function public.bug_count(text, text, jsonb), public.bug_list(date, date), public.admin_bugs(int), public.bug_mail_claim(), public.bug_mail_release(date) from public, anon, authenticated;
grant execute on function public.bug_count(text, text, jsonb) to anon, authenticated;
grant execute on function public.admin_bugs(int) to authenticated;
grant execute on function public.bug_mail_claim(), public.bug_mail_release(date) to service_role;

-- Passage automatique le matin (6 h à 8 h 40 UTC : 8 h à Paris l'hiver comme l'été). La clé « anon » est publique (déjà
-- dans l'app) ; appeler la route plus souvent ne change rien : chaque journée n'est envoyée qu'une fois.
do $cron$
declare anon text := 'eyJ0eXAiOiJKV1QiLCJhbGciOiJIUzI1NiJ9.eyJpc3MiOiJzdXBhYmFzZSIsImlhdCI6MTc5Mzk1OTI2MCwiZXhwIjo0OTQ5NjMyODYwLCJyb2xlIjoiYW5vbiJ9.MHlBLPLkoVqE9-SnparqMbxnkG7cQpRngeSHC5HmZss';
begin
  begin create extension if not exists pg_net; exception when others then raise notice 'pg_net indisponible : %', sqlerrm; end;
  begin create extension if not exists pg_cron; exception when others then raise notice 'pg_cron indisponible : %', sqlerrm; end;
  if to_regnamespace('cron') is null or to_regnamespace('net') is null then
    raise notice 'E-mail du matin NON programmé (pg_cron ou pg_net absent) : la liste reste lisible dans le mode Admin.';
    return;
  end if;
  perform cron.schedule('bugs-matin', '0,20,40 6-8 * * *', format($job$select net.http_post(
      url := 'https://api.dropicards.fr/functions/v1/notify/bugs',
      headers := jsonb_build_object('Content-Type', 'application/json', 'apikey', %L, 'Authorization', 'Bearer ' || %L),
      body := '{}'::jsonb, timeout_milliseconds := 60000)$job$, anon, anon));
  raise notice 'E-mail du matin programmé (tâche « bugs-matin »).';
end $cron$;

notify pgrst, 'reload schema';
