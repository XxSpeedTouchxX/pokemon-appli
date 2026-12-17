-- 054_attribution_apple_ads.sql — D'où viennent les installations de l'app iPhone (2026-12-17, porteur : « savoir quels
-- utilisateurs iOS viennent d'Apple Ads, et quel mot-clé / campagne, pour calculer le coût par abonné DropiPass et par
-- achat de PA » ; pubs Apple Ads à partir du 26 décembre).
-- Après 048 (Studio › SQL Editor › Run, puis 000_verifier.sql). Rejouable.
--
-- Comment ça marche :
--   1. Au premier lancement de l'app iPhone, le téléphone demande à iOS un « jeton d'attribution » (framework AdServices,
--      AAAttribution.attributionToken). Ce jeton ne contient aucun identifiant publicitaire et ne demande pas
--      l'autorisation de suivi (ATT).
--   2. L'app l'envoie à la fonction « attribution » du serveur, avec un numéro d'installation tiré au hasard sur le
--      téléphone (install_id) et, si le joueur est connecté, son compte.
--   3. La fonction le donne à Apple (api-adservices.apple.com), qui répond si l'installation vient d'une pub Apple Ads,
--      et laquelle (campagne, groupe d'annonces, mot-clé, pays, date du clic). Le jeton lui-même n'est jamais gardé.
--   4. Le résultat est rangé ici. Il est relié au compte dès que le joueur crée son compte ou se connecte.
-- Personne ne lit ni n'écrit cette table depuis l'app : seule la fonction « attribution » (clé du serveur) y touche, par
-- ad_attr_record et ad_attr_link. Les chiffres se lisent dans Studio (requetes_apple_ads.sql).
-- Compte supprimé : la ligne reste, mais sans compte (user_id vidé) : elle ne compte plus que comme installation.
do $$ begin
  if to_regclass('public.apple_pa') is null then raise exception 'Installe d''abord 048 (paiements Apple)'; end if;
end $$;

create table if not exists public.ad_attributions (
  install_id      uuid primary key,
  user_id         uuid references auth.users (id) on delete set null,
  status          text not null default 'pending' check (status in ('pending', 'attributed', 'organic', 'invalid')),
  attribution     boolean,
  org_id          bigint,
  campaign_id     bigint,
  ad_group_id     bigint,
  keyword_id      bigint,
  ad_id           bigint,
  country         text,
  click_date      timestamptz,
  conversion_type text,
  tries           integer not null default 0,
  created_at      timestamptz not null default now(),
  resolved_at     timestamptz,
  linked_at       timestamptz
);
create index if not exists ad_attributions_user on public.ad_attributions (user_id);
create index if not exists ad_attributions_campaign on public.ad_attributions (campaign_id, keyword_id);
alter table public.ad_attributions enable row level security;
revoke all on table public.ad_attributions from public, anon, authenticated;
comment on table public.ad_attributions is '054 : origine Apple Ads des installations de l''app iPhone (AdServices)';

-- Rangement d'une réponse d'Apple (ou d'un échec). Le premier résultat définitif (attributed, organic, invalid) n'est
-- jamais remplacé : un jeton renvoyé plus tard ne peut pas changer l'origine d'une installation.
-- p_user : compte connecté au moment de l'envoi (ou null). Un compte déjà relié n'est jamais changé.
create or replace function public.ad_attr_record(p_install uuid, p_user uuid, p_status text, p_data jsonb default '{}'::jsonb)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare r public.ad_attributions; d jsonb := coalesce(p_data, '{}'::jsonb);
  num constant text := '^[0-9]{1,18}$';
begin
  if p_install is null then raise exception 'install_id manquant' using errcode = 'P0001'; end if;
  if p_status not in ('pending', 'attributed', 'organic', 'invalid') then raise exception 'statut inconnu' using errcode = 'P0001'; end if;
  insert into public.ad_attributions (install_id) values (p_install) on conflict (install_id) do nothing;
  select * into r from public.ad_attributions where install_id = p_install for update;
  if r.status = 'pending' then
    update public.ad_attributions set
      status = p_status,
      tries = tries + 1,
      attribution = case when p_status in ('attributed', 'organic') then p_status = 'attributed' else null end,
      org_id = case when d->>'orgId' ~ num then (d->>'orgId')::bigint end,
      campaign_id = case when d->>'campaignId' ~ num then (d->>'campaignId')::bigint end,
      ad_group_id = case when d->>'adGroupId' ~ num then (d->>'adGroupId')::bigint end,
      keyword_id = case when d->>'keywordId' ~ num then (d->>'keywordId')::bigint end,
      ad_id = case when d->>'adId' ~ num then (d->>'adId')::bigint end,
      country = case when d->>'countryOrRegion' ~ '^[A-Za-z]{2}$' then upper(d->>'countryOrRegion') end,
      click_date = case when d->>'clickDate' ~ '^\d{4}-\d{2}-\d{2}T' then (d->>'clickDate')::timestamptz end,
      conversion_type = case when d->>'conversionType' ~ '^[A-Za-z]{1,20}$' then d->>'conversionType' end,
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

-- Rattache une installation déjà connue au compte qui vient de se créer ou de se connecter (une seule fois).
create or replace function public.ad_attr_link(p_install uuid, p_user uuid)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare r public.ad_attributions;
begin
  if p_install is null or p_user is null then raise exception 'paramètres manquants' using errcode = 'P0001'; end if;
  update public.ad_attributions set user_id = p_user, linked_at = now() where install_id = p_install and user_id is null;
  select * into r from public.ad_attributions where install_id = p_install;
  if r.install_id is null then return jsonb_build_object('known', false); end if;
  return jsonb_build_object('known', true, 'status', r.status, 'linked', r.user_id = p_user);
end $$;
revoke all on function public.ad_attr_link(uuid, uuid) from public, anon, authenticated;
grant execute on function public.ad_attr_link(uuid, uuid) to service_role;
comment on function public.ad_attr_link(uuid, uuid) is '054 : attribution Apple Ads reliée au compte';

-- Tableau des campagnes (Studio, admins) : par campagne et mot-clé, installations, comptes, abonnés DropiPass et revenu
-- des achats (abonnements DropiPass Stripe et Apple, recharges de PA Stripe et Apple) sur les « jours » derniers jours.
-- Montants payés par les joueurs, TTC, avant la commission d'Apple (15 % avec le Small Business Program) ou de Stripe.
create or replace function public.ads_report(jours integer default 30)
returns table (campagne bigint, groupe bigint, mot_cle bigint, installations bigint, comptes bigint, abonnes_dropipass bigint,
  achats_pa bigint, revenu_dropipass_eur numeric, revenu_pa_eur numeric, revenu_total_eur numeric)
language sql stable security definer set search_path = '' as $$
  with a as (
    select coalesce(campaign_id, 0) as c, coalesce(ad_group_id, 0) as g, coalesce(keyword_id, 0) as k, install_id, user_id
    from public.ad_attributions where status = 'attributed'
  ), since as (select now() - make_interval(days => greatest(1, coalesce(jours, 30))) as t),
  dp as (
    select user_id, sum(amount_cents) as cents from public.premium_payments, since
    where paid_at >= since.t group by user_id
  ), pa as (
    select user_id, count(*) as n, sum(cents) as cents from (
      select user_id, amount_cents - coalesce(refunded_cents, 0) as cents, paid_at from public.pa_purchases
      union all
      select user_id, case when revoked_at is null then amount_cents else 0 end, paid_at from public.apple_pa
    ) x, since where paid_at >= since.t group by user_id
  )
  select a.c, a.g, a.k, count(distinct a.install_id), count(distinct a.user_id),
    count(distinct a.user_id) filter (where public._premium_on(a.user_id)),
    coalesce(sum(pa.n), 0),
    round(coalesce(sum(dp.cents), 0) / 100.0, 2), round(coalesce(sum(pa.cents), 0) / 100.0, 2),
    round((coalesce(sum(dp.cents), 0) + coalesce(sum(pa.cents), 0)) / 100.0, 2)
  from a left join dp on dp.user_id = a.user_id left join pa on pa.user_id = a.user_id
  group by a.c, a.g, a.k order by 4 desc;
$$;
revoke all on function public.ads_report(integer) from public, anon, authenticated;
comment on function public.ads_report(integer) is '054 : tableau des campagnes Apple Ads (Studio)';
