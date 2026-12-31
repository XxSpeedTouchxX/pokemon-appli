-- 071 (2026-12-31) : achats Google Play dans l'app Android (porteur : « que tout soit similaire à ce qui se passe sur Apple, mais sur Android »).
-- Même DropiPass (4 formules) et mêmes packs de PA que sur l'iPhone, payés avec Google Play. Rien ne change pour Apple ni pour Stripe.
--   - google_subs : un abonnement Google par ligne (jeton d'achat), relu chez Google toutes les heures (renouvellement, arrêt, remboursement).
--   - google_pa : une recharge de PA par ligne, créditée une seule fois ; 1re recharge doublée une seule fois par compte, tous paiements confondus.
--   - Le DropiPass est rangé dans la même ligne « premium » (store = 'google') : tous les avantages marchent sans changement.
--   - Tout est écrit par la fonction « google » du serveur, après lecture chez Google. L'app envoie seulement le jeton de l'achat.
-- Supabase Studio › SQL Editor › New query › colle TOUT ce fichier › Run (048 et 061 déjà installés). Puis 000_verifier.sql.
-- Rejouable. Guide : docs/60. Tests : tests/test_071.sql.

do $$ begin
  if to_regclass('public.apple_products') is null then raise exception 'Installe d''abord 048_paiements_apple.sql'; end if;
  if to_regprocedure('public.trial_reminders_claim(integer)') is null then raise exception 'Installe d''abord 061_essai_gratuit.sql'; end if;
end $$;

-- 1. Abonnement Google dans la ligne « premium ».
alter table public.premium drop constraint if exists premium_store_check;
alter table public.premium add constraint premium_store_check check (store in ('stripe', 'apple', 'google'));
alter table public.premium add column if not exists google_token text;
create unique index if not exists premium_google_token on public.premium (google_token) where google_token is not null;

-- Produits : les mêmes identifiants et les mêmes PA que chez Apple (table apple_products), créés dans la Play Console.
create table if not exists public.google_subs (
  token text primary key check (token ~ '^[A-Za-z0-9._:-]{20,}$'),
  user_id uuid references auth.users (id) on delete set null,
  product_id text not null,
  order_id text,
  trial_order text,                 -- commande de l'essai gratuit : jamais comptée comme un paiement
  state text not null check (state in ('active', 'trialing', 'past_due', 'canceled', 'replaced')),
  auto_renew boolean not null default true,
  ends_at timestamptz,
  test boolean not null default false,
  created_at timestamptz not null default now(),
  checked_at timestamptz not null default now()
);
create index if not exists google_subs_user on public.google_subs (user_id);
create index if not exists google_subs_check on public.google_subs (checked_at) where state not in ('canceled', 'replaced');
create table if not exists public.google_pa (
  token text primary key check (token ~ '^[A-Za-z0-9._:-]{20,}$'),
  user_id uuid references auth.users (id) on delete set null,
  product_id text not null,
  order_id text,
  pa int not null,
  pa_given int not null default 0,
  first boolean not null default false,
  amount_cents int,
  currency text,
  test boolean not null default false,
  paid_at timestamptz not null default now(),
  revoked_at timestamptz,
  pa_taken int not null default 0,
  note text
);
create index if not exists google_pa_user on public.google_pa (user_id, paid_at desc);
create table if not exists public.google_voided (id boolean primary key default true check (id), done_at timestamptz);
insert into public.google_voided (id) values (true) on conflict do nothing;
alter table public.google_subs enable row level security;
alter table public.google_pa enable row level security;
alter table public.google_voided enable row level security;
revoke all on public.google_subs, public.google_pa, public.google_voided from public, anon, authenticated;
grant select, insert, update on public.google_subs, public.google_pa, public.google_voided to service_role;

-- Un abonnement Google en cours n'est pas éteint par la fin d'un ancien abonnement Apple ou Stripe du même compte.
create or replace function public._premium_store_follow() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.store = 'google' and old.status in ('active', 'trialing', 'past_due') and old.period_end > now()
     and new.status not in ('active', 'trialing', 'past_due') and (new.store <> 'google' or new.stripe_subscription is not null)
     and coalesce(current_setting('dropicards.premium_src', true), '') <> 'google' then
    new.store := old.store; new.plan := old.plan; new.status := old.status; new.period_end := old.period_end;
    new.cancel_at_period_end := old.cancel_at_period_end; new.livemode := old.livemode; new.trial_end := old.trial_end;
    new.next_cents := old.next_cents; new.next_currency := old.next_currency;
    return new;
  end if;
  if new.stripe_subscription is not null and new.stripe_subscription is distinct from old.stripe_subscription then new.store := 'stripe'; end if;
  return new;
end; $$;

-- 1re recharge encore doublée ? (aucune recharge créditée : Stripe, Apple ou Google)
create or replace function public._pa_first_open(uid uuid) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare n int := 0;
begin
  if to_regclass('public.pa_purchases') is not null then
    execute 'select count(*) from public.pa_purchases where user_id = $1 and pa_given > 0' into n using uid;
    if n > 0 then return false; end if;
  end if;
  return not exists (select 1 from public.apple_pa where user_id = uid and pa_given > 0)
     and not exists (select 1 from public.google_pa where user_id = uid and pa_given > 0);
end; $$;
revoke all on function public._pa_first_open(uuid) from public, anon, authenticated;

-- ——— Fonctions réservées au serveur (fonction « google », clé service_role) ———

-- Abonnement relu chez Google. uid : joueur connecté ou compte de l'achat ; null : relecture, le compte est retrouvé par le jeton.
-- linked : jeton de l'abonnement remplacé (nouvelle souscription avant la fin de l'ancienne).
create or replace function public.google_sub_apply(uid uuid, tok text, product text, order_ref text, st text, ends_at timestamptz,
  auto_renew boolean, price_cents int, cur text, paid timestamptz, next_price int default null, next_cur text default null,
  linked text default null, is_test boolean default false) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare u uuid := uid; k public.apple_products%rowtype; g public.google_subs%rowtype; l public.google_subs%rowtype; p public.premium%rowtype;
  gift boolean := false; live boolean; same boolean; ends timestamptz := ends_at; tord text;
begin
  if tok is null or tok !~ '^[A-Za-z0-9._:-]{20,}$' then raise exception 'Abonnement Google invalide'; end if;
  if st not in ('active', 'trialing', 'past_due', 'canceled') then raise exception 'État Google inconnu'; end if;
  select * into k from public.apple_products where product_id = product and kind = 'sub';
  if not found then return jsonb_build_object('ok', false, 'msg', 'produit inconnu'); end if;
  select * into g from public.google_subs where token = tok for update;
  if linked is not null then select * into l from public.google_subs where token = linked for update; end if;
  if u is null then u := coalesce(g.user_id, l.user_id); end if;
  if u is null or not exists (select 1 from auth.users where id = u) then return jsonb_build_object('ok', false, 'msg', 'compte introuvable'); end if;
  if g.user_id is not null and g.user_id <> u then
    return jsonb_build_object('ok', false, 'msg', 'abonnement Google déjà lié à un autre compte Dropicards', 'other', true);
  end if;
  perform set_config('dropicards.premium_src', 'google', true);
  tord := case when st = 'trialing' then coalesce(order_ref, g.trial_order) else g.trial_order end;
  insert into public.google_subs as s (token, user_id, product_id, order_id, trial_order, state, auto_renew, ends_at, test)
  values (tok, u, product, order_ref, tord, st, coalesce(auto_renew, false), ends, coalesce(is_test, false))
  on conflict (token) do update set user_id = excluded.user_id, product_id = excluded.product_id, order_id = excluded.order_id,
    trial_order = excluded.trial_order, state = excluded.state, auto_renew = excluded.auto_renew, ends_at = excluded.ends_at, checked_at = now()
  where s.state <> 'replaced';
  if g.state = 'replaced' then
    return jsonb_build_object('ok', true, 'user_id', u, 'premium', public._premium_on(u), 'plan', k.plan, 'replaced', true);
  end if;
  -- L'ancien abonnement remplacé ne compte plus, même s'il était sur un autre compte Dropicards.
  if l.token is not null and l.token <> tok then
    update public.google_subs set state = 'replaced' where token = l.token;
    if l.user_id is distinct from u then
      update public.premium set status = 'canceled', period_end = least(period_end, now() - interval '4 days'), cancel_at_period_end = true, updated_at = now()
      where user_id = l.user_id and store = 'google' and google_token = l.token;
    end if;
  end if;
  select * into p from public.premium where user_id = u for update;
  same := p.google_token is not distinct from tok or (l.token is not null and p.google_token is not distinct from l.token);
  live := p.user_id is not null and p.status in ('active', 'trialing', 'past_due') and p.period_end > now();
  -- Un autre abonnement en cours (site, iPhone, autre achat Google) n'est ni éteint par un abonnement Google terminé, ni
  -- repris par une simple relecture, sauf si l'abonnement Google dure plus longtemps.
  if live and not (p.store = 'google' and same) and (st = 'canceled' or (uid is null and coalesce(ends, now()) <= p.period_end)) then
    return jsonb_build_object('ok', true, 'user_id', u, 'premium', public._premium_on(u), 'plan', p.plan, 'kept', p.store);
  end if;
  insert into public.premium as q (user_id, store, google_token, plan, status, period_end, cancel_at_period_end, livemode, started_at, trial_end, next_cents, next_currency)
  values (u, 'google', tok, k.plan, st, ends, not coalesce(auto_renew, false), not coalesce(is_test, false),
    case when st in ('active', 'trialing') then now() end, case when st = 'trialing' then ends end, next_price, lower(next_cur))
  on conflict (user_id) do update set store = 'google', google_token = excluded.google_token, plan = excluded.plan, status = excluded.status,
    period_end = excluded.period_end, cancel_at_period_end = excluded.cancel_at_period_end, livemode = excluded.livemode,
    started_at = coalesce(q.started_at, excluded.started_at), trial_end = coalesce(excluded.trial_end, q.trial_end),
    trial_reminded_at = case when q.google_token is distinct from excluded.google_token then null else q.trial_reminded_at end,
    next_cents = excluded.next_cents, next_currency = excluded.next_currency, updated_at = now();
  -- Paiement (renouvellement compris) : une fois par commande Google. L'essai gratuit n'est pas un paiement.
  if st = 'active' and order_ref is not null and order_ref is distinct from tord and coalesce(price_cents, k.cents) > 0 then
    insert into public.premium_payments (invoice, user_id, amount_cents, currency, plan, paid_at, livemode)
    values ('google_' || order_ref, u, coalesce(price_cents, k.cents), lower(coalesce(cur, 'eur')), k.plan, coalesce(paid, now()), not coalesce(is_test, false))
    on conflict (invoice) do nothing;
    -- 30 jours de 2XP PK offerts au premier paiement (une fois par compte, comme sur l'iPhone).
    update public.premium set xp_gift_at = now() where user_id = u and xp_gift_at is null;
    gift := found;
    if gift and to_regclass('public.pk_boosts') is not null then
      insert into public.pk_boosts (user_id, until) values (u, now() + interval '30 days')
      on conflict (user_id) do update set until = greatest(public.pk_boosts.until, now()) + interval '30 days', updated_at = now();
    end if;
  end if;
  return jsonb_build_object('ok', true, 'user_id', u, 'premium', public._premium_on(u), 'xp_gift', gift, 'plan', k.plan, 'trial', st = 'trialing');
end; $$;

-- Recharge de PA relue chez Google : créditée une seule fois par jeton d'achat.
create or replace function public.google_pa_credit(uid uuid, tok text, product text, order_ref text, price_cents int, cur text,
  paid timestamptz, is_test boolean default false) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare k public.apple_products%rowtype; p public.google_pa%rowtype; fst boolean; gain int; r jsonb;
begin
  if tok is null or tok !~ '^[A-Za-z0-9._:-]{20,}$' then raise exception 'Achat Google invalide'; end if;
  select * into k from public.apple_products where product_id = product and kind = 'pa';
  if not found then return jsonb_build_object('ok', false, 'msg', 'produit inconnu'); end if;
  if uid is null or not exists (select 1 from auth.users where id = uid) then return jsonb_build_object('ok', false, 'msg', 'compte introuvable'); end if;
  -- Un achat à la fois par compte : ni double crédit, ni 1re recharge doublée deux fois.
  perform 1 from public.wallets where user_id = uid for update;
  if not found then return jsonb_build_object('ok', false, 'msg', 'porte-monnaie introuvable'); end if;
  select * into p from public.google_pa where token = tok;
  if found then
    if p.user_id is distinct from uid then return jsonb_build_object('ok', false, 'msg', 'achat déjà ajouté à un autre compte', 'other', true); end if;
    return jsonb_build_object('ok', true, 'already', true, 'user_id', p.user_id, 'pa_given', p.pa_given);
  end if;
  fst := public._pa_first_open(uid);
  gain := k.pa * case when fst then 2 else 1 end;
  r := public._game_move(uid, 'purchase', 0, gain, k.label || ' · Google' || case when fst then ' · 1re recharge ×2' else '' end, null);
  insert into public.google_pa (token, user_id, product_id, order_id, pa, pa_given, first, amount_cents, currency, test, paid_at)
  values (tok, uid, product, order_ref, k.pa, gain, fst, price_cents, lower(cur), coalesce(is_test, false), coalesce(paid, now()));
  return jsonb_build_object('ok', true, 'user_id', uid, 'pa_given', gain, 'first', fst, 'pa', (r->>'pa')::int);
end; $$;

-- Recharge remboursée ou annulée par Google : PA repris, jamais plus que le solde (le manque est noté).
create or replace function public.google_pa_revoke(tok text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare p public.google_pa%rowtype; delta int; have int; took int := 0;
begin
  select * into p from public.google_pa where token = tok for update;
  if not found then return jsonb_build_object('ok', false, 'msg', 'achat inconnu'); end if;
  if p.revoked_at is not null then return jsonb_build_object('ok', true, 'already', true, 'user_id', p.user_id); end if;
  delta := greatest(p.pa_given - p.pa_taken, 0);
  if delta > 0 and p.user_id is not null and exists (select 1 from public.wallets where user_id = p.user_id) then
    select pa into have from public.wallets where user_id = p.user_id for update;
    took := least(delta, greatest(have, 0));
    if took > 0 then
      perform public._game_move(p.user_id, 'purchase', 0, -took, 'Remboursement Google ' || p.product_id
        || case when took < delta then ' (' || (delta - took) || ' PA déjà dépensés)' else '' end, null);
    end if;
  end if;
  update public.google_pa set revoked_at = now(), pa_taken = pa_taken + delta,
    note = case when took < delta then coalesce(note || ' · ', '') || (delta - took) || ' PA déjà dépensés, non repris' else note end
  where token = tok;
  return jsonb_build_object('ok', true, 'user_id', p.user_id, 'pa_taken', took, 'pa_missing', delta - took);
end; $$;

-- Abonnements à relire chez Google : au plus une fois par heure chacun, même si la route est appelée plus souvent.
create or replace function public.google_sync_claim(lim int default 200) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare r jsonb;
begin
  with due as (
    select s.token from public.google_subs s
    where s.state not in ('canceled', 'replaced') and s.user_id is not null and s.checked_at < now() - interval '50 minutes'
    order by s.checked_at limit least(greatest(coalesce(lim, 200), 1), 500) for update skip locked
  ), upd as (update public.google_subs s set checked_at = now() from due where s.token = due.token returning s.token)
  select coalesce(jsonb_agg(token), '[]'::jsonb) into r from upd;
  return r;
end; $$;
-- Remboursements : date depuis laquelle les demander à Google (30 jours au plus, limite de Google), ou null si c'est fait depuis moins de 50 minutes.
create or replace function public.google_voided_since() returns timestamptz
language sql stable security definer set search_path = '' as $$
  select case when done_at > now() - interval '50 minutes' then null
    else greatest(coalesce(done_at, now() - interval '29 days') - interval '1 day', now() - interval '29 days') end from public.google_voided;
$$;
create or replace function public.google_voided_done() returns void
language sql volatile security definer set search_path = '' as $$ update public.google_voided set done_at = now() where id $$;

revoke all on function public.google_sub_apply(uuid, text, text, text, text, timestamptz, boolean, int, text, timestamptz, int, text, text, boolean),
  public.google_pa_credit(uuid, text, text, text, int, text, timestamptz, boolean), public.google_pa_revoke(text),
  public.google_sync_claim(int), public.google_voided_since(), public.google_voided_done() from public, anon, authenticated;
grant execute on function public.google_sub_apply(uuid, text, text, text, text, timestamptz, boolean, int, text, timestamptz, int, text, text, boolean),
  public.google_pa_credit(uuid, text, text, text, int, text, timestamptz, boolean), public.google_pa_revoke(text),
  public.google_sync_claim(int), public.google_voided_since(), public.google_voided_done() to service_role;

-- Rappel de fin d'essai (061) : la boutique est donnée en plus, pour que l'e-mail parle de Google Play ou d'Apple.
create or replace function public.trial_reminders_claim(lim int default 20) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare r jsonb;
begin
  with due as (
    select p.user_id from public.premium p
    where p.status = 'trialing' and not p.cancel_at_period_end and p.trial_reminded_at is null
      and p.period_end > now() and p.period_end <= now() + interval '2 days'
    order by p.period_end limit least(greatest(coalesce(lim, 20), 1), 50) for update skip locked
  ), upd as (
    update public.premium p set trial_reminded_at = now() from due where p.user_id = due.user_id
    returning p.user_id, p.period_end, p.plan, p.next_cents, p.next_currency, p.store
  )
  select coalesce(jsonb_agg(jsonb_build_object('user_id', x.user_id, 'email', a.email, 'pseudo', coalesce(f.pseudo, ''),
    'ends_at', x.period_end, 'plan', x.plan, 'cents', x.next_cents, 'cur', x.next_currency, 'store', x.store)), '[]'::jsonb) into r
  from upd x join auth.users a on a.id = x.user_id left join public.profiles f on f.id = x.user_id where a.email is not null;
  return r;
end; $$;

-- « Supprimer mon compte » (remplace 048) : un abonnement Google qui se renouvelle encore s'arrête dans le Play Store.
create or replace function public.delete_my_account() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  p record;
begin
  if uid is null then raise exception 'Connecte-toi à ton compte Dropicards pour le supprimer.'; end if;
  if exists (select 1 from public.profiles where id = uid and role = 'admin')
     or exists (select 1 from public.admin_log where admin_id = uid) then
    raise exception 'Ce compte est un compte admin : il ne peut pas être supprimé depuis l’app. Écris-nous à contact@dropicards.fr.';
  end if;
  select * into p from public.premium where user_id = uid;
  if found and p.status in ('active', 'trialing', 'past_due', 'unpaid', 'paused') and not p.cancel_at_period_end
     and coalesce(p.period_end, now()) > now() then
    if p.store = 'apple' then
      raise exception 'Ton DropiPass Apple se renouvelle encore : arrête-le d’abord sur ton iPhone (Réglages › ton nom › Abonnements › Dropicards), puis supprime ton compte.';
    end if;
    if p.store = 'google' then
      raise exception 'Ton DropiPass Google Play se renouvelle encore : arrête-le d’abord dans le Play Store (ta photo › Paiements et abonnements › Abonnements › Dropicards), puis supprime ton compte.';
    end if;
    raise exception 'Ton abonnement Premium est encore actif : arrête-le d’abord (sur dropicards.fr, ou en écrivant à contact@dropicards.fr), puis supprime ton compte.';
  end if;
  perform set_config('dropicards.erase_user', uid::text, true);
  update public.premium_payments set user_id = null where user_id = uid;
  delete from auth.users where id = uid;
  perform set_config('dropicards.erase_user', '', true);
  return jsonb_build_object('ok', true);
end; $$;
revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;

-- Relecture automatique chez Google toutes les heures (abonnements et remboursements). La clé « anon » est publique (déjà dans l'app).
do $cron$
declare anon text := 'eyJ0eXAiOiJKV1QiLCJhbGciOiJIUzI1NiJ9.eyJpc3MiOiJzdXBhYmFzZSIsImlhdCI6MTc5Mzk1OTI2MCwiZXhwIjo0OTQ5NjMyODYwLCJyb2xlIjoiYW5vbiJ9.MHlBLPLkoVqE9-SnparqMbxnkG7cQpRngeSHC5HmZss';
begin
  begin create extension if not exists pg_net; exception when others then raise notice 'pg_net indisponible : %', sqlerrm; end;
  begin create extension if not exists pg_cron; exception when others then raise notice 'pg_cron indisponible : %', sqlerrm; end;
  if to_regnamespace('cron') is null or to_regnamespace('net') is null then
    raise notice 'Relecture automatique NON programmée (pg_cron ou pg_net absent) : la route « google/sync » reste appelable à la main.';
    return;
  end if;
  perform cron.schedule('google-suivi', '25 * * * *', format($job$select net.http_post(
      url := 'https://api.dropicards.fr/functions/v1/google/sync',
      headers := jsonb_build_object('Content-Type', 'application/json', 'apikey', %L, 'Authorization', 'Bearer ' || %L),
      body := '{}'::jsonb, timeout_milliseconds := 120000)$job$, anon, anon));
  raise notice 'Relecture automatique programmée : toutes les heures (tâche « google-suivi »).';
end $cron$;

notify pgrst, 'reload schema';
