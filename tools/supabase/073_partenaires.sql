-- 073 : Espace partenaire (2026-12-31, « go » du porteur ; maquette docs/61).
-- À coller dans Supabase Studio › SQL Editor › Run, après 037, 048 et 060. Rejouable.
--   1. Un partenaire a un code (tapé à l'inscription ou reçu par son lien dropicards.fr/p/?CODE). Le joueur est rattaché au
--      partenaire à la création du compte, ou dans ses 14 premiers jours s'il tape le code ensuite ; un seul rattachement
--      par joueur (ami ou partenaire). 50 PL de bienvenue, comme avec le code d'un ami.
--   2. Chaque paiement réel du DropiPass (Apple, Google, Stripe) d'un joueur rattaché est rangé dans partner_sales, sans
--      changer les fonctions de paiement. Jamais les essais gratuits, les achats de test ni les recharges de PA.
--   3. La part (30, 35 ou 40 %) se calcule sur ce que Dropicards reçoit : prix payé, moins la TVA et la part du magasin.
--      Palier du mois = abonnés payants à la fin du mois (aujourd'hui pour le mois en cours). Un remboursement Apple est
--      retiré tout seul du mois où il a lieu ; Google et Stripe : correction à la main (admin_partner_adjust).
--   4. Un mois noté « payé » est figé.
--   5. Clics comptés en totaux par jour : ni adresse IP, ni identifiant, ni cookie.
-- Un partenaire ne lit que ses totaux (partner_state) ; tables illisibles depuis l'app.

do $$ begin
  if to_regprocedure('public.pl_set_parrain(text)') is null or to_regclass('public.premium_payments') is null or to_regclass('public.apple_notifications') is null then
    raise exception 'Installe d''abord 037_parrainage.sql, 010_premium.sql et 048_paiements_apple.sql';
  end if;
end $$;

create table if not exists public.partners (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9-]{2,40}$'),      -- identifiant de sa fiche (web/data/partners.json)
  code text not null unique check (code ~ '^[A-Z0-9]{4,12}$'),
  name text not null check (char_length(name) between 2 and 60),
  kind text not null default 'createur' check (kind in ('boutique', 'createur')),
  user_id uuid unique references auth.users (id) on delete set null, -- compte Dropicards qui ouvre son espace
  scheme text not null default 'tiers' check (scheme in ('tiers', 'fixed', 'none')),
  pct int check (pct is null or pct between 1 and 60),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  check (scheme <> 'fixed' or pct is not null)
);
create table if not exists public.partner_signups (
  id bigint generated always as identity primary key,
  partner_id uuid not null references public.partners (id),
  user_id uuid unique references auth.users (id) on delete set null,  -- compte supprimé : la ligne reste, sans lien
  at timestamptz not null default now()
);
create index if not exists partner_signups_p on public.partner_signups (partner_id, at);
create table if not exists public.partner_sales (
  invoice text primary key,
  partner_id uuid not null references public.partners (id),
  signup_id bigint not null references public.partner_signups (id),
  store text not null check (store in ('apple', 'google', 'site')),
  plan text not null check (plan in ('month', 'quarter', 'semester', 'year')),
  cents int not null check (cents > 0),                               -- prix payé, en centimes d'euro
  paid_at timestamptz not null,
  refunded_at timestamptz
);
create index if not exists partner_sales_p on public.partner_sales (partner_id, paid_at);
create table if not exists public.partner_adjust (
  id bigint generated always as identity primary key,
  partner_id uuid not null references public.partners (id),
  month date not null, cents int not null, note text not null check (char_length(note) between 3 and 200),
  at timestamptz not null default now()
);
create table if not exists public.partner_payouts (
  partner_id uuid not null references public.partners (id),
  month date not null check (extract(day from month) = 1),
  subs int not null, pct int not null, net_cents int not null, adjust_cents int not null, cents int not null,
  paid_at timestamptz not null default now(),
  primary key (partner_id, month)
);
create table if not exists public.partner_hits (
  partner_id uuid not null references public.partners (id), day date not null,
  kind text not null check (kind in ('clic', 'vue', 'boutique', 'reseau')),
  n int not null default 0, mn timestamptz, mc int not null default 0,
  primary key (partner_id, day, kind)
);
-- Part gardée par chaque magasin. Apple : 30 %, ou 15 % avec le Small Business Program (réglable dans le mode Admin).
create table if not exists public.partner_settings (
  id boolean primary key default true check (id),
  vat numeric not null default 0.20, apple numeric not null default 0.30 check (apple in (0.15, 0.30)),
  google numeric not null default 0.15, site numeric not null default 0.022, site_fix int not null default 25
);
insert into public.partner_settings (id) values (true) on conflict do nothing;
do $$ declare t text; begin
  foreach t in array array['partners', 'partner_signups', 'partner_sales', 'partner_adjust', 'partner_payouts', 'partner_hits', 'partner_settings'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
  end loop;
end $$;

create or replace function public._partner_month(t timestamptz) returns date language sql immutable set search_path = '' as $$
  select date_trunc('month', t at time zone 'Europe/Paris')::date $$;
create or replace function public._partner_start(d date) returns timestamptz language sql immutable set search_path = '' as $$
  select d::timestamp at time zone 'Europe/Paris' $$;
-- Fin de la période payée, avec 3 jours de marge (prélèvement en retard, comme _premium_on).
create or replace function public._partner_until(plan text, paid timestamptz) returns timestamptz language sql immutable set search_path = '' as $$
  select paid + make_interval(months => case plan when 'year' then 12 when 'semester' then 6 when 'quarter' then 3 else 1 end) + interval '3 days' $$;
-- Ce que Dropicards reçoit sur un paiement, en centimes (le site ne facture pas de TVA : art. 293 B).
create or replace function public._partner_net(store text, cents int) returns numeric language sql stable security definer set search_path = '' as $$
  select case store when 'apple' then round(cents / (1 + s.vat) * (1 - s.apple)) when 'google' then round(cents / (1 + s.vat) * (1 - s.google))
    else greatest(0, round(cents * (1 - s.site) - s.site_fix)) end from public.partner_settings s $$;

-- 1. Rattachement d'un joueur. Jamais le partenaire lui-même ni un admin.
create or replace function public._partner_link(uid uuid, c text) returns text
language plpgsql volatile security definer set search_path = '' as $$
declare p public.partners%rowtype; n int;
begin
  select * into p from public.partners x where x.code = c and x.active;
  if not found or p.user_id = uid then return null; end if;
  if exists (select 1 from public.pl_referrals r where r.filleul = uid) then return null; end if;
  if exists (select 1 from public.profiles x where x.id = uid and x.role = 'admin') then return null; end if;
  insert into public.partner_signups (partner_id, user_id) values (p.id, uid) on conflict (user_id) do nothing;
  get diagnostics n = row_count;
  if n = 0 then return null; end if;
  perform public._pl_give(uid, 'welcome_ref', p.id::text, 50, public._pl_season(), 'Bienvenue, invité par ' || p.name);
  return p.name;
end; $$;

create or replace function public.partner_signup() returns trigger
language plpgsql security definer set search_path = '' as $$
declare c text := upper(btrim(coalesce(new.raw_user_meta_data->>'parrain', '')));
begin
  if c !~ '^[A-Z0-9]{4,12}$' then return new; end if;
  begin perform public._partner_link(new.id, c); exception when others then return new; end; -- l'inscription passe toujours
  return new;
end; $$;
-- Après on_auth_user_created (profil) et pl_parrain_signup : ordre alphabétique.
drop trigger if exists pm_partner_signup on auth.users;
create trigger pm_partner_signup after insert on auth.users for each row execute function public.partner_signup();

-- Invitation du premier écran : pseudo d'un ami, ou nom d'un partenaire.
create or replace function public.pl_invite(code text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select x.j from (
    select 1 as o, jsonb_build_object('pseudo', a.name, 'partner', true, 'slug', a.slug) as j from public.partners a
      where a.active and a.code = upper(btrim(coalesce(pl_invite.code, '')))
    union all
    select 2, jsonb_build_object('pseudo', p.pseudo) from public.pl_codes c join public.profiles p on p.id = c.user_id
      where c.code = upper(btrim(coalesce(pl_invite.code, ''))) and p.status = 'active' and p.pseudo is not null
  ) x order by x.o limit 1
$$;
revoke all on function public.pl_invite(text) from public;
grant execute on function public.pl_invite(text) to anon, authenticated;

-- Code tapé après l'inscription : un code de partenaire d'abord, sinon la fonction de 037 (gardée sous un autre nom).
do $$ begin
  if to_regprocedure('public._pl_set_parrain_ami(text)') is null then
    alter function public.pl_set_parrain(text) rename to _pl_set_parrain_ami;
  end if;
end $$;
revoke all on function public._pl_set_parrain_ami(text) from public, anon, authenticated;
create or replace function public.pl_set_parrain(code text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare uid uuid := auth.uid(); c text := upper(btrim(coalesce(code, ''))); p public.partners%rowtype; cur public.partners%rowtype; born timestamptz; nm text;
begin
  if uid is null then return public._pl_set_parrain_ami(c); end if;
  select a.* into cur from public.partner_signups s join public.partners a on a.id = s.partner_id where s.user_id = uid;
  select * into p from public.partners a where a.code = c and a.active;
  if cur.id is not null then
    if cur.id = p.id then return jsonb_build_object('ok', true, 'already', true, 'parrain', cur.name, 'pl', 0); end if;
    raise exception 'Tu as déjà été invité par %', cur.name using errcode = 'P0001';
  end if;
  if p.id is null then return public._pl_set_parrain_ami(c); end if;
  perform public._pl_begin(); -- compte actif, 30 demandes par minute au plus
  if exists (select 1 from public.pl_referrals r where r.filleul = uid) then raise exception 'Tu as déjà un parrain' using errcode = 'P0001'; end if;
  if p.user_id = uid then raise exception 'Tu ne peux pas utiliser ton propre code' using errcode = 'P0001'; end if;
  select u.created_at into born from auth.users u where u.id = uid;
  if born <= now() - interval '14 days' then raise exception 'Le code se tape dans les 14 jours qui suivent la création du compte' using errcode = 'P0001'; end if;
  nm := public._partner_link(uid, c);
  if nm is null then raise exception 'Ce code ne peut pas être utilisé avec ton compte' using errcode = 'P0001'; end if;
  return jsonb_build_object('ok', true, 'parrain', nm, 'pl', 50);
end; $$;
revoke all on function public.pl_set_parrain(text) from public, anon;
grant execute on function public.pl_set_parrain(text) to authenticated;

-- 2. Paiements réels. Une erreur ici ne bloque jamais un paiement.
create or replace function public.partner_sale() returns trigger
language plpgsql security definer set search_path = '' as $$
declare s public.partner_signups%rowtype; k text := coalesce(new.plan, 'month'); c int := new.amount_cents;
begin
  begin
    if new.user_id is null or not new.livemode or new.amount_cents <= 0 then return new; end if;
    select * into s from public.partner_signups x where x.user_id = new.user_id;
    if s.id is null then return new; end if;
    -- Autre devise (Suisse…) : prix français de la même formule.
    if lower(new.currency) <> 'eur' then select a.cents into c from public.apple_products a where a.kind = 'sub' and a.plan = k limit 1; end if;
    insert into public.partner_sales (invoice, partner_id, signup_id, store, plan, cents, paid_at)
    values (new.invoice, s.partner_id, s.id, case when new.invoice like 'apple\_%' then 'apple' when new.invoice like 'google\_%' then 'google' else 'site' end, k, c, new.paid_at)
    on conflict (invoice) do nothing;
  exception when others then raise warning 'partner_sale : %', sqlerrm;
  end;
  return new;
end; $$;
drop trigger if exists partner_sale_ins on public.premium_payments;
create trigger partner_sale_ins after insert on public.premium_payments for each row execute function public.partner_sale();

create or replace function public.partner_refund() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  begin
    if new.type = 'REFUND' then update public.partner_sales set refunded_at = new.received_at where invoice = 'apple_' || new.transaction_id and refunded_at is null;
    elsif new.type = 'REFUND_REVERSED' then update public.partner_sales set refunded_at = null where invoice = 'apple_' || new.transaction_id; end if;
  exception when others then raise warning 'partner_refund : %', sqlerrm;
  end;
  return new;
end; $$;
drop trigger if exists partner_refund_ins on public.apple_notifications;
create trigger partner_refund_ins after insert on public.apple_notifications for each row execute function public.partner_refund();

-- 3. Clics et vues : totaux du jour seulement ; 600 par minute au plus et par compteur.
create or replace function public.partner_hit(p_ref text, p_kind text) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare pid uuid;
begin
  if p_kind is null or p_kind not in ('clic', 'vue', 'boutique', 'reseau') then return; end if;
  select a.id into pid from public.partners a where a.active and (a.code = upper(btrim(coalesce(p_ref, ''))) or a.slug = lower(btrim(coalesce(p_ref, '')))) limit 1;
  if pid is null then return; end if;
  insert into public.partner_hits as h (partner_id, day, kind, n, mn, mc) values (pid, (now() at time zone 'Europe/Paris')::date, p_kind, 1, date_trunc('minute', now()), 1)
  on conflict (partner_id, day, kind) do update set
    n = h.n + case when h.mn = excluded.mn and h.mc >= 600 then 0 else 1 end,
    mc = case when h.mn = excluded.mn then h.mc + 1 else 1 end, mn = excluded.mn;
end; $$;

-- 4. Calculs (internes). Abonnés payants à un instant donné :
create or replace function public._partner_subs(pid uuid, t timestamptz) returns int
language sql stable security definer set search_path = '' as $$
  select count(distinct s.signup_id)::int from public.partner_sales s
  where s.partner_id = pid and s.paid_at <= t and public._partner_until(s.plan, s.paid_at) > t and (s.refunded_at is null or s.refunded_at > t) $$;
create or replace function public._partner_pct(p public.partners, subs int) returns int language sql immutable set search_path = '' as $$
  select case p.scheme when 'none' then 0 when 'fixed' then p.pct else case when subs <= 50 then 30 when subs <= 100 then 35 else 40 end end $$;

-- Un mois : payé (figé), ou calculé.
create or replace function public._partner_bill(pid uuid, m date) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare p public.partners%rowtype; o public.partner_payouts%rowtype; a timestamptz := public._partner_start(m); b timestamptz := public._partner_start((m + interval '1 month')::date);
  subs int; pc int; net numeric; adj int; det jsonb;
begin
  select * into p from public.partners where id = pid;
  select coalesce(jsonb_agg(jsonb_build_object('store', x.store, 'n', x.n, 'gross', x.g, 'net', x.v) order by x.store), '[]') into det from (
    select q.store, sum(q.sg) as n, sum(q.sg * q.cents) as g, sum(q.sg * public._partner_net(q.store, q.cents)) as v from (
      select s.store, s.cents, 1 as sg from public.partner_sales s where s.partner_id = pid and s.paid_at >= a and s.paid_at < b
      union all
      select s.store, s.cents, -1 from public.partner_sales s where s.partner_id = pid and s.refunded_at >= a and s.refunded_at < b) q
    group by q.store) x;
  select * into o from public.partner_payouts where partner_id = pid and month = m;
  if found then
    return jsonb_build_object('month', m, 'subs', o.subs, 'pct', o.pct, 'net', o.net_cents, 'adjust', o.adjust_cents, 'cents', o.cents, 'paid_at', o.paid_at, 'stores', det);
  end if;
  subs := public._partner_subs(pid, least(b, now()));
  pc := public._partner_pct(p, subs);
  select coalesce(sum((x->>'net')::numeric), 0) into net from jsonb_array_elements(det) x;
  select coalesce(sum(j.cents), 0) into adj from public.partner_adjust j where j.partner_id = pid and j.month = m;
  return jsonb_build_object('month', m, 'subs', subs, 'pct', pc, 'net', net, 'adjust', adj, 'cents', greatest(0, round(net * pc / 100.0) + adj), 'paid_at', null, 'stores', det);
end; $$;

create or replace function public._partner_view(pid uuid, jours int) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare p public.partners%rowtype; today date := (now() at time zone 'Europe/Paris')::date; d0 date; t0 timestamptz; m0 date; subs int; r jsonb;
begin
  select * into p from public.partners where id = pid;
  d0 := case when coalesce(jours, 0) <= 0 then date '2020-01-01' else today - least(jours, 3650) + 1 end;
  t0 := public._partner_start(d0);
  subs := public._partner_subs(pid, now());
  select public._partner_month(least(p.created_at, coalesce(min(s.paid_at), p.created_at))) into m0 from public.partner_sales s where s.partner_id = pid;
  with u as (select s.signup_id, min(s.paid_at) as a, max(least(public._partner_until(s.plan, s.paid_at), coalesce(s.refunded_at, 'infinity'))) as z
    from public.partner_sales s where s.partner_id = pid group by s.signup_id)
  select jsonb_build_object('name', p.name, 'slug', p.slug, 'code', p.code, 'kind', p.kind, 'active', p.active, 'scheme', p.scheme, 'pct', public._partner_pct(p, subs), 'subs', subs,
    'signups', (select count(*) from public.partner_signups s where s.partner_id = pid and s.at >= t0),
    'clicks', (select coalesce(sum(h.n), 0) from public.partner_hits h where h.partner_id = pid and h.kind = 'clic' and h.day >= d0),
    'news', (select count(*) from u where u.a >= t0), 'stops', (select count(*) from u where u.z <= now() and u.z >= t0),
    'trials', (select count(*) from public.partner_signups s join public.premium q on q.user_id = s.user_id where s.partner_id = pid and q.livemode and q.status = 'trialing' and q.period_end > now()),
    'days', (select jsonb_agg(jsonb_build_object('d', g.d::date, 'n', coalesce(c.n, 0)) order by g.d) from generate_series((today - 29)::timestamp, today::timestamp, interval '1 day') g(d)
      left join (select (s.at at time zone 'Europe/Paris')::date as d, count(*) as n from public.partner_signups s where s.partner_id = pid group by 1) c on c.d = g.d::date),
    'card', (select jsonb_build_object('vue', coalesce(sum(h.n) filter (where h.kind = 'vue'), 0), 'boutique', coalesce(sum(h.n) filter (where h.kind = 'boutique'), 0), 'reseau', coalesce(sum(h.n) filter (where h.kind = 'reseau'), 0))
      from public.partner_hits h where h.partner_id = pid and h.day > today - 30),
    'months', (select jsonb_agg(public._partner_bill(pid, x.m::date) order by x.m desc) from generate_series(greatest(m0, (public._partner_month(now()) - interval '23 months')::date)::timestamp, public._partner_month(now())::timestamp, interval '1 month') x(m))
  ) into r;
  return r;
end; $$;

-- 5. Espace du partenaire connecté. p_slug : un autre partenaire, pour un admin déverrouillé seulement.
create or replace function public.partner_state(jours int default 30, p_slug text default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare pid uuid;
begin
  if auth.uid() is null then raise exception 'Connecte-toi' using errcode = '28000'; end if;
  if p_slug is not null then
    if not public.is_admin() then raise exception 'Réservé aux admins' using errcode = '42501'; end if;
    select id into pid from public.partners where slug = p_slug;
  else
    select a.id into pid from public.partners a join public.profiles f on f.id = a.user_id where a.user_id = auth.uid() and f.status = 'active';
  end if;
  if pid is null then return jsonb_build_object('partner', false); end if;
  return jsonb_build_object('partner', true) || public._partner_view(pid, jours);
end; $$;

-- 6. Mode Admin.
create or replace function public.admin_partners() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'Réservé aux admins' using errcode = '42501'; end if;
  return jsonb_build_object('apple', (select round(apple * 100)::int from public.partner_settings),
    'list', coalesce((select jsonb_agg(public._partner_view(a.id, 30) || jsonb_build_object('id', a.id, 'fixed', a.pct, 'email', u.email) order by a.created_at)
      from public.partners a left join auth.users u on u.id = a.user_id), '[]'));
end; $$;

create or replace function public.admin_partner_save(p jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare pid uuid := nullif(p->>'id', '')::uuid; nm text := btrim(coalesce(p->>'name', '')); c text := upper(btrim(coalesce(p->>'code', ''))); em text := lower(btrim(coalesce(p->>'email', '')));
  sl text := lower(btrim(coalesce(p->>'slug', ''))); sc text := coalesce(p->>'scheme', 'tiers'); pc int := nullif(p->>'pct', '')::int; uid uuid; conf timestamptz;
begin
  if not public.is_admin() then raise exception 'Réservé aux admins' using errcode = '42501'; end if;
  if char_length(nm) not between 2 and 60 then raise exception 'Nom : 2 à 60 caractères' using errcode = 'P0001'; end if;
  if c !~ '^[A-Z0-9]{4,12}$' then raise exception 'Code : 4 à 12 lettres ou chiffres, sans espace ni accent' using errcode = 'P0001'; end if;
  if sl = '' then sl := lower(c); end if;
  if sl !~ '^[a-z0-9-]{2,40}$' then raise exception 'Identifiant de la fiche : lettres, chiffres et tirets' using errcode = 'P0001'; end if;
  if sc not in ('tiers', 'fixed', 'none') or (sc = 'fixed' and (pc is null or pc not between 1 and 60)) then raise exception 'Part fixe : de 1 à 60 %%' using errcode = 'P0001'; end if;
  if exists (select 1 from public.pl_codes x where x.code = c) then raise exception 'Ce code est déjà celui d''un joueur' using errcode = 'P0001'; end if;
  if exists (select 1 from public.partners x where (x.code = c or x.slug = sl) and x.id is distinct from pid) then raise exception 'Code ou fiche déjà pris par un autre partenaire' using errcode = 'P0001'; end if;
  if em <> '' then
    select u.id, u.email_confirmed_at into uid, conf from auth.users u where lower(u.email) = em;
    if uid is null then raise exception 'Aucun compte Dropicards avec cette adresse : le partenaire doit d''abord créer son compte' using errcode = 'P0001'; end if;
    -- Sans cette vérification, quelqu'un pourrait créer un compte avec l'adresse du partenaire et voir ses chiffres.
    if conf is null then raise exception 'Ce compte n''a pas encore validé son adresse e-mail' using errcode = 'P0001'; end if;
    if exists (select 1 from public.partners x where x.user_id = uid and x.id is distinct from pid) then raise exception 'Ce compte ouvre déjà l''espace d''un autre partenaire' using errcode = 'P0001'; end if;
  end if;
  if pid is null then
    insert into public.partners (slug, code, name, kind, user_id, scheme, pct) values (sl, c, nm, case when p->>'kind' = 'boutique' then 'boutique' else 'createur' end, uid, sc, case when sc = 'fixed' then pc end) returning id into pid;
  else
    update public.partners set slug = sl, code = c, name = nm, user_id = uid, scheme = sc, pct = case when sc = 'fixed' then pc end,
      active = coalesce((p->>'active')::boolean, active), kind = coalesce(nullif(p->>'kind', ''), kind) where id = pid;
    if not found then raise exception 'Partenaire inconnu' using errcode = 'P0001'; end if;
  end if;
  insert into public.admin_log (admin_id, action, target_user, details, reason) values (auth.uid(), 'partner_save', uid, jsonb_build_object('partner', sl, 'code', c, 'scheme', sc, 'pct', pc), 'Partenaire enregistré');
  return jsonb_build_object('ok', true, 'id', pid);
end; $$;

create or replace function public.admin_partner_pay(p_id uuid, p_month date) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare b jsonb;
begin
  if not public.is_admin() then raise exception 'Réservé aux admins' using errcode = '42501'; end if;
  if p_month is null or p_month <> date_trunc('month', p_month)::date or p_month >= public._partner_month(now()) then raise exception 'Un mois se paie une fois terminé' using errcode = 'P0001'; end if;
  perform 1 from public.partners where id = p_id for update;
  if not found then raise exception 'Partenaire inconnu' using errcode = 'P0001'; end if;
  if exists (select 1 from public.partner_payouts where partner_id = p_id and month = p_month) then raise exception 'Mois déjà noté payé' using errcode = 'P0001'; end if;
  b := public._partner_bill(p_id, p_month);
  if (b->>'cents')::int <= 0 then raise exception 'Rien à verser pour ce mois' using errcode = 'P0001'; end if;
  insert into public.partner_payouts (partner_id, month, subs, pct, net_cents, adjust_cents, cents)
  values (p_id, p_month, (b->>'subs')::int, (b->>'pct')::int, (b->>'net')::numeric::int, (b->>'adjust')::int, (b->>'cents')::int);
  insert into public.admin_log (admin_id, action, details, reason) values (auth.uid(), 'partner_pay', jsonb_build_object('partner', p_id, 'month', p_month, 'cents', b->'cents'), 'Versement noté payé');
  return jsonb_build_object('ok', true, 'cents', (b->>'cents')::int);
end; $$;

-- Correction à la main (remboursement Google ou Stripe, geste) : en euros centimes, négative pour retirer.
create or replace function public.admin_partner_adjust(p_id uuid, p_month date, p_cents int, p_note text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'Réservé aux admins' using errcode = '42501'; end if;
  if p_month is null or p_month <> date_trunc('month', p_month)::date or p_month > public._partner_month(now()) then raise exception 'Mois invalide' using errcode = 'P0001'; end if;
  if exists (select 1 from public.partner_payouts where partner_id = p_id and month = p_month) then raise exception 'Mois déjà payé : corrige le mois suivant' using errcode = 'P0001'; end if;
  if coalesce(p_cents, 0) = 0 or abs(p_cents) > 1000000 then raise exception 'Montant invalide' using errcode = 'P0001'; end if;
  if char_length(btrim(coalesce(p_note, ''))) < 3 then raise exception 'Écris le motif de la correction' using errcode = 'P0001'; end if;
  insert into public.partner_adjust (partner_id, month, cents, note) values (p_id, p_month, p_cents, left(btrim(p_note), 200));
  insert into public.admin_log (admin_id, action, details, reason) values (auth.uid(), 'partner_adjust', jsonb_build_object('partner', p_id, 'month', p_month, 'cents', p_cents), left(btrim(p_note), 200));
  return jsonb_build_object('ok', true);
end; $$;

create or replace function public.admin_partner_apple(p_pct int) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'Réservé aux admins' using errcode = '42501'; end if;
  if p_pct is null or p_pct not in (15, 30) then raise exception 'Part d''Apple : 15 ou 30 %%' using errcode = 'P0001'; end if;
  update public.partner_settings set apple = p_pct / 100.0;
  insert into public.admin_log (admin_id, action, details, reason) values (auth.uid(), 'partner_apple', jsonb_build_object('pct', p_pct), 'Part d''Apple modifiée');
  return jsonb_build_object('ok', true);
end; $$;

revoke all on function public._partner_month(timestamptz), public._partner_start(date), public._partner_until(text, timestamptz), public._partner_net(text, int), public._partner_link(uuid, text),
  public.partner_signup(), public.partner_sale(), public.partner_refund(), public._partner_subs(uuid, timestamptz), public._partner_pct(public.partners, int),
  public._partner_bill(uuid, date), public._partner_view(uuid, int) from public, anon, authenticated;
revoke all on function public.partner_state(int, text), public.admin_partners(), public.admin_partner_save(jsonb), public.admin_partner_pay(uuid, date),
  public.admin_partner_adjust(uuid, date, int, text), public.admin_partner_apple(int), public.partner_hit(text, text) from public, anon;
grant execute on function public.partner_state(int, text), public.admin_partners(), public.admin_partner_save(jsonb), public.admin_partner_pay(uuid, date),
  public.admin_partner_adjust(uuid, date, int, text), public.admin_partner_apple(int) to authenticated;
grant execute on function public.partner_hit(text, text) to anon, authenticated;

-- Premier partenaire : PokéPépites, code PEPITES (modifiable dans le mode Admin ; compte à relier par son adresse e-mail).
insert into public.partners (slug, code, name, kind) select 'pokepepites', 'PEPITES', 'PokéPépites', 'boutique'
  where not exists (select 1 from public.partners) and not exists (select 1 from public.pl_codes where code = 'PEPITES');
comment on function public.partner_state(int, text) is '073 : espace partenaire';
notify pgrst, 'reload schema';
