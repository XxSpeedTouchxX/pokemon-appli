-- 048 — Paiements Apple dans l'app iPhone (2026-12-04, porteur : « tous les paiements passent par les achats intégrés
-- Apple (StoreKit) » ; option A : Apple dans l'app iPhone, Stripe gardé sur le site web seulement). Après 010, 018, 020
-- (et 035 si les recharges Stripe du site sont installées). Rejouable (Studio › SQL Editor › Run). Tests :
-- tests/test_048.sql. Guide du porteur : docs/50.
--   - apple_products : les 8 produits déclarés dans App Store Connect (4 formules du DropiPass, 4 packs de PA), avec
--     leur prix en France (9,99 €, 24,99 €, 39,99 €, 69,99 € ; 4,99 €, 9,99 €, 14,99 €, 19,99 €) et les PA du pack.
--   - DropiPass Apple : rangé dans la même ligne « premium » que Stripe (formule, état, fin de la période payée, arrêt
--     demandé), avec en plus la boutique (store = 'apple'), le numéro d'origine de l'abonnement Apple
--     (originalTransactionId), le produit et l'environnement (Sandbox ou Production). Ainsi tous les avantages déjà en
--     place (PA doublés, scans, classeur, Radar, avatar, 2XP PK offert au 1er abonnement, PL du parrain) marchent sans
--     changer. Chaque paiement Apple va aussi dans premium_payments (« apple_<transactionId> »).
--   - Recharges de PA Apple : apple_pa, une ligne par achat (transactionId), créditée une seule fois ; 1re recharge
--     doublée une seule fois par compte, tous paiements confondus (Stripe et Apple) ; remboursement notifié par Apple :
--     PA repris dans la limite du solde, comme pour Stripe.
--   - apple_notifications : journal des notifications d'Apple (App Store Server Notifications V2), une fois chacune.
--   - Tout est écrit par la fonction « apple » du serveur (clé service_role), après avoir relu la transaction chez Apple
--     (App Store Server API). L'app ne fait qu'envoyer le numéro de la transaction.
--   - Historique Stripe gardé tel quel (premium_payments, stripe_events, pa_purchases) : rien n'est effacé.
--   - « Supprimer mon compte » : un abonnement Apple qui se renouvelle encore doit d'abord être arrêté dans les
--     réglages de l'iPhone (Apple seul peut l'arrêter).

do $$ begin
  if to_regclass('public.premium') is null then raise exception 'Installe d''abord 010_premium.sql'; end if;
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'premium' and column_name = 'xp_gift_at') then
    raise exception 'Installe d''abord 018_lots_limites.sql';
  end if;
end $$;

-- 1. Produits d'App Store Connect (identifiants du porteur, à ne pas changer).
create table if not exists public.apple_products (
  product_id text primary key check (product_id ~ '^fr\.dropicards\.app\.[a-z0-9.]+$'),
  kind text not null check (kind in ('sub', 'pa')),
  plan text check (plan is null or plan in ('month', 'quarter', 'semester', 'year')),
  pa int check (pa is null or pa > 0),
  base int, gift int,
  cents int not null check (cents > 0),
  label text not null,
  active boolean not null default true,
  check ((kind = 'sub' and plan is not null and pa is null) or (kind = 'pa' and pa is not null and plan is null))
);
insert into public.apple_products (product_id, kind, plan, pa, base, gift, cents, label) values
  ('fr.dropicards.app.dropipass.annuel', 'sub', 'year', null, null, null, 6999, 'DropiPass annuel'),
  ('fr.dropicards.app.dropipass.semestriel', 'sub', 'semester', null, null, null, 3999, 'DropiPass semestriel'),
  ('fr.dropicards.app.dropipass.trimestriel', 'sub', 'quarter', null, null, null, 2499, 'DropiPass trimestriel'),
  ('fr.dropicards.app.dropipass.mensuel', 'sub', 'month', null, null, null, 999, 'DropiPass mensuel'),
  ('fr.dropicards.app.pa.500', 'pa', null, 500, 500, 0, 499, '500 PA'),
  ('fr.dropicards.app.pa.1500', 'pa', null, 1500, 1000, 500, 999, '1 500 PA (1 000 + 500 offerts)'),
  ('fr.dropicards.app.pa.3000', 'pa', null, 3000, 1500, 1500, 1499, '3 000 PA (1 500 + 1 500 offerts)'),
  ('fr.dropicards.app.pa.5000', 'pa', null, 5000, 2000, 3000, 1999, '5 000 PA (2 000 + 3 000 offerts)')
on conflict (product_id) do update set kind = excluded.kind, plan = excluded.plan, pa = excluded.pa, base = excluded.base,
  gift = excluded.gift, cents = excluded.cents, label = excluded.label;

-- 2. Abonnement Apple dans la ligne « premium ».
alter table public.premium add column if not exists store text not null default 'stripe';
alter table public.premium drop constraint if exists premium_store_check;
alter table public.premium add constraint premium_store_check check (store in ('stripe', 'apple'));
alter table public.premium add column if not exists apple_original_tx text;
alter table public.premium add column if not exists apple_product text;
alter table public.premium add column if not exists apple_env text;
alter table public.premium drop constraint if exists premium_apple_env_check;
alter table public.premium add constraint premium_apple_env_check check (apple_env is null or apple_env in ('Sandbox', 'Production', 'Xcode', 'LocalTesting'));
create unique index if not exists premium_apple_otx on public.premium (apple_original_tx) where apple_original_tx is not null;
-- Un abonnement Stripe rangé ensuite (site web) reprend la main sur la ligne.
create or replace function public._premium_store_follow() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.stripe_subscription is not null and new.stripe_subscription is distinct from old.stripe_subscription then new.store := 'stripe'; end if;
  return new;
end; $$;
drop trigger if exists premium_store_follow on public.premium;
create trigger premium_store_follow before update on public.premium for each row execute function public._premium_store_follow();

-- 3. Recharges de PA payées avec Apple.
create table if not exists public.apple_pa (
  transaction_id text primary key check (transaction_id ~ '^[0-9]{1,30}$'),
  user_id uuid references auth.users (id) on delete set null,
  product_id text not null,
  pa int not null,
  pa_given int not null default 0,
  first boolean not null default false,
  amount_cents int,
  currency text,
  env text not null,
  paid_at timestamptz not null default now(),
  revoked_at timestamptz,
  pa_taken int not null default 0,
  note text
);
create index if not exists apple_pa_user on public.apple_pa (user_id, paid_at desc);

-- 4. Journal des notifications d'Apple.
create table if not exists public.apple_notifications (
  id uuid primary key,
  type text not null,
  subtype text,
  env text,
  transaction_id text,
  user_id uuid,
  received_at timestamptz not null default now()
);

alter table public.apple_products enable row level security;
alter table public.apple_pa enable row level security;
alter table public.apple_notifications enable row level security;
revoke all on public.apple_products, public.apple_pa, public.apple_notifications from public, anon, authenticated;
grant select, insert, update on public.apple_products, public.apple_pa, public.apple_notifications to service_role;

-- 1re recharge encore doublée ? (aucune recharge créditée, ni Stripe ni Apple)
create or replace function public._pa_first_open(uid uuid) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare n int := 0;
begin
  if to_regclass('public.pa_purchases') is not null then
    execute 'select count(*) from public.pa_purchases where user_id = $1 and pa_given > 0' into n using uid;
    if n > 0 then return false; end if;
  end if;
  return not exists (select 1 from public.apple_pa where user_id = uid and pa_given > 0);
end; $$;
revoke all on function public._pa_first_open(uuid) from public, anon, authenticated;

-- ——— Fonctions réservées au serveur (fonction « apple », clé service_role) ———

-- Abonnement relu chez Apple. uid : compte de l'achat (appAccountToken, ou joueur connecté qui envoie l'achat) ; null
-- pour une notification : le compte est retrouvé par le numéro d'origine. st : 'active', 'past_due' (Apple réessaie de
-- prélever) ou 'canceled' (expiré, remboursé). Le même numéro d'origine ne peut pas servir à deux comptes.
create or replace function public.apple_sub_apply(uid uuid, otx text, tx text, product text, env text, st text,
  ends_at timestamptz, auto_renew boolean, price_cents int, cur text, paid timestamptz) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare u uuid := uid; k public.apple_products%rowtype; owner uuid; gift boolean := false;
begin
  if otx is null or otx !~ '^[0-9]{1,30}$' then raise exception 'Abonnement Apple invalide'; end if;
  if st not in ('active', 'past_due', 'canceled') then raise exception 'État Apple inconnu'; end if;
  select * into k from public.apple_products where product_id = product and kind = 'sub';
  if not found then return jsonb_build_object('ok', false, 'msg', 'produit inconnu'); end if;
  select user_id into owner from public.premium where apple_original_tx = otx;
  if u is null then u := owner; end if;
  if u is null or not exists (select 1 from auth.users where id = u) then return jsonb_build_object('ok', false, 'msg', 'compte introuvable'); end if;
  if owner is not null and owner <> u then
    return jsonb_build_object('ok', false, 'msg', 'abonnement Apple déjà lié à un autre compte Dropicards', 'other', true);
  end if;
  perform 1 from public.premium where user_id = u for update;
  -- Un abonnement Stripe encore actif (site web) n'est pas écrasé par un abonnement Apple éteint.
  if exists (select 1 from public.premium p where p.user_id = u and p.store = 'stripe' and p.stripe_subscription is not null
      and p.status in ('active', 'trialing', 'past_due') and p.period_end > now()) and st = 'canceled' then
    update public.premium set apple_original_tx = otx, apple_product = product, apple_env = env, updated_at = now() where user_id = u;
    return jsonb_build_object('ok', true, 'user_id', u, 'premium', public._premium_on(u), 'kept_stripe', true);
  end if;
  insert into public.premium as p (user_id, store, apple_original_tx, apple_product, apple_env, plan, status, period_end,
    cancel_at_period_end, livemode, started_at)
  values (u, 'apple', otx, product, env, k.plan, st, ends_at, not coalesce(auto_renew, true), env = 'Production',
    case when st = 'active' then now() end)
  on conflict (user_id) do update set
    store = 'apple', apple_original_tx = excluded.apple_original_tx, apple_product = excluded.apple_product,
    apple_env = excluded.apple_env, plan = excluded.plan, status = excluded.status, period_end = excluded.period_end,
    cancel_at_period_end = excluded.cancel_at_period_end, livemode = excluded.livemode,
    started_at = coalesce(p.started_at, excluded.started_at), updated_at = now();
  -- Paiement (renouvellement compris) : rangé une fois par transaction, pour le porteur et les PL du parrain.
  if tx is not null and tx ~ '^[0-9]{1,30}$' and st <> 'canceled' then
    insert into public.premium_payments (invoice, user_id, amount_cents, currency, plan, paid_at, livemode)
    values ('apple_' || tx, u, greatest(coalesce(price_cents, k.cents), 0), lower(coalesce(cur, 'eur')), k.plan, coalesce(paid, now()), env = 'Production')
    on conflict (invoice) do nothing;
  end if;
  -- 30 jours de 2XP PK offerts au premier abonnement (une fois par compte, comme 018).
  if st = 'active' then
    update public.premium set xp_gift_at = now() where user_id = u and xp_gift_at is null;
    gift := found;
    if gift and to_regclass('public.pk_boosts') is not null then
      insert into public.pk_boosts (user_id, until) values (u, now() + interval '30 days')
      on conflict (user_id) do update set until = greatest(public.pk_boosts.until, now()) + interval '30 days', updated_at = now();
    end if;
  end if;
  return jsonb_build_object('ok', true, 'user_id', u, 'premium', public._premium_on(u), 'xp_gift', gift, 'plan', k.plan);
end; $$;

-- Recharge de PA relue chez Apple : créditée une seule fois par transaction. Un prix payé dans une autre devise (achat
-- depuis un autre pays) est rangé tel quel : c'est Apple qui fixe le prix de chaque pays.
create or replace function public.apple_pa_credit(uid uuid, tx text, product text, env text, price_cents int, cur text,
  paid timestamptz) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare k public.apple_products%rowtype; p public.apple_pa%rowtype; fst boolean; gain int; r jsonb; pr record;
begin
  if tx is null or tx !~ '^[0-9]{1,30}$' then raise exception 'Transaction Apple invalide'; end if;
  select * into p from public.apple_pa where transaction_id = tx;
  if found then return jsonb_build_object('ok', true, 'already', true, 'user_id', p.user_id, 'pa_given', p.pa_given); end if;
  select * into k from public.apple_products where product_id = product and kind = 'pa';
  if not found then return jsonb_build_object('ok', false, 'msg', 'produit inconnu'); end if;
  if uid is null or not exists (select 1 from auth.users where id = uid) then return jsonb_build_object('ok', false, 'msg', 'compte introuvable'); end if;
  select status, age_range into pr from public.profiles where id = uid;
  perform 1 from public.wallets where user_id = uid for update;
  if not found then return jsonb_build_object('ok', false, 'msg', 'porte-monnaie introuvable'); end if;
  fst := public._pa_first_open(uid);
  gain := k.pa * case when fst then 2 else 1 end;
  r := public._game_move(uid, 'purchase', 0, gain, k.label || ' · Apple' || case when fst then ' · 1re recharge ×2' else '' end, null);
  insert into public.apple_pa (transaction_id, user_id, product_id, pa, pa_given, first, amount_cents, currency, env, paid_at, note)
  values (tx, uid, product, k.pa, gain, fst, price_cents, lower(cur), coalesce(env, 'Production'), coalesce(paid, now()),
    case when pr.age_range = 'u15' then 'Compte « moins de 15 ans » : achat accepté par Apple (contrôle parental)' end);
  return jsonb_build_object('ok', true, 'user_id', uid, 'pa_given', gain, 'first', fst, 'pa', (r->>'pa')::int);
end; $$;

-- Remboursement d'une recharge (notification REFUND d'Apple) : PA repris, jamais plus que le solde (le manque est noté).
create or replace function public.apple_pa_revoke(tx text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare p public.apple_pa%rowtype; delta int; have int; took int := 0;
begin
  select * into p from public.apple_pa where transaction_id = tx for update;
  if not found then return jsonb_build_object('ok', false, 'msg', 'transaction inconnue'); end if;
  if p.revoked_at is not null then return jsonb_build_object('ok', true, 'already', true, 'user_id', p.user_id); end if;
  delta := greatest(p.pa_given - p.pa_taken, 0);
  if delta > 0 and p.user_id is not null and exists (select 1 from public.wallets where user_id = p.user_id) then
    select pa into have from public.wallets where user_id = p.user_id for update;
    took := least(delta, greatest(have, 0));
    if took > 0 then
      perform public._game_move(p.user_id, 'purchase', 0, -took, 'Remboursement Apple ' || p.product_id
        || case when took < delta then ' (' || (delta - took) || ' PA déjà dépensés)' else '' end, null);
    end if;
  end if;
  update public.apple_pa set revoked_at = now(), pa_taken = pa_taken + delta,
    note = case when took < delta then coalesce(note || ' · ', '') || (delta - took) || ' PA déjà dépensés, non repris' else note end
  where transaction_id = tx;
  return jsonb_build_object('ok', true, 'user_id', p.user_id, 'pa_taken', took, 'pa_missing', delta - took);
end; $$;

-- Notification déjà traitée ? (true la première fois seulement)
create or replace function public.apple_log_notification(nid uuid, ntype text, nsub text, nenv text, tx text, uid uuid) returns boolean
language plpgsql volatile security definer set search_path = '' as $$
begin
  insert into public.apple_notifications (id, type, subtype, env, transaction_id, user_id) values (nid, ntype, nsub, nenv, tx, uid)
  on conflict (id) do nothing;
  return found;
end; $$;

-- Compte propriétaire d'un abonnement (notification sans appAccountToken).
create or replace function public.apple_owner(otx text) returns uuid
language sql stable security definer set search_path = '' as $$
  select user_id from public.premium where apple_original_tx = otx;
$$;

revoke all on function public.apple_sub_apply(uuid, text, text, text, text, text, timestamptz, boolean, int, text, timestamptz),
  public.apple_pa_credit(uuid, text, text, text, int, text, timestamptz), public.apple_pa_revoke(text),
  public.apple_log_notification(uuid, text, text, text, text, uuid), public.apple_owner(text) from public, anon, authenticated;
grant execute on function public.apple_sub_apply(uuid, text, text, text, text, text, timestamptz, boolean, int, text, timestamptz),
  public.apple_pa_credit(uuid, text, text, text, int, text, timestamptz), public.apple_pa_revoke(text),
  public.apple_log_notification(uuid, text, text, text, text, uuid), public.apple_owner(text) to service_role;

-- ——— Pour l'app (joueur connecté) ———
-- Boutique de l'abonnement (« apple » : « Gérer mon abonnement » ouvre les réglages d'Apple), produits Apple, et
-- 1re recharge encore doublée.
create or replace function public.apple_state() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := auth.uid(); p public.premium%rowtype;
begin
  if uid is null then raise exception 'Connexion requise' using errcode = '28000'; end if;
  select * into p from public.premium where user_id = uid;
  return jsonb_build_object(
    'store', coalesce(p.store, 'none'), 'product', p.apple_product, 'env', p.apple_env,
    'first', public._pa_first_open(uid),
    'products', coalesce((select jsonb_agg(jsonb_build_object('id', product_id, 'kind', kind, 'plan', plan, 'pa', pa, 'base', base,
      'gift', gift, 'cents', cents) order by kind desc, cents desc) from public.apple_products where active), '[]'::jsonb));
end; $$;
revoke all on function public.apple_state() from public, anon;
grant execute on function public.apple_state() to authenticated;

-- « Supprimer mon compte » (remplace 017) : un abonnement Apple qui se renouvelle encore s'arrête dans les réglages de
-- l'iPhone ; un abonnement Stripe, sur dropicards.fr, comme avant.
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

-- Recharges du site (035) : la 1re recharge doublée tient compte aussi des recharges Apple. Seulement si 035 est installé.
do $do$ begin
  if to_regclass('public.pa_purchases') is null then return; end if;
  execute $sql$create or replace function public.pa_purchase_credit(sess text, uid uuid, pack_id text, amount int, cur text, pi text,
  live boolean) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare k public.pa_packs%rowtype; p public.pa_purchases%rowtype; fst boolean; gain int; r jsonb;
begin
  if sess is null or sess !~ '^cs_[A-Za-z0-9_]+$' then raise exception 'Session Stripe invalide'; end if;
  select * into p from public.pa_purchases where session = sess;
  if found then return jsonb_build_object('ok', true, 'already', true, 'user_id', p.user_id, 'pa_given', p.pa_given); end if;
  if uid is null or not exists (select 1 from auth.users where id = uid) then
    return jsonb_build_object('ok', false, 'msg', 'compte introuvable');
  end if;
  select * into k from public.pa_packs where id = pack_id;
  if not found then return jsonb_build_object('ok', false, 'msg', 'pack inconnu'); end if;
  -- Un achat à la fois par compte (la 1re recharge ne peut pas être doublée deux fois).
  perform 1 from public.wallets where user_id = uid for update;
  if amount is distinct from k.cents or lower(coalesce(cur, '')) <> 'eur' then
    insert into public.pa_purchases (session, user_id, pack, pa, pa_given, amount_cents, currency, payment_intent, livemode, note)
    values (sess, uid, k.id, k.pa, 0, coalesce(amount, 0), lower(coalesce(cur, '?')), pi, coalesce(live, false),
      'Montant inattendu : ' || coalesce(amount::text, '?') || ' ' || coalesce(cur, '?') || ' au lieu de ' || k.cents || ' eur. Aucun PA donné.')
    on conflict (session) do nothing;
    return jsonb_build_object('ok', false, 'msg', 'montant inattendu', 'user_id', uid);
  end if;
  fst := public._pa_first_open(uid);
  gain := k.pa * case when fst then 2 else 1 end;
  r := public._game_move(uid, 'purchase', 0, gain, k.label || case when fst then ' · 1re recharge ×2' else '' end, null);
  insert into public.pa_purchases (session, user_id, pack, pa, pa_given, first, amount_cents, currency, payment_intent, livemode)
  values (sess, uid, k.id, k.pa, gain, fst, amount, 'eur', pi, coalesce(live, false));
  return jsonb_build_object('ok', true, 'user_id', uid, 'pa_given', gain, 'first', fst, 'pa', (r->>'pa')::int);
end; $$;$sql$;
  execute $sql$create or replace function public.pa_shop_state() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'Connexion requise' using errcode = '28000'; end if;
  return jsonb_build_object(
    'first', public._pa_first_open(uid),
    'bought', (select count(*) from public.pa_purchases where user_id = uid and pa_given > 0),
    'packs', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'pa', pa, 'base', base, 'gift', gift, 'cents', cents) order by sort)
      from public.pa_packs where active), '[]'::jsonb));
end; $$;$sql$;
end $do$;

notify pgrst, 'reload schema';
