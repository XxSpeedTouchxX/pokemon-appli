-- 060_pubs_apple_ads.sql — Suivi Apple Ads complet : du mot-clé jusqu'à l'abonné (2026-12-28, porteur : « que le suivi
-- soit parfait à ce niveau-là et qu'on puisse avoir un maximum de data »). Suite de 054.
-- Après 059 (Studio › SQL Editor › Run, puis 000_verifier.sql). Rejouable.
--
-- Ce qui change :
--   1. Deux informations d'Apple en plus par installation : clic ou simple vue de la pub (claimType), et endroit de l'App
--      Store où elle était affichée (supplyPlacement).
--   2. Un jeton refusé par Apple (« invalid ») n'est plus définitif : l'app en redemande un.
--   3. ad_names et ad_spend : noms des campagnes, groupes et mots-clés, et dépenses, lus dans le rapport exporté d'Apple
--      Ads (panneau Admin › « Pubs Apple Ads » › Importer).
--   4. admin_ads(jours) : le tableau du panneau Admin. ads_report(jours), dans Studio, est refait sur les mêmes calculs.
--
-- Règles de calcul :
--   - « jours » choisit les installations (premier lancement de l'app) ; leurs achats comptent jusqu'à aujourd'hui.
--   - Un joueur compte une fois, à sa première installation connue : réinstaller l'app par une pub ne le refait pas « nouveau ».
--   - Seuls les vrais paiements comptent : ni Sandbox/TestFlight, ni comptes admin, ni DropiPass offert, ni remboursement.
--   - Revenu net estimé : prix payé ÷ 1,20 (TVA) × 0,85 (commission d'Apple, Small Business Program). Euros seulement ;
--     les paiements dans une autre devise sont comptés à part (« autres_devises »).
--   - Le jeton d'essai d'Apple (campagne 1234567890, app lancée depuis Xcode) est écarté.
do $$ begin
  if to_regclass('public.ad_attributions') is null then raise exception 'Installe d''abord 054 (attribution Apple Ads)'; end if;
  if to_regclass('public.page_visits') is null then raise exception 'Installe d''abord 059 (temps par page)'; end if;
end $$;

alter table public.ad_attributions add column if not exists claim_type text;
alter table public.ad_attributions add column if not exists placement text;
alter table public.ad_attributions add column if not exists impression_date timestamptz;

-- 1 et 2. Rangement d'une réponse d'Apple. « attributed » et « organic » ne sont jamais remplacés.
create or replace function public.ad_attr_record(p_install uuid, p_user uuid, p_status text, p_data jsonb default '{}'::jsonb)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare r public.ad_attributions; d jsonb := coalesce(p_data, '{}'::jsonb);
  num constant text := '^[0-9]{1,18}$';
  iso constant text := '^\d{4}-(0[1-9]|1[0-2])-([0-2]\d|3[01])T[0-2]\d:[0-5]\d';
begin
  if p_install is null then raise exception 'install_id manquant' using errcode = 'P0001'; end if;
  if p_status not in ('pending', 'attributed', 'organic', 'invalid') then raise exception 'statut inconnu' using errcode = 'P0001'; end if;
  insert into public.ad_attributions (install_id) values (p_install) on conflict (install_id) do nothing;
  select * into r from public.ad_attributions where install_id = p_install for update;
  if r.status in ('pending', 'invalid') then
    update public.ad_attributions set
      status = case when p_status = 'pending' then r.status else p_status end,
      tries = tries + 1,
      attribution = case when p_status in ('attributed', 'organic') then p_status = 'attributed' else null end,
      org_id = case when d->>'orgId' ~ num then (d->>'orgId')::bigint end,
      campaign_id = case when d->>'campaignId' ~ num then (d->>'campaignId')::bigint end,
      ad_group_id = case when d->>'adGroupId' ~ num then (d->>'adGroupId')::bigint end,
      keyword_id = case when d->>'keywordId' ~ num then (d->>'keywordId')::bigint end,
      ad_id = case when d->>'adId' ~ num then (d->>'adId')::bigint end,
      country = case when d->>'countryOrRegion' ~ '^[A-Za-z]{2}$' then upper(d->>'countryOrRegion') end,
      click_date = case when d->>'clickDate' ~ iso then (d->>'clickDate')::timestamptz end,
      impression_date = case when d->>'impressionDate' ~ iso then (d->>'impressionDate')::timestamptz end,
      conversion_type = case when d->>'conversionType' ~ '^[A-Za-z]{1,20}$' then d->>'conversionType' end,
      claim_type = case when d->>'claimType' ~ '^[A-Za-z]{1,20}$' then d->>'claimType' end,
      placement = case when d->>'supplyPlacement' ~ '^[A-Z_]{1,40}$' then d->>'supplyPlacement' end,
      resolved_at = case when p_status <> 'pending' then now() end
    where install_id = p_install;
  end if;
  if p_user is not null then
    update public.ad_attributions set user_id = p_user, linked_at = now() where install_id = p_install and user_id is null;
  end if;
  select * into r from public.ad_attributions where install_id = p_install;
  return jsonb_build_object('status', r.status, 'linked', r.user_id is not null, 'tries', r.tries);
end $$;
revoke all on function public.ad_attr_record(uuid, uuid, text, jsonb) from public, anon, authenticated;
grant execute on function public.ad_attr_record(uuid, uuid, text, jsonb) to service_role;

-- 3. Noms et dépenses (rapport exporté d'Apple Ads). Mot-clé 0 = installations sans mot-clé (Search Match).
create table if not exists public.ad_names (
  kind text not null check (kind in ('campaign', 'group', 'keyword')),
  id bigint not null,
  name text not null check (length(name) between 1 and 200),
  match_type text,
  updated_at timestamptz not null default now(),
  primary key (kind, id)
);
create table if not exists public.ad_spend (
  d_from date not null,
  d_to date not null,
  campaign_id bigint not null,
  ad_group_id bigint not null,
  keyword_id bigint not null default 0,
  spend_cents integer not null default 0 check (spend_cents >= 0),
  impressions integer not null default 0 check (impressions >= 0),
  taps integer not null default 0 check (taps >= 0),
  installs integer not null default 0 check (installs >= 0),
  imported_at timestamptz not null default now(),
  primary key (campaign_id, ad_group_id, keyword_id, d_from),
  check (d_to >= d_from)
);
alter table public.ad_names enable row level security;
alter table public.ad_spend enable row level security;
revoke all on public.ad_names, public.ad_spend from public, anon, authenticated;

-- Import d'un rapport : p_rows = [{c, cn, g, gn, k, kn, m, from, to, spend (centimes), imp, taps, inst}].
-- Les lignes déjà gardées pour les mêmes dates sont remplacées. Une ligne gardée qui dépasse des dates importées bloque
-- l'import : la remplacer ferait disparaître des dépenses en silence.
create or replace function public.admin_ads_import(p_rows jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare n int; f date; t date; clash record;
begin
  if not public.is_admin() then raise exception 'Réservé aux admins'; end if;
  if jsonb_typeof(p_rows) is distinct from 'array' then raise exception 'Rapport illisible'; end if;
  n := jsonb_array_length(p_rows);
  if n < 1 or n > 5000 then raise exception 'Le rapport doit contenir entre 1 et 5 000 lignes'; end if;
  drop table if exists pg_temp.ads_in;
  create temp table ads_in on commit drop as
    select x.c, x.g, coalesce(x.k, 0) as k, max(x.cn) as cn, max(x.gn) as gn, max(x.kn) as kn, max(x.m) as m, x."from" as d1, x."to" as d2,
      sum(coalesce(x.spend, 0))::int as spend, sum(coalesce(x.imp, 0))::int as imp, sum(coalesce(x.taps, 0))::int as taps, sum(coalesce(x.inst, 0))::int as inst
    from jsonb_to_recordset(p_rows) as x(c bigint, cn text, g bigint, gn text, k bigint, kn text, m text, "from" date, "to" date, spend int, imp int, taps int, inst int)
    group by x.c, x.g, coalesce(x.k, 0), x."from", x."to";
  if exists (select 1 from pg_temp.ads_in where c is null or g is null or d1 is null or d2 is null or d2 < d1 or d2 > current_date + 1) then
    raise exception 'Campagne, groupe ou dates manquants dans le rapport';
  end if;
  select min(d1), max(d2) into f, t from pg_temp.ads_in;
  select s.d_from, s.d_to into clash from public.ad_spend s
    where s.campaign_id in (select c from pg_temp.ads_in) and s.d_from <= t and s.d_to >= f and (s.d_from < f or s.d_to > t) order by s.d_from limit 1;
  if found then
    raise exception 'Un rapport déjà importé va du % au %. Exporte un rapport qui couvre au moins ces dates.', to_char(clash.d_from, 'DD/MM'), to_char(clash.d_to, 'DD/MM');
  end if;
  -- Rapport par groupe : la ligne du groupe (mot-clé 0) ne sert que si ses mots-clés n'ont pas déjà été importés pour ces dates.
  delete from pg_temp.ads_in i where i.k = 0 and (
    exists (select 1 from pg_temp.ads_in j where j.c = i.c and j.g = i.g and j.k <> 0)
    or (not exists (select 1 from pg_temp.ads_in j where j.k <> 0)
        and exists (select 1 from public.ad_spend s where s.campaign_id = i.c and s.ad_group_id = i.g and s.keyword_id <> 0 and s.d_from <= t and s.d_to >= f)));
  delete from public.ad_spend s using (select distinct c, g from pg_temp.ads_in) i
    where s.campaign_id = i.c and s.ad_group_id = i.g and s.d_from <= t and s.d_to >= f;
  insert into public.ad_spend (d_from, d_to, campaign_id, ad_group_id, keyword_id, spend_cents, impressions, taps, installs)
    select d1, d2, c, g, k, spend, imp, taps, inst from pg_temp.ads_in;
  insert into public.ad_names as a (kind, id, name, match_type)
    select 'campaign', c, left(max(trim(cn)), 200), null from pg_temp.ads_in where trim(cn) <> '' group by c
    union all select 'group', g, left(max(trim(gn)), 200), null from pg_temp.ads_in where trim(gn) <> '' group by g
    union all select 'keyword', k, left(max(trim(kn)), 200), left(max(m), 20) from pg_temp.ads_in where k <> 0 and trim(kn) <> '' group by k
  on conflict (kind, id) do update set name = excluded.name, match_type = coalesce(excluded.match_type, a.match_type), updated_at = now();
  return jsonb_build_object('ok', true, 'rows', (select count(*) from pg_temp.ads_in), 'from', f, 'to', t,
    'spend', (select coalesce(sum(spend), 0) from pg_temp.ads_in));
end $$;

-- 4. Une ligne par installation, avec ce que le joueur a fait depuis (interne).
create or replace function public._ads_installs(since timestamptz)
returns table (install_id uuid, src text, c bigint, g bigint, k bigint, placement text, claim text, redownload boolean, installed timestamptz,
  player uuid, days_in int, back1 boolean, back7 boolean, secs bigint, measured boolean, saw_offer boolean,
  sub boolean, sub_on boolean, sub_stop boolean, sub_day int, pays bigint, pa_buys bigint, gross numeric, net numeric, other_cur bigint)
language sql stable security definer set search_path = '' as $$
  with a as (
    select x.*, row_number() over (partition by x.user_id order by x.created_at, x.install_id) as rk
    from public.ad_attributions x
    where x.status in ('attributed', 'organic') and x.campaign_id is distinct from 1234567890
      and not exists (select 1 from public.profiles p where p.id = x.user_id and p.role = 'admin')
  ), i as (
    select a.*, case when a.rk = 1 then a.user_id end as pl, (a.created_at at time zone 'Europe/Paris')::date as d0 from a where a.created_at >= since
  ), pay as (
    select y.user_id, 'sub' as kind, y.paid_at, y.amount_cents as cents, lower(y.currency) as cur, y.invoice like 'apple\_%' as apple
    from public.premium_payments y where y.livemode and y.amount_cents > 0
      and not exists (select 1 from public.apple_notifications n where n.type = 'REFUND' and y.invoice = 'apple_' || n.transaction_id
        and not exists (select 1 from public.apple_notifications v where v.type = 'REFUND_REVERSED' and v.transaction_id = n.transaction_id and v.received_at > n.received_at))
    union all
    select z.user_id, 'pa', z.paid_at, z.amount_cents, lower(z.currency), true from public.apple_pa z where z.env = 'Production' and z.revoked_at is null and z.amount_cents > 0
    union all
    select w.user_id, 'pa', w.paid_at, w.amount_cents - coalesce(w.refunded_cents, 0), lower(w.currency), false from public.pa_purchases w
      where w.livemode and w.pa_given > 0 and w.amount_cents > coalesce(w.refunded_cents, 0)
  )
  select i.install_id, case when i.status = 'attributed' then 'ads' else 'organic' end,
    case when i.status = 'attributed' then coalesce(i.campaign_id, 0) end, case when i.status = 'attributed' then coalesce(i.ad_group_id, 0) end,
    case when i.status = 'attributed' then coalesce(i.keyword_id, 0) end, i.placement, i.claim_type, coalesce(i.conversion_type = 'Redownload', false), i.created_at,
    i.pl, (now() at time zone 'Europe/Paris')::date - i.d0,
    coalesce(t.b1, false), coalesce(t.b7, false), coalesce(t.secs, 0), coalesce(v.m, false), coalesce(v.offer, false),
    coalesce(m.subs, 0) > 0,
    coalesce(m.subs, 0) > 0 and coalesce(public._premium_on(i.pl), false),
    coalesce(m.subs, 0) > 0 and coalesce(q.cancel_at_period_end, false),
    case when m.first_sub is not null then greatest(0, (m.first_sub at time zone 'Europe/Paris')::date - i.d0) end,
    coalesce(m.subs, 0), coalesce(m.pas, 0), coalesce(m.gross, 0) / 100.0, coalesce(m.net, 0) / 100.0, coalesce(m.oth, 0)
  from i
  left join lateral (select bool_or(x.day > i.d0) as b1, bool_or(x.day >= i.d0 + 7) as b7, sum(x.seconds) as secs
    from public.app_time x where x.user_id = i.pl and x.day >= i.d0) t on true
  left join lateral (select count(*) > 0 as m, bool_or(x.page = 'dropipass') as offer
    from public.page_visits x where x.user_id = i.pl and x.at >= i.created_at - interval '1 hour') v on true
  left join public.premium q on q.user_id = i.pl
  left join lateral (select count(*) filter (where p.kind = 'sub') as subs, count(*) filter (where p.kind = 'pa') as pas,
      min(p.paid_at) filter (where p.kind = 'sub') as first_sub,
      sum(p.cents) filter (where p.cur = 'eur') as gross,
      sum(case when p.apple then p.cents / 1.2 * 0.85 else p.cents end) filter (where p.cur = 'eur') as net,
      count(*) filter (where p.cur is distinct from 'eur') as oth
    from pay p where p.user_id = i.pl and p.paid_at >= i.created_at - interval '1 hour') m on true;
$$;

-- Dépenses depuis une date : un rapport à cheval sur cette date est compté au prorata des jours (approx = vrai).
create or replace function public._ads_spend(since timestamptz)
returns table (c bigint, g bigint, k bigint, spend numeric, imp numeric, taps numeric, inst numeric, approx boolean)
language sql stable security definer set search_path = '' as $$
  select s.campaign_id, s.ad_group_id, s.keyword_id, sum(s.spend_cents * f.r) / 100.0, sum(s.impressions * f.r), sum(s.taps * f.r), sum(s.installs * f.r), bool_or(f.r < 1)
  from public.ad_spend s, lateral (select (s.d_to - greatest(s.d_from, (since at time zone 'Europe/Paris')::date) + 1)::numeric / (s.d_to - s.d_from + 1) as r) f
  where s.d_to >= (since at time zone 'Europe/Paris')::date
  group by 1, 2, 3;
$$;

-- Tableau du panneau Admin. jours = 0 : depuis le début.
create or replace function public.admin_ads(jours integer default 0) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare since timestamptz; r jsonb;
begin
  if not public.is_admin() then raise exception 'Réservé aux admins'; end if;
  since := case when coalesce(jours, 0) <= 0 then '2026-12-01'::timestamptz
    else (((now() at time zone 'Europe/Paris')::date - least(jours, 3650) + 1)::timestamp at time zone 'Europe/Paris') end;
  with i as materialized (select * from public._ads_installs(since)), s as materialized (select * from public._ads_spend(since)),
  m as (
    select i.src, i.c, i.g, i.k, count(*) as installs, count(*) filter (where i.redownload) as again, count(*) filter (where i.claim = 'Impression') as views,
      count(i.player) as accounts,
      count(i.player) filter (where i.days_in >= 1) as n1, count(*) filter (where i.back1) as back1,
      count(i.player) filter (where i.days_in >= 7) as n7, count(*) filter (where i.back7) as back7,
      sum(i.secs) as secs, count(*) filter (where i.measured) as measured, count(*) filter (where i.saw_offer) as offer,
      count(*) filter (where i.sub) as subs, count(*) filter (where i.sub_on) as subs_on, count(*) filter (where i.sub_on and i.sub_stop) as subs_stop,
      round(avg(i.sub_day), 1) as sub_day, sum(greatest(i.pays - 1, 0)) as renews, sum(i.pa_buys) as pa, sum(i.gross) as gross, sum(i.net) as net, sum(i.other_cur) as oth
    from i group by i.src, i.c, i.g, i.k
  ), z as (
    select coalesce(m.src, 'ads') as src, coalesce(m.c, s.c) as c, coalesce(m.g, s.g) as g, coalesce(m.k, s.k) as k, m.installs, m.again, m.views, m.accounts, m.n1, m.back1, m.n7, m.back7,
      m.secs, m.measured, m.offer, m.subs, m.subs_on, m.subs_stop, m.sub_day, m.renews, m.pa, m.gross, m.net, m.oth, s.spend, s.imp, s.taps, s.inst
    from m full join s on m.src = 'ads' and m.c = s.c and m.g = s.g and m.k = s.k
  )
  select jsonb_build_object(
    'jours', coalesce(jours, 0),
    'states', (select jsonb_object_agg(q.status, q.n) from (select status, count(*) as n from public.ad_attributions where created_at >= since group by status) q),
    'linked', (select count(*) from public.ad_attributions where created_at >= since and user_id is not null),
    'last', (select max(created_at) from public.ad_attributions),
    'spend_from', (select min(d_from) from public.ad_spend), 'spend_to', (select max(d_to) from public.ad_spend),
    'approx', coalesce((select bool_or(approx) from s), false),
    'rows', coalesce((select jsonb_agg(jsonb_strip_nulls(to_jsonb(z)) || jsonb_strip_nulls(jsonb_build_object('cn', nc.name, 'gn', ng.name, 'kn', nk.name, 'm', nk.match_type))
        order by z.src, coalesce(z.subs, 0) desc, coalesce(z.installs, 0) desc, coalesce(z.spend, 0) desc)
      from z left join public.ad_names nc on nc.kind = 'campaign' and nc.id = z.c left join public.ad_names ng on ng.kind = 'group' and ng.id = z.g
        left join public.ad_names nk on nk.kind = 'keyword' and nk.id = z.k), '[]'::jsonb)) into r;
  return r;
end $$;

-- Studio : le même tableau, une ligne par mot-clé.
drop function if exists public.ads_report(integer);
create function public.ads_report(jours integer default 30)
returns table (campagne text, groupe text, mot_cle text, installations bigint, comptes bigint, revenus_un_autre_jour bigint, abonnes bigint, abonnes_actifs bigint,
  achats_pa numeric, revenu_ttc_eur numeric, revenu_net_eur numeric, depense_eur numeric, cout_par_abonne_eur numeric)
language sql stable security definer set search_path = '' as $$
  with t as (select now() - make_interval(days => greatest(1, coalesce(jours, 30))) as d),
  m as (select i.c, i.g, i.k, count(*) as n, count(i.player) as a, count(*) filter (where i.back1) as b, count(*) filter (where i.sub) as s, count(*) filter (where i.sub_on) as o,
      sum(i.pa_buys) as pa, sum(i.gross) as gr, sum(i.net) as ne from t, public._ads_installs(t.d) i where i.src = 'ads' group by 1, 2, 3),
  x as (select coalesce(m.c, s.c) as c, coalesce(m.g, s.g) as g, coalesce(m.k, s.k) as k, m.n, m.a, m.b, m.s, m.o, m.pa, m.gr, m.ne, s.spend
    from m full join (select p.* from t, public._ads_spend(t.d) p) s on m.c = s.c and m.g = s.g and m.k = s.k)
  select coalesce(nc.name, x.c::text), coalesce(ng.name, x.g::text), coalesce(nk.name, case when x.k = 0 then 'sans mot-clé (Search Match)' else x.k::text end),
    coalesce(x.n, 0), coalesce(x.a, 0), coalesce(x.b, 0), coalesce(x.s, 0), coalesce(x.o, 0), coalesce(x.pa, 0), round(coalesce(x.gr, 0), 2), round(coalesce(x.ne, 0), 2),
    round(x.spend, 2), round(x.spend / nullif(x.s, 0), 2)
  from x left join public.ad_names nc on nc.kind = 'campaign' and nc.id = x.c left join public.ad_names ng on ng.kind = 'group' and ng.id = x.g
    left join public.ad_names nk on nk.kind = 'keyword' and nk.id = x.k
  order by 7 desc, 4 desc, 12 desc nulls last;
$$;

revoke all on function public._ads_installs(timestamptz), public._ads_spend(timestamptz), public.ads_report(integer) from public, anon, authenticated;
revoke all on function public.admin_ads(integer), public.admin_ads_import(jsonb) from public, anon;
grant execute on function public.admin_ads(integer), public.admin_ads_import(jsonb) to authenticated;
comment on function public.admin_ads(integer) is '060 : pubs Apple Ads, du mot-clé à l''abonné (panneau Admin)';
notify pgrst, 'reload schema';
