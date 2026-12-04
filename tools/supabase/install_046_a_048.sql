-- INSTALLATION des scripts 046, 047 et 048 seuls (2026-12-04) : à utiliser si 035 et 043 à 045 sont déjà « oui ».
-- 046 : Ma ligue, nouvelle grille des lots de la saison. 047 : alerte « Je la cherche ». 048 : paiements Apple (docs/50).
-- Supabase Studio › SQL Editor › New query › colle TOUT ce fichier › Run. Rejouable.

-- ================= 046_lots_saison.sql =================
-- 046 — Lots de la saison, nouvelle grille (2026-12-03, porteur).
-- 1ʳᵉ place : 3 boosters Règne Delta ; 2ᵉ : 1 booster Règne Delta + 1 mois de DropiPass ; 3ᵉ : 1 mois de DropiPass ;
-- 4ᵉ et 5ᵉ : 1 ticket Or offert ; 6ᵉ et 7ᵉ : 1 ticket Argent offert ; 8ᵉ à 10ᵉ : 1 ticket Bronze offert.
-- La saison ne commence qu'à 100 dresseurs inscrits : le seuil de 50 joueurs classés (028) est retiré.
-- Seule la liste des gagnants pour Studio change (aucune donnée touchée). Rejouable.
--   select * from public.season_winners(1);
create or replace function public.season_winners(season int) returns table (rang int, pseudo text, email text, pl bigint, lot text)
language sql stable security definer set search_path = '' as $$
  with sc as (select * from public._pl_scores(greatest(season, 1)) where pl > 0),
       rk as (select sc.user_id, sc.pl, (rank() over (order by sc.pl desc, sc.last_at asc nulls last))::int as r from sc)
  select rk.r, p.pseudo, u.email::text, rk.pl,
         case when rk.r = 1 then '3 boosters Règne Delta'
              when rk.r = 2 then '1 booster Règne Delta + 1 mois de DropiPass'
              when rk.r = 3 then '1 mois de DropiPass'
              when rk.r <= 5 then '1 ticket Or offert'
              when rk.r <= 7 then '1 ticket Argent offert'
              else '1 ticket Bronze offert' end
  from rk join public.profiles p on p.id = rk.user_id join auth.users u on u.id = rk.user_id
  where rk.r <= 10 order by rk.r, p.pseudo;
$$;
revoke all on function public.season_winners(int) from public, anon, authenticated;

-- ================= 047_alerte_cherche.sql =================
-- 047 — Alerte « Je la cherche » (2026-12-04, porteur : « lorsqu'un utilisateur, dans toute l'appli Dropicards, met
-- cette carte dans sa vitrine, que ça envoie directement une notif à l'utilisateur qui cherche sa carte pour l'avertir
-- et lui dire qu'il peut entrer en contact pour s'échanger ou se vendre la carte »). Après 033 (vitrine) et 036
-- (notifications). Rejouable (Studio › SQL Editor › Run). Tests : tests/test_047.sql.
--   - want_alerts : une alerte par joueur qui cherche la carte, par carte et par dresseur qui la propose. Elle naît quand
--     une carte passe « Pour trade » ou « À vendre » dans une vitrine (déclencheur sur showcase) ; jamais pour soi-même,
--     ni pour un compte suspendu, sans pseudo ou de moins de 15 ans ; la même carte du même dresseur ne réveille une
--     alerte qu'après 30 jours.
--   - Notification du téléphone (push_due, fonction « push » inchangée) : « Une carte que tu cherches est dispo ! »,
--     « Pikachu-ex est dans la vitrine de Sacha. Entre en contact pour l'échanger ou l'acheter. », dans les 3 jours,
--     avec les règles de 036 (rien entre 22 h et 9 h, 6 par jour au plus, avant les jeux). Un appui ouvre Le coin des
--     dresseurs › Ma vitrine sur les propositions de cette carte (?cherche=<carte>).
--   - Dans l'app : want_alerts_take() rend les alertes pas encore vues (bandeau à l'ouverture) et les marque vues.
--   - Case « Une carte que je cherche est dispo » dans Mon profil › Notifications (push_prefs.wants, cochée par défaut).
--   - Le nom de la carte vient de l'app (showcase.card_name, envoyé avec la vitrine).

do $$ begin
  if to_regclass('public.showcase') is null or to_regclass('public.wants') is null then
    raise exception 'Installe d''abord 033_vitrine.sql (fichier install_024_a_034.sql)';
  end if;
  if to_regclass('public.push_sent') is null then
    raise exception 'Installe d''abord 036_notifications_push.sql (docs/46)';
  end if;
end $$;

-- 1. Nom de la carte (pour le texte de la notification) et case des notifications.
alter table public.showcase add column if not exists card_name text;
alter table public.showcase drop constraint if exists showcase_card_name_len;
alter table public.showcase add constraint showcase_card_name_len check (card_name is null or char_length(card_name) <= 80);
alter table public.push_prefs add column if not exists wants boolean not null default true;
alter table public.push_sent drop constraint if exists push_sent_kind_check;
alter table public.push_sent add constraint push_sent_kind_check check (kind in ('booster', 'coin', 'safari', 'pa', 'away3', 'away7', 'test', 'want'));

-- 2. Alertes.
create table if not exists public.want_alerts (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  card_id text not null check (card_id ~ '^[A-Za-z0-9._-]{1,60}$'),
  seller uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  seen_at timestamptz,
  unique (user_id, card_id, seller)
);
create index if not exists want_alerts_user on public.want_alerts (user_id, created_at desc);
alter table public.want_alerts enable row level security;
revoke all on public.want_alerts from anon, authenticated;

-- 3. Déclencheur : une carte qui devient « Pour trade » ou « À vendre » (ou qui change de carte en le restant).
create or replace function public._showcase_want_alert() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not (new.for_trade or new.for_sale) then return new; end if;
  if tg_op = 'UPDATE' and (old.for_trade or old.for_sale) and old.card_id = new.card_id then return new; end if;
  insert into public.want_alerts as a (user_id, card_id, seller)
  select w.user_id, new.card_id, new.user_id from public.wants w
  where w.card_id = new.card_id and w.user_id <> new.user_id
    and public._trade_visible(w.user_id) and public._trade_age_ok(w.user_id)
  on conflict (user_id, card_id, seller) do update set created_at = now(), seen_at = null
    where a.created_at < now() - interval '30 days';
  return new;
end; $$;
revoke all on function public._showcase_want_alert() from public, anon, authenticated;
drop trigger if exists showcase_want_alert on public.showcase;
create trigger showcase_want_alert after insert or update of for_trade, for_sale, card_id on public.showcase
  for each row execute function public._showcase_want_alert();

-- 4. App : alertes pas encore vues (les 10 dernières, des 30 derniers jours), marquées vues.
create or replace function public.want_alerts_take() returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare uid uuid := auth.uid(); r jsonb;
begin
  if uid is null then raise exception 'Connecte-toi à ton compte Dropicards.' using errcode = '42501'; end if;
  with pick as (
    select a.id from public.want_alerts a
    where a.user_id = uid and a.seen_at is null and a.created_at > now() - interval '30 days'
      and exists (select 1 from public.showcase x where x.user_id = a.seller and x.card_id = a.card_id and (x.for_trade or x.for_sale))
    order by a.created_at desc limit 10
  ), upd as (
    update public.want_alerts a set seen_at = now() from pick where a.id = pick.id
    returning a.card_id, a.seller, a.created_at
  )
  select coalesce(jsonb_agg(jsonb_build_object('card_id', u.card_id, 'at', u.created_at, 'seller', jsonb_build_object('id', u.seller, 'pseudo', p.pseudo))
    order by u.created_at desc), '[]'::jsonb) into r
  from upd u left join public.profiles p on p.id = u.seller;
  return r;
end; $$;
revoke all on function public.want_alerts_take() from public, anon;
grant execute on function public.want_alerts_take() to authenticated;

-- 5. Vitrine : le nom de la carte est gardé (texte de la notification). Le reste est celui de 033.
create or replace function public.showcase_set(items jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare uid uuid := auth.uid(); n int; it jsonb; i int := 0; refs text[] := '{}'; tr boolean; sl boolean; pc int;
begin
  if uid is null then raise exception 'Connecte-toi à ton compte Dropicards.' using errcode = '42501'; end if;
  if not public._trade_visible(uid) then raise exception 'Compte suspendu ou sans pseudo.' using errcode = '42501'; end if;
  if items is null or jsonb_typeof(items) <> 'array' then raise exception 'Vitrine illisible.' using errcode = 'P0001'; end if;
  n := jsonb_array_length(items);
  if n > 30 then raise exception 'Ta vitrine peut montrer 30 cartes au plus.' using errcode = 'P0001'; end if;
  perform pg_advisory_xact_lock(hashtext('showcase:' || uid::text));
  for it in select value from jsonb_array_elements(items) loop
    i := i + 1;
    tr := coalesce((it->>'trade')::boolean, false); sl := coalesce((it->>'sale')::boolean, false);
    if (tr or sl) and not public._trade_age_ok(uid) then raise exception 'Les échanges sont ouverts à partir de 15 ans.' using errcode = 'P0001'; end if;
    if sl and not exists (select 1 from public.trade_adult where user_id = uid) then
      raise exception 'Confirme d''abord avoir 18 ans ou plus pour vendre une carte.' using errcode = 'P0001';
    end if;
    pc := case when sl then round(coalesce((it->>'price')::numeric, 0) * 100)::int else null end;
    if sl and (pc is null or pc < 100 or pc > 10000000) then raise exception 'Prix de vente : de 1 € à 100 000 €.' using errcode = 'P0001'; end if;
    if coalesce(it->>'ref', '') = '' or (it->>'ref') = any (refs) then raise exception 'Vitrine illisible.' using errcode = 'P0001'; end if;
    refs := refs || (it->>'ref');
    insert into public.showcase (user_id, ref, card_id, card_name, lang, cond, grade, for_trade, for_sale, price_cents, pos, updated_at)
    values (uid, it->>'ref', it->>'card_id', left(nullif(btrim(coalesce(it->>'name', '')), ''), 80), upper(coalesce(nullif(it->>'lang', ''), 'FR')), coalesce(nullif(it->>'cond', ''), 'NM'),
            nullif(it->>'grade', ''), tr, sl, pc, i, now())
    on conflict (user_id, ref) do update set card_id = excluded.card_id, card_name = coalesce(excluded.card_name, public.showcase.card_name), lang = excluded.lang, cond = excluded.cond, grade = excluded.grade,
      for_trade = excluded.for_trade, for_sale = excluded.for_sale, price_cents = excluded.price_cents, pos = excluded.pos, updated_at = now(),
      deal = case when coalesce((it->>'deal_off')::boolean, false) then false else public.showcase.deal end;
  end loop;
  delete from public.showcase where user_id = uid and not (ref = any (refs));
  return jsonb_build_object('ok', true, 'n', n);
exception when check_violation then
  raise exception 'Une carte de la vitrine est illisible.' using errcode = 'P0001';
end; $$;
revoke all on function public.showcase_set(jsonb) from public, anon;
grant execute on function public.showcase_set(jsonb) to authenticated;

-- 6. Case « Une carte que je cherche est dispo » (wants), en plus de celles de 036.
create or replace function public.push_prefs_set(prefs jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'Connexion requise' using errcode = '28000'; end if;
  if prefs is null or jsonb_typeof(prefs) <> 'object' then raise exception 'Réglages invalides' using errcode = '22023'; end if;
  insert into public.push_prefs (user_id) values (uid) on conflict do nothing;
  update public.push_prefs p set
    pa = case when jsonb_typeof(prefs -> 'pa') = 'boolean' then (prefs ->> 'pa')::boolean else p.pa end,
    booster = case when jsonb_typeof(prefs -> 'booster') = 'boolean' then (prefs ->> 'booster')::boolean else p.booster end,
    coin = case when jsonb_typeof(prefs -> 'coin') = 'boolean' then (prefs ->> 'coin')::boolean else p.coin end,
    safari = case when jsonb_typeof(prefs -> 'safari') = 'boolean' then (prefs ->> 'safari')::boolean else p.safari end,
    alerts = case when jsonb_typeof(prefs -> 'alerts') = 'boolean' then (prefs ->> 'alerts')::boolean else p.alerts end,
    wants = case when jsonb_typeof(prefs -> 'wants') = 'boolean' then (prefs ->> 'wants')::boolean else p.wants end,
    updated_at = now()
  where p.user_id = uid;
  return (select to_jsonb(p) - 'user_id' - 'updated_at' from public.push_prefs p where p.user_id = uid);
end; $$;

-- 7. Rappels : l'alerte « Je la cherche » passe avant les jeux.
create or replace function public.push_due(now_at timestamptz default now(), max_rows int default 2000)
returns table (sub_id bigint, endpoint text, p256dh text, auth text, user_id uuid, kind text, title text, body text, url text)
language plpgsql security definer set search_path = '' as $$
declare loc timestamp := now_at at time zone 'Europe/Paris'; h int := extract(hour from loc)::int; today date := loc::date;
begin
  if h < 9 or h >= 22 then return; end if;  -- heures calmes
  return query
  with users as (
    select distinct s.user_id as uid from public.push_subs s
    join public.profiles p on p.id = s.user_id and p.status = 'active'
  ), x as (
    select u.uid, coalesce(pp.pa, true) as pa_on, coalesce(pp.booster, true) as booster_on, coalesce(pp.coin, true) as coin_on,
      coalesce(pp.safari, true) as safari_on, coalesce(pp.wants, true) as wants_on, gr.booster_h, gr.coin_h, gr.safari_h,
      public._game_free(u.uid) as free, public._safari_free(u.uid) as sfree,
      (select max(l.at) from public.ledger l where l.user_id = u.uid and l.kind = 'booster') as b_last,
      (select max(l.at) from public.ledger l where l.user_id = u.uid and l.kind = 'coin') as c_last,
      (select max(l.at) from public.ledger l where l.user_id = u.uid and l.kind = 'safari') as s_last,
      w.pa_day,
      coalesce((select max(a.last_at) from public.app_time a where a.user_id = u.uid), au.created_at, now_at) as seen
    from users u
    join auth.users au on au.id = u.uid
    left join public.push_prefs pp on pp.user_id = u.uid
    left join public.wallets w on w.user_id = u.uid
    left join public.game_grades gr on gr.i = public._game_grade(u.uid)
  ), cand as (
    -- 047 : une carte de ma liste « Je cherche » vient d'arriver dans une vitrine (une notification par carte et par
    -- dresseur, dans les 3 jours ; jamais si je l'ai déjà vue dans l'app).
    select x.uid, 'want'::text as k, a.id::text as cyc, 0 as prio from x
      join public.want_alerts a on a.user_id = x.uid
      where x.wants_on and a.seen_at is null and a.created_at > now_at - interval '3 days'
    union all
    select x.uid, 'booster'::text, x.b_last::text, 1 from x
      where x.booster_on and not x.free and x.b_last is not null and coalesce(x.booster_h, 0) > 0
        and x.b_last + make_interval(hours => x.booster_h) <= now_at
    union all
    select x.uid, 'coin', x.c_last::text, 2 from x
      where x.coin_on and not x.free and x.c_last is not null and coalesce(x.coin_h, 0) > 0
        and x.c_last + make_interval(hours => x.coin_h) <= now_at
    union all
    select x.uid, 'safari', x.s_last::text, 3 from x
      where x.safari_on and not x.sfree and x.s_last is not null and coalesce(x.safari_h, 0) > 0
        and x.s_last + make_interval(hours => x.safari_h) <= now_at
    union all
    select x.uid, 'pa', today::text, 4 from x
      where x.pa_on and h >= 10 and x.pa_day is distinct from today and x.seen > now_at - interval '72 hours'
    union all
    select x.uid, 'away3', x.seen::text, 5 from x
      where h between 17 and 19 and x.seen <= now_at - interval '72 hours' and x.seen > now_at - interval '7 days'
    union all
    select x.uid, 'away7', x.seen::text, 6 from x
      where h between 17 and 19 and x.seen <= now_at - interval '7 days' and x.seen > now_at - interval '30 days'
  ), fresh as (
    select c.* from cand c
    where not exists (select 1 from public.push_sent ps where ps.user_id = c.uid and ps.kind = c.k and ps.cycle = c.cyc)
  ), capped as (
    select f.*, row_number() over (partition by f.uid order by f.prio) as rn,
      (select count(*) from public.push_sent ps where ps.user_id = f.uid and ps.kind <> 'test'
         and (ps.sent_at at time zone 'Europe/Paris')::date = today) as day_n
    from fresh f
  ), ins as (
    insert into public.push_sent (user_id, kind, cycle, sent_at)
    select c.uid, c.k, c.cyc, now_at from capped c where c.rn + c.day_n <= 6
    on conflict do nothing
    returning push_sent.user_id, push_sent.kind, push_sent.cycle
  ), wa as (
    select i.user_id, i.kind, i.cycle, a.card_id, coalesce(nullif(sc.card_name, ''), 'Une carte que tu cherches') as nm, coalesce(p.pseudo, 'Un dresseur') as who
    from ins i
    left join public.want_alerts a on i.kind = 'want' and a.id::text = i.cycle
    left join lateral (select x.card_name from public.showcase x where x.user_id = a.seller and x.card_id = a.card_id order by x.updated_at desc limit 1) sc on true
    left join public.profiles p on p.id = a.seller
  )
  select s.id, s.endpoint, s.p256dh, s.auth, i.user_id, i.kind,
    case i.kind when 'want' then 'Une carte que tu cherches est dispo !' when 'booster' then 'Booster PK prêt' when 'coin' then 'Pièce prête' when 'safari' then 'Safari éclair prêt'
      when 'pa' then 'PA dispo aujourd’hui' when 'away3' then 'Tes jeux t’attendent' else 'Ça fait une semaine !' end,
    case i.kind when 'want' then i.nm || ' est dans la vitrine de ' || i.who || '. Entre en contact pour l’échanger ou l’acheter.'
      when 'booster' then 'Ton Booster PK gratuit peut être ouvert' when 'coin' then 'Tu peux relancer la pièce pour gagner des PK'
      when 'safari' then 'Tu peux rejouer au Safari éclair' when 'pa' then 'Tes points d’Aura t’attendent'
      when 'away3' then 'Booster PK, pièce et PA du jour sont prêts. Reviens les récupérer !'
      else 'Ta collection a peut-être pris de la valeur. Viens voir sur Dropicards.' end,
    case when i.kind = 'want' then './?cherche=' || i.card_id when i.kind in ('booster', 'coin', 'safari') then './#marche' else './' end
  from wa i join public.push_subs s on s.user_id = i.user_id
  limit greatest(1, max_rows);
end; $$;
revoke all on function public.push_due(timestamptz, int), public.push_prefs_set(jsonb) from public, anon, authenticated;
grant execute on function public.push_prefs_set(jsonb) to authenticated;
grant execute on function public.push_due(timestamptz, int), public.want_alerts_take() to service_role;

notify pgrst, 'reload schema';

-- ================= 048_paiements_apple.sql =================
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

-- Fin : l'API de Supabase relit la liste des fonctions.
notify pgrst, 'reload schema';
