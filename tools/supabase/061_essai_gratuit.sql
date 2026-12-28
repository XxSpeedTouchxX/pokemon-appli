-- 061 (2026-12-28) : essai gratuit du DropiPass dans l'app iPhone (14 jours pour les fêtes, puis 7 jours).
-- La durée de l'essai est réglée dans App Store Connect ; Apple envoie la même transaction qu'un achat, avec un prix de 0 €.
--   - Pendant l'essai : tout le DropiPass est ouvert (statut « trialing »), rien n'est rangé dans les paiements.
--   - Le 2XP PK de 30 jours n'est donné qu'au PREMIER PAIEMENT (décision du porteur), une fois par compte.
--   - E-mail de rappel 2 jours avant le premier paiement (une fois par essai, jamais si l'essai est arrêté), envoyé par la
--     fonction « notify » (route /notify/trial, à réinstaller : install-notify.sh), tous les jours de 8 h à 21 h.
-- Supabase Studio › SQL Editor › New query › colle TOUT ce fichier › Run (055 à 060 déjà installés). Puis 000_verifier.sql.
-- À installer AVANT d'activer l'offre d'essai dans App Store Connect, avec install-apple.sh. Rejouable.
-- L'ancienne fonction « apple » continue de marcher (nouveaux paramètres facultatifs).

alter table public.premium add column if not exists trial_end timestamptz;         -- fin de l'essai en cours ou passé
alter table public.premium add column if not exists trial_reminded_at timestamptz; -- e-mail de rappel parti
alter table public.premium add column if not exists next_cents int;                -- prix du prochain paiement (Apple)
alter table public.premium add column if not exists next_currency text;

drop function if exists public.apple_sub_apply(uuid, text, text, text, text, text, timestamptz, boolean, int, text, timestamptz);
create or replace function public.apple_sub_apply(uid uuid, otx text, tx text, product text, env text, st text,
  ends_at timestamptz, auto_renew boolean, price_cents int, cur text, paid timestamptz,
  next_price int default null, next_cur text default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare u uuid := uid; k public.apple_products%rowtype; owner uuid; gift boolean := false; s text := st;
begin
  if otx is null or otx !~ '^[0-9]{1,30}$' then raise exception 'Abonnement Apple invalide'; end if;
  if s not in ('active', 'trialing', 'past_due', 'canceled') then raise exception 'État Apple inconnu'; end if;
  -- Un abonnement actif à 0 € est un essai gratuit, même envoyé par l'ancienne fonction « apple ».
  if s = 'active' and price_cents = 0 then s := 'trialing'; end if;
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
      and p.status in ('active', 'trialing', 'past_due') and p.period_end > now()) and s = 'canceled' then
    update public.premium set apple_original_tx = otx, apple_product = product, apple_env = env, updated_at = now() where user_id = u;
    return jsonb_build_object('ok', true, 'user_id', u, 'premium', public._premium_on(u), 'kept_stripe', true);
  end if;
  insert into public.premium as p (user_id, store, apple_original_tx, apple_product, apple_env, plan, status, period_end,
    cancel_at_period_end, livemode, started_at, trial_end, next_cents, next_currency)
  values (u, 'apple', otx, product, env, k.plan, s, ends_at, not coalesce(auto_renew, true), env = 'Production',
    case when s in ('active', 'trialing') then now() end, case when s = 'trialing' then ends_at end, next_price, lower(next_cur))
  on conflict (user_id) do update set
    store = 'apple', apple_original_tx = excluded.apple_original_tx, apple_product = excluded.apple_product,
    apple_env = excluded.apple_env, plan = excluded.plan, status = excluded.status, period_end = excluded.period_end,
    cancel_at_period_end = excluded.cancel_at_period_end, livemode = excluded.livemode,
    started_at = coalesce(p.started_at, excluded.started_at), trial_end = coalesce(excluded.trial_end, p.trial_end),
    trial_reminded_at = case when p.apple_original_tx is distinct from excluded.apple_original_tx then null else p.trial_reminded_at end,
    next_cents = excluded.next_cents, next_currency = excluded.next_currency, updated_at = now();
  -- Paiement (renouvellement compris) : rangé une fois par transaction, pour le porteur et les PL du parrain. Un essai
  -- gratuit n'est pas un paiement (0 €), même quand il se termine sans suite.
  if tx is not null and tx ~ '^[0-9]{1,30}$' and s in ('active', 'past_due') and coalesce(price_cents, k.cents) > 0 then
    insert into public.premium_payments (invoice, user_id, amount_cents, currency, plan, paid_at, livemode)
    values ('apple_' || tx, u, coalesce(price_cents, k.cents), lower(coalesce(cur, 'eur')), k.plan, coalesce(paid, now()), env = 'Production')
    on conflict (invoice) do nothing;
  end if;
  -- 30 jours de 2XP PK offerts au premier paiement (une fois par compte, comme 018), pas pendant l'essai.
  if s = 'active' then
    update public.premium set xp_gift_at = now() where user_id = u and xp_gift_at is null;
    gift := found;
    if gift and to_regclass('public.pk_boosts') is not null then
      insert into public.pk_boosts (user_id, until) values (u, now() + interval '30 days')
      on conflict (user_id) do update set until = greatest(public.pk_boosts.until, now()) + interval '30 days', updated_at = now();
    end if;
  end if;
  return jsonb_build_object('ok', true, 'user_id', u, 'premium', public._premium_on(u), 'xp_gift', gift, 'plan', k.plan, 'trial', s = 'trialing');
end; $$;
comment on function public.apple_sub_apply(uuid, text, text, text, text, text, timestamptz, boolean, int, text, timestamptz, int, text)
  is '061 : abonnement Apple, essai gratuit compris (2XP PK au premier paiement seulement)';

-- Rappels à envoyer maintenant : essais qui se terminent dans moins de 2 jours, non arrêtés, pas encore prévenus.
-- La date d'envoi est notée au moment où la ligne est donnée : jamais deux e-mails pour le même essai.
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
    returning p.user_id, p.period_end, p.plan, p.next_cents, p.next_currency
  )
  select coalesce(jsonb_agg(jsonb_build_object('user_id', x.user_id, 'email', a.email, 'pseudo', coalesce(f.pseudo, ''),
    'ends_at', x.period_end, 'plan', x.plan, 'cents', x.next_cents, 'cur', x.next_currency)), '[]'::jsonb) into r
  from upd x join auth.users a on a.id = x.user_id left join public.profiles f on f.id = x.user_id where a.email is not null;
  return r;
end; $$;
-- Envoi raté : l'e-mail repartira au passage suivant.
create or replace function public.trial_reminders_release(ids uuid[]) returns int
language plpgsql volatile security definer set search_path = '' as $$
declare n int;
begin
  update public.premium set trial_reminded_at = null where user_id = any(ids) and status = 'trialing';
  get diagnostics n = row_count; return n;
end; $$;

revoke all on function public.apple_sub_apply(uuid, text, text, text, text, text, timestamptz, boolean, int, text, timestamptz, int, text),
  public.trial_reminders_claim(int), public.trial_reminders_release(uuid[]) from public, anon, authenticated;
grant execute on function public.apple_sub_apply(uuid, text, text, text, text, text, timestamptz, boolean, int, text, timestamptz, int, text),
  public.trial_reminders_claim(int), public.trial_reminders_release(uuid[]) to service_role;

-- Passage automatique toutes les heures, de 7 h à 19 h UTC (8 h à 20 h l'hiver à Paris). La clé « anon » est publique
-- (déjà dans l'app) ; appeler la route plus souvent ne change rien : chaque essai n'est prévenu qu'une fois.
do $cron$
declare anon text := 'eyJ0eXAiOiJKV1QiLCJhbGciOiJIUzI1NiJ9.eyJpc3MiOiJzdXBhYmFzZSIsImlhdCI6MTc5Mzk1OTI2MCwiZXhwIjo0OTQ5NjMyODYwLCJyb2xlIjoiYW5vbiJ9.MHlBLPLkoVqE9-SnparqMbxnkG7cQpRngeSHC5HmZss';
begin
  begin create extension if not exists pg_net; exception when others then raise notice 'pg_net indisponible : %', sqlerrm; end;
  begin create extension if not exists pg_cron; exception when others then raise notice 'pg_cron indisponible : %', sqlerrm; end;
  if to_regnamespace('cron') is null or to_regnamespace('net') is null then
    raise notice 'Envoi automatique NON programmé (pg_cron ou pg_net absent) : la route « notify/trial » reste appelable à la main.';
    return;
  end if;
  perform cron.schedule('essai-rappel', '10 7-19 * * *', format($job$select net.http_post(
      url := 'https://api.dropicards.fr/functions/v1/notify/trial',
      headers := jsonb_build_object('Content-Type', 'application/json', 'apikey', %L, 'Authorization', 'Bearer ' || %L),
      body := '{}'::jsonb, timeout_milliseconds := 120000)$job$, anon, anon));
  raise notice 'Envoi automatique programmé : toutes les heures (tâche « essai-rappel »).';
end $cron$;

notify pgrst, 'reload schema';
