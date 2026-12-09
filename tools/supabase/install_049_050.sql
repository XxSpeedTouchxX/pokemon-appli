-- INSTALLATION EN UNE FOIS des scripts 049 et 050 (001 à 048 déjà installés le 2026-12-04).
-- 049 (2026-12-05) : alerte « Je la cherche » : tous les dresseurs à contacter dans la notification.
-- 050 (2026-12-09) : jeux à PK sans hasard (refus d'Apple) : Booster PK à 100 PK fixes, super booster de 300 PK tous
-- les 5 jours d'affilée, pile ou face remplacé par « Plus ou moins cher ? », nouveau jeu « Mémo des cartes »,
-- Safari éclair sans perte de PK.
-- Supabase Studio › SQL Editor › New query › colle TOUT ce fichier › Run. Puis colle 000_verifier.sql › Run : les lignes
-- 049 et 050 doivent être « oui ». Rejouable. Fichier fabriqué par tools/supabase/make_install_024.sh : ne pas le
-- modifier à la main.

-- ================= 049_alerte_cherche_tous.sql =================
-- 049 — Alerte « Je la cherche » avec tous les dresseurs à contacter (2026-12-05, porteur : « si un des utilisateurs met
-- cette carte dans sa vitrine, que ça prévienne directement celui qui l'a mise en favori grâce à une notif, et que sur la
-- notif il y ait la ou toutes les personnes qu'on peut contacter pour la carte »). Après 047. Rejouable (Studio › SQL
-- Editor › Run). Tests : tests/test_049.sql.
--   - La notification du téléphone nomme tous les dresseurs qui proposent la carte (pour trade ou à vendre) :
--     « Pikachu-ex est dispo chez Sacha, Léo et Max. Entre en contact pour l'échanger ou l'acheter. » (3 pseudos au plus,
--     puis « et N autres »). Un seul dresseur : « … est dans la vitrine de Sacha. … » (texte de 047).
--   - Une seule notification par carte : si plusieurs dresseurs la proposent en même temps, ils sont tous dans la même
--     notification ; une nouvelle notification pour la même carte au plus toutes les 6 heures (sinon elles s'empilent).
--   - Dans l'app, want_alerts_take() rend aussi, pour chaque carte, la liste des dresseurs qui la proposent (« sellers »).
--   - Le reste est celui de 047 (rien entre 22 h et 9 h, 6 notifications par jour au plus, case « Une carte que je
--     cherche est dispo », jamais pour soi-même ni pour un moins de 15 ans).

do $$ begin
  if to_regclass('public.want_alerts') is null then
    raise exception 'Installe d''abord 047_alerte_cherche.sql (fichier install_035_043_a_048.sql)';
  end if;
end $$;

-- 1. Dresseurs qui proposent la carte (visibles, en âge d'échanger, sauf moi), du plus récent au plus ancien.
create or replace function public._want_sellers(me uuid, cid text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', q.user_id, 'pseudo', q.pseudo) order by q.at desc), '[]'::jsonb) from (
    select x.user_id, p.pseudo, max(x.updated_at) as at from public.showcase x
    join public.profiles p on p.id = x.user_id and p.pseudo is not null
    where x.card_id = cid and (x.for_trade or x.for_sale) and x.user_id <> me
      and public._trade_visible(x.user_id) and public._trade_age_ok(x.user_id)
    group by x.user_id, p.pseudo) q;
$$;

-- 2. Texte de la notification : « est dans la vitrine de Sacha » ou « est dispo chez Sacha, Léo et 2 autres ».
create or replace function public._want_text(me uuid, cid text, nm text) returns text
language plpgsql stable security definer set search_path = '' as $$
declare l text[]; n int; who text;
begin
  select array_agg(e->>'pseudo' order by i) into l from jsonb_array_elements(public._want_sellers(me, cid)) with ordinality as t(e, i);
  n := coalesce(array_length(l, 1), 0);
  if n <= 1 then
    return nm || ' est dans la vitrine de ' || coalesce(l[1], 'un dresseur') || '. Entre en contact pour l’échanger ou l’acheter.';
  end if;
  if n <= 3 then who := array_to_string(l[1:n - 1], ', ') || ' et ' || l[n];
  else who := array_to_string(l[1:3], ', ') || ' et ' || (n - 3) || ' autre' || case when n - 3 > 1 then 's' else '' end;
  end if;
  return nm || ' est dispo chez ' || who || '. Entre en contact pour l’échanger ou l’acheter.';
end; $$;
revoke all on function public._want_sellers(uuid, text), public._want_text(uuid, text, text) from public, anon, authenticated;

-- 3. App : alertes pas encore vues (une par carte), avec tous les dresseurs qui la proposent, marquées vues.
create or replace function public.want_alerts_take() returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare uid uuid := auth.uid(); r jsonb;
begin
  if uid is null then raise exception 'Connecte-toi à ton compte Dropicards.' using errcode = '42501'; end if;
  with pick as (
    select a.id from public.want_alerts a
    where a.user_id = uid and a.seen_at is null and a.created_at > now() - interval '30 days'
      and exists (select 1 from public.showcase x where x.user_id = a.seller and x.card_id = a.card_id and (x.for_trade or x.for_sale))
    order by a.created_at desc limit 30
  ), upd as (
    update public.want_alerts a set seen_at = now() from pick where a.id = pick.id
    returning a.card_id, a.seller, a.created_at
  ), cards as (
    select distinct on (u.card_id) u.card_id, u.seller, u.created_at from upd u order by u.card_id, u.created_at desc
  )
  select coalesce(jsonb_agg(jsonb_build_object('card_id', c.card_id, 'at', c.created_at, 'seller', jsonb_build_object('id', c.seller, 'pseudo', p.pseudo),
      'sellers', public._want_sellers(uid, c.card_id)) order by c.created_at desc), '[]'::jsonb) into r
  from (select * from cards order by created_at desc limit 10) c left join public.profiles p on p.id = c.seller;
  return r;
end; $$;
revoke all on function public.want_alerts_take() from public, anon;
grant execute on function public.want_alerts_take() to authenticated;

-- 4. Notifications du téléphone : une par carte (la plus récente de ses alertes), tous les dresseurs dans le texte.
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
  ), wl as (
    -- 049 : une seule notification par carte (cycle « carte#dernière alerte »), pas plus d'une toutes les 6 heures.
    select x.uid, a.card_id, max(a.id) as last_id from x
      join public.want_alerts a on a.user_id = x.uid
      where x.wants_on and a.seen_at is null and a.created_at > now_at - interval '3 days'
      group by x.uid, a.card_id
  ), cand as (
    select wl.uid, 'want'::text as k, wl.card_id || '#' || wl.last_id as cyc, 0 as prio from wl
      where not exists (select 1 from public.push_sent ps where ps.user_id = wl.uid and ps.kind = 'want'
        and split_part(ps.cycle, '#', 1) = wl.card_id and ps.sent_at > now_at - interval '6 hours')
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
    select f.*, row_number() over (partition by f.uid order by f.prio, f.cyc) as rn,
      (select count(*) from public.push_sent ps where ps.user_id = f.uid and ps.kind <> 'test'
         and (ps.sent_at at time zone 'Europe/Paris')::date = today) as day_n
    from fresh f
  ), ins as (
    insert into public.push_sent (user_id, kind, cycle, sent_at)
    select c.uid, c.k, c.cyc, now_at from capped c where c.rn + c.day_n <= 6
    on conflict do nothing
    returning push_sent.user_id, push_sent.kind, push_sent.cycle
  ), wa as (
    select i.user_id, i.kind, i.cycle, a.card_id,
      case when i.kind = 'want' then public._want_text(i.user_id, a.card_id, coalesce(nullif(sc.card_name, ''), 'Une carte que tu cherches')) end as wtxt
    from ins i
    left join public.want_alerts a on i.kind = 'want' and a.id::text = split_part(i.cycle, '#', 2)
    left join lateral (select x.card_name from public.showcase x where x.card_id = a.card_id and x.card_name is not null order by x.updated_at desc limit 1) sc on true
  )
  select s.id, s.endpoint, s.p256dh, s.auth, i.user_id, i.kind,
    case i.kind when 'want' then 'Une carte que tu cherches est dispo !' when 'booster' then 'Booster PK prêt' when 'coin' then 'Pièce prête' when 'safari' then 'Safari éclair prêt'
      when 'pa' then 'PA dispo aujourd’hui' when 'away3' then 'Tes jeux t’attendent' else 'Ça fait une semaine !' end,
    case i.kind when 'want' then i.wtxt
      when 'booster' then 'Ton Booster PK gratuit peut être ouvert' when 'coin' then 'Tu peux relancer la pièce pour gagner des PK'
      when 'safari' then 'Tu peux rejouer au Safari éclair' when 'pa' then 'Tes points d’Aura t’attendent'
      when 'away3' then 'Booster PK, pièce et PA du jour sont prêts. Reviens les récupérer !'
      else 'Ta collection a peut-être pris de la valeur. Viens voir sur Dropicards.' end,
    case when i.kind = 'want' then './?cherche=' || i.card_id when i.kind in ('booster', 'coin', 'safari') then './#marche' else './' end
  from wa i join public.push_subs s on s.user_id = i.user_id
  limit greatest(1, max_rows);
end; $$;
revoke all on function public.push_due(timestamptz, int) from public, anon, authenticated;
grant execute on function public.push_due(timestamptz, int), public.want_alerts_take() to service_role;

notify pgrst, 'reload schema';

-- ================= 050_jeux_sans_hasard.sql =================
-- 050_jeux_sans_hasard.sql — Jeux à PK sans hasard (2026-12-09, porteur : refus d'Apple pour « jeux de hasard » ;
-- « on remplace tous les jeux de hasard », « partout »). À installer après 049 (un seul fichier : install_049_050.sql).
-- Rejouable (Studio › SQL Editor › Run).
--   1. Booster PK : toujours 100 PK (doublés pendant un 2XP PK), même délai selon le grade. Plus aucun tirage.
--   2. Super booster : 300 PK (doublés pendant un 2XP PK), gagné au 5ᵉ, 10ᵉ, 15ᵉ… jour d'affilée de PA du jour
--      récupérés (même série que la boîte offerte de 019). Gardé jusqu'à son ouverture (open_super_booster).
--   3. Pile ou face retiré : flip_coin refuse. À sa place, « Plus ou moins cher ? » (même place, même grade, même
--      délai, journal « coin » pour garder délais, notifications et compteurs) : 5 questions, +10 PK par bonne réponse
--      (0 à 50 PK, doublés pendant un 2XP PK). Le serveur n'a pas les cotes : il donne la graine des questions, le
--      téléphone les pose et envoie le nombre de bonnes réponses ; le serveur plafonne à 5, refuse une partie de moins
--      de 5 s ou de plus de 10 min, une seule fin par partie (défaut à confirmer).
--   4. « Mémo des cartes » : 12 cartes, 6 paires, ouvert à tous les grades, une partie au rythme du Booster PK.
--      Le serveur tire la place des paires et recompte les coups envoyés : 6 à 8 coups 60 PK, 9 à 11 coups 40 PK,
--      12 coups et plus 20 PK, partie pas finie 0 PK (doublés pendant un 2XP PK).
--   5. Safari éclair : on ne perd plus jamais de PK. Facile +2 / −1 (inchangé), Normal +3 / −1, Difficile +4 / −1
--      (vitesse inchangée : ×1, ×2, ×3) ; le total de la partie ne descend jamais sous 0 et rien n'est retiré du solde.
--      Gain maximal : 36, 54 et 72 PK (Difficile : 144 avant).
--   6. Notifications : « Plus ou moins cher ? prêt » à la place de « Pièce prête » (push_due de 049, textes seuls).
-- Le hasard ne décide plus d'aucun gain. Il reste seulement l'ordre des questions, la place des cartes du mémo et les
-- Pokémon du Safari, qui ne changent rien au gain possible. Le coffre mystère (019, 023) est inchangé : chances
-- affichées dans l'app (règle 3.1.1 d'Apple).

do $$ begin
  if to_regprocedure('public.open_gift_box(uuid)') is null or to_regprocedure('public.safari_start(uuid,integer)') is null
     or to_regprocedure('public._safari_free(uuid)') is null or to_regprocedure('public._want_text(uuid, text, text)') is null then
    raise exception 'Installe d''abord 019, 026, 027, 044 et 049 (install_049_050.sql contient 049)';
  end if;
end $$;

-- 0. Journal : deux nouveaux types de lignes.
alter table public.ledger drop constraint if exists ledger_kind_check;
alter table public.ledger add constraint ledger_kind_check check (kind in ('welcome', 'reprise', 'share', 'pa_day', 'booster', 'coin',
  'unlock', 'shop', 'admin', 'purchase', 'avatar', 'boost', 'mystery', 'scan_bonus', 'safari', 'super_booster', 'memo'));

-- 1. Booster PK : 100 PK fixes.
create or replace function public.open_booster(req uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare uid uuid := public._game_begin(); gr public.game_grades%rowtype; last timestamptz; won int := 100; m int; r jsonb;
begin
  r := public._game_replay(uid, req); if r is not null then return r; end if;
  select * into gr from public.game_grades where i = public._game_grade(uid);
  select max(at) into last from public.ledger where user_id = uid and kind = 'booster';
  if not public._game_free(uid) and last is not null and last + make_interval(hours => gr.booster_h) > now() then
    raise exception 'Booster pas encore prêt' using errcode = 'P0001';
  end if;
  m := case when public._pk_boost_on(uid) then 2 else 1 end;
  return public._game_move(uid, 'booster', won * m, 0, case when m = 2 then '2XP PK' end, req)
    || jsonb_build_object('won', won * m, 'base', won, 'boost', m = 2, 'next', now() + make_interval(hours => gr.booster_h));
end; $$;
revoke all on function public.open_booster(uuid) from public, anon;
grant execute on function public.open_booster(uuid) to authenticated;
comment on function public.open_booster(uuid) is '050 : Booster PK à 100 PK fixes';

-- 2. Super boosters gagnés (un par série de 5 jours), ouverts quand le joueur veut.
create table if not exists public.super_boosters (
  user_id uuid primary key references auth.users (id) on delete cascade,
  boxes int not null default 0 check (boxes >= 0),
  earned int not null default 0,
  updated_at timestamptz not null default now()
);
alter table public.super_boosters enable row level security;
drop policy if exists super_boosters_own on public.super_boosters;
create policy super_boosters_own on public.super_boosters for select to authenticated using (user_id = auth.uid());
revoke insert, update, delete on public.super_boosters from public, anon, authenticated;
grant select on public.super_boosters to authenticated;

-- PA du jour (remplace 019) : en plus, un super booster au 5ᵉ, 10ᵉ, 15ᵉ… jour d'affilée.
create or replace function public.claim_daily_pa(req uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare uid uuid := public._game_begin(); w public.wallets%rowtype; today date := public._game_today(); s int; run int; gain int; r jsonb;
  prem boolean; xp boolean; gift boolean; sup boolean;
begin
  r := public._game_replay(uid, req); if r is not null then return r; end if;
  select * into w from public.wallets where user_id = uid;
  if w.pa_day = today then raise exception 'PA du jour déjà récupérés' using errcode = 'P0001'; end if;
  s := case when w.pa_day = today - 1 then least(greatest(w.pa_streak, 0) + 1, 7)
    when w.pa_day = today - 2 then greatest(1, least(w.pa_streak, 3)) else 1 end;
  run := case when w.pa_day = today - 1 then greatest(w.pa_run, 1) + 1 else 1 end;
  gift := run % 7 = 0;
  sup := run % 5 = 0;
  prem := public._premium_on(uid);
  xp := public._pa_boost_on(uid);
  gain := (array[20, 30, 40, 50, 60, 70, 80])[s] * case when prem or xp then 2 else 1 end;
  update public.wallets set pa_day = today, pa_streak = s, pa_run = run where user_id = uid;
  if gift then
    insert into public.mystery_gifts (user_id, boxes) values (uid, 1)
    on conflict (user_id) do update set boxes = public.mystery_gifts.boxes + 1, updated_at = now();
  end if;
  if sup then
    insert into public.super_boosters (user_id, boxes, earned) values (uid, 1, 1)
    on conflict (user_id) do update set boxes = public.super_boosters.boxes + 1, earned = public.super_boosters.earned + 1, updated_at = now();
  end if;
  return public._game_move(uid, 'pa_day', 0, gain, 'J' || s || case when prem then ' · Premium ×2' when xp then ' · 2XP PA' else '' end
      || case when gift then ' · boîte offerte' else '' end || case when sup then ' · super booster' else '' end, req)
    || jsonb_build_object('gain', gain, 'streak', s, 'run', run, 'gift', gift, 'super', sup, 'premium', prem, 'xp_pa', xp);
end; $$;
revoke all on function public.claim_daily_pa(uuid) from public, anon;
grant execute on function public.claim_daily_pa(uuid) to authenticated;
comment on function public.claim_daily_pa(uuid) is '050 : super booster tous les 5 jours d''affilée';

-- Ouvrir un super booster : 300 PK fixes.
create or replace function public.open_super_booster(req uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare uid uuid := public._game_begin(); n int; m int; won int := 300; r jsonb;
begin
  r := public._game_replay(uid, req); if r is not null then return r; end if;
  update public.super_boosters sb set boxes = boxes - 1, updated_at = now() where sb.user_id = uid and sb.boxes > 0 returning boxes into n;
  if n is null then raise exception 'Pas de super booster à ouvrir : récupère tes PA 5 jours d''affilée' using errcode = 'P0001'; end if;
  m := case when public._pk_boost_on(uid) then 2 else 1 end;
  return public._game_move(uid, 'super_booster', won * m, 0, 'Super booster' || case when m = 2 then ' · 2XP PK' else '' end, req)
    || jsonb_build_object('won', won * m, 'base', won, 'boost', m = 2, 'left', n);
end; $$;
revoke all on function public.open_super_booster(uuid) from public, anon;
grant execute on function public.open_super_booster(uuid) to authenticated;

-- 3. Pile ou face retiré.
create or replace function public.flip_coin(req uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
begin
  raise exception 'Pile ou face est retiré : joue à « Plus ou moins cher ? »' using errcode = 'P0001';
end; $$;
revoke all on function public.flip_coin(uuid) from public, anon;
grant execute on function public.flip_coin(uuid) to authenticated;

-- « Plus ou moins cher ? »
create table if not exists public.quiz_rounds (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  req uuid not null,
  seed int not null,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  good int, won int,
  unique (user_id, req)
);
alter table public.quiz_rounds enable row level security;
revoke all on public.quiz_rounds from public, anon, authenticated;

create or replace function public.quiz_start(req uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare uid uuid := public._game_begin(); gr public.game_grades%rowtype; last timestamptz; old public.quiz_rounds%rowtype; rid uuid; sd int;
begin
  select * into old from public.quiz_rounds q where q.user_id = uid and q.req = quiz_start.req;
  if found then return jsonb_build_object('round', old.id, 'seed', old.seed, 'n', 5, 'server_now', now()); end if;
  select * into gr from public.game_grades where i = public._game_grade(uid);
  if coalesce(gr.coin_h, 0) = 0 then raise exception '« Plus ou moins cher ? » s’ouvre au grade Chasseur' using errcode = 'P0001'; end if;
  select max(at) into last from public.ledger where user_id = uid and kind = 'coin';
  if not public._game_free(uid) and last is not null and last + make_interval(hours => gr.coin_h) > now() then
    raise exception 'Plus ou moins cher pas encore prêt' using errcode = 'P0001';
  end if;
  sd := 1 + floor(public._game_rand() * 2000000000)::int;
  delete from public.quiz_rounds q where q.user_id = uid and q.finished_at is null;
  insert into public.quiz_rounds (user_id, req, seed) values (uid, quiz_start.req, sd) returning id into rid;
  return jsonb_build_object('round', rid, 'seed', sd, 'n', 5, 'server_now', now());
end; $$;
revoke all on function public.quiz_start(uuid) from public, anon;
grant execute on function public.quiz_start(uuid) to authenticated;

create or replace function public.quiz_finish(round uuid, good int, req uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare uid uuid := public._game_begin(); r jsonb; q public.quiz_rounds%rowtype; g int; w int; m int; gr public.game_grades%rowtype;
begin
  r := public._game_replay(uid, req); if r is not null then return r; end if;
  select * into q from public.quiz_rounds x where x.id = round and x.user_id = uid for update;
  if not found or q.finished_at is not null then raise exception 'Partie introuvable ou déjà finie' using errcode = 'P0001'; end if;
  if now() < q.started_at + interval '5 seconds' then raise exception 'Partie pas encore finie' using errcode = 'P0001'; end if;
  if now() > q.started_at + interval '10 minutes' then raise exception 'Partie expirée : relance-la' using errcode = 'P0001'; end if;
  g := least(5, greatest(0, coalesce(good, 0)));
  m := case when g > 0 and public._pk_boost_on(uid) then 2 else 1 end;
  w := 10 * g * m;
  update public.quiz_rounds x set finished_at = now(), good = g, won = w where x.id = q.id;
  select * into gr from public.game_grades where i = public._game_grade(uid);
  return public._game_move(uid, 'coin', w, 0, 'Plus ou moins cher ' || g || '/5' || case when m = 2 then ' · 2XP PK' else '' end, req)
    || jsonb_build_object('won', w, 'base', w / m, 'boost', m = 2, 'good', g, 'next', now() + make_interval(hours => greatest(gr.coin_h, 4)));
end; $$;
revoke all on function public.quiz_finish(uuid, int, uuid) from public, anon;
grant execute on function public.quiz_finish(uuid, int, uuid) to authenticated;

-- 4. « Mémo des cartes ».
create table if not exists public.memo_rounds (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  req uuid not null,
  layout int[] not null,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  moves int, won int,
  unique (user_id, req)
);
alter table public.memo_rounds enable row level security;
revoke all on public.memo_rounds from public, anon, authenticated;

create or replace function public.memo_start(req uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare uid uuid := public._game_begin(); gr public.game_grades%rowtype; last timestamptz; old public.memo_rounds%rowtype; rid uuid; lay int[];
begin
  select * into old from public.memo_rounds x where x.user_id = uid and x.req = memo_start.req;
  if found then return jsonb_build_object('round', old.id, 'layout', to_jsonb(old.layout), 'server_now', now()); end if;
  select * into gr from public.game_grades where i = public._game_grade(uid);
  select max(at) into last from public.ledger where user_id = uid and kind = 'memo';
  if not public._game_free(uid) and last is not null and last + make_interval(hours => gr.booster_h) > now() then
    raise exception 'Mémo pas encore prêt' using errcode = 'P0001';
  end if;
  select array_agg(p order by k) into lay from (select g % 6 as p, public._game_rand() as k from generate_series(0, 11) g) t;
  delete from public.memo_rounds x where x.user_id = uid and x.finished_at is null;
  insert into public.memo_rounds (user_id, req, layout) values (uid, memo_start.req, lay) returning id into rid;
  return jsonb_build_object('round', rid, 'layout', to_jsonb(lay), 'server_now', now());
end; $$;
revoke all on function public.memo_start(uuid) from public, anon;
grant execute on function public.memo_start(uuid) to authenticated;

-- Gain selon les coups (une paire de cartes retournées = un coup).
create or replace function public._memo_gain(moves int) returns int
language sql immutable set search_path = '' as $$
  select case when moves <= 8 then 60 when moves <= 11 then 40 else 20 end;
$$;
revoke all on function public._memo_gain(int) from public, anon, authenticated;

create or replace function public.memo_finish(round uuid, flips int[], req uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare uid uuid := public._game_begin(); r jsonb; x public.memo_rounds%rowtype; done boolean[] := array_fill(false, array[12]);
  n int; k int; a int; b int; mv int := 0; found_n int := 0; w int := 0; m int; gr public.game_grades%rowtype;
begin
  r := public._game_replay(uid, req); if r is not null then return r; end if;
  select * into x from public.memo_rounds t where t.id = round and t.user_id = uid for update;
  if not found or x.finished_at is not null then raise exception 'Partie introuvable ou déjà finie' using errcode = 'P0001'; end if;
  if now() < x.started_at + interval '6 seconds' then raise exception 'Partie pas encore finie' using errcode = 'P0001'; end if;
  if now() > x.started_at + interval '10 minutes' then raise exception 'Partie expirée : relance-la' using errcode = 'P0001'; end if;
  n := coalesce(array_length(flips, 1), 0);
  if n > 120 then raise exception 'Trop de coups' using errcode = 'P0001'; end if;
  k := 1;
  while k + 1 <= n loop
    a := flips[k]; b := flips[k + 1];
    if a is null or b is null or a not between 0 and 11 or b not between 0 and 11 or a = b or done[a + 1] or done[b + 1] then
      raise exception 'Coup impossible' using errcode = 'P0001';
    end if;
    mv := mv + 1;
    if x.layout[a + 1] = x.layout[b + 1] then done[a + 1] := true; done[b + 1] := true; found_n := found_n + 1; end if;
    k := k + 2;
  end loop;
  if found_n = 6 then w := public._memo_gain(mv); end if;
  m := case when w > 0 and public._pk_boost_on(uid) then 2 else 1 end;
  w := w * m;
  update public.memo_rounds t set finished_at = now(), moves = mv, won = w where t.id = x.id;
  select * into gr from public.game_grades where i = public._game_grade(uid);
  return public._game_move(uid, 'memo', w, 0, 'Mémo ' || found_n || '/6 en ' || mv || ' coups' || case when m = 2 then ' · 2XP PK' else '' end, req)
    || jsonb_build_object('won', w, 'base', w / m, 'boost', m = 2, 'moves', mv, 'pairs', found_n, 'next', now() + make_interval(hours => gr.booster_h));
end; $$;
revoke all on function public.memo_finish(uuid, int[], uuid) from public, anon;
grant execute on function public.memo_finish(uuid, int[], uuid) to authenticated;

-- État des nouveaux jeux (lu par l'app en plus de game_state).
create or replace function public.skill_state() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := auth.uid(); gr public.game_grades%rowtype; free boolean;
begin
  if uid is null then raise exception 'Connexion requise' using errcode = '28000'; end if;
  free := public._game_free(uid);
  select * into gr from public.game_grades where i = public._game_grade(uid);
  return jsonb_build_object(
    'super_boosters', coalesce((select boxes from public.super_boosters where user_id = uid), 0),
    'memo_last', case when not free then (select max(at) from public.ledger where user_id = uid and kind = 'memo') end,
    'memo_h', gr.booster_h,
    'quiz_last', case when not free then (select max(at) from public.ledger where user_id = uid and kind = 'coin') end,
    'quiz_h', gr.coin_h,
    'run', coalesce((select pa_run from public.wallets where user_id = uid), 0),
    'pa_day', (select pa_day from public.wallets where user_id = uid),
    'today', public._game_today());
end; $$;
revoke all on function public.skill_state() from public, anon;
grant execute on function public.skill_state() to authenticated;
comment on function public.skill_state() is '050 : jeux sans hasard';

-- 5. Safari éclair sans perte.
create or replace function public._safari_pts(lvl int) returns int[]
language sql immutable set search_path = '' as $$
  select case lvl when 2 then array[3, 1, 2] when 3 then array[4, 1, 3] else array[2, 1, 1] end;
$$;
revoke all on function public._safari_pts(int) from public, anon, authenticated;

create or replace function public.safari_finish(round uuid, hits int[], req uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare uid uuid := public._game_begin(); r jsonb; rd public.safari_rounds%rowtype; g int; b int; w int; m int;
  pts int[]; gr public.game_grades%rowtype;
begin
  r := public._game_replay(uid, req); if r is not null then return r; end if;
  select * into rd from public.safari_rounds sr where sr.id = round and sr.user_id = uid for update;
  if not found or rd.finished_at is not null then raise exception 'Partie introuvable ou déjà finie' using errcode = 'P0001'; end if;
  if now() < rd.started_at + interval '18 seconds' then raise exception 'Partie pas encore finie' using errcode = 'P0001'; end if;
  if now() > rd.started_at + interval '10 minutes' then raise exception 'Partie expirée : relance-la' using errcode = 'P0001'; end if;
  select count(*) filter (where (e->>'ok')::boolean), count(*) filter (where not (e->>'ok')::boolean) into g, b
  from jsonb_array_elements(rd.spawns) e
  where (e->>'i')::int in (select distinct h from unnest(coalesce(hits, '{}'::int[])) h where h between 0 and 35);
  pts := public._safari_pts(rd.lvl);
  w := greatest(0, pts[1] * g - pts[2] * b);   -- 050 : jamais de perte, à tous les niveaux
  m := case when w > 0 and public._pk_boost_on(uid) then 2 else 1 end;
  w := w * m;
  update public.safari_rounds sr set finished_at = now(), good = g, bad = b, won = w where sr.id = rd.id;
  select * into gr from public.game_grades where i = public._game_grade(uid);
  return public._game_move(uid, 'safari', w, 0, rd.kind || ' ' || g || '/' || b || ' · niveau ' || rd.lvl || case when m = 2 then ' · 2XP PK' else '' end, req)
    || jsonb_build_object('won', w, 'base', w / m, 'boost', m = 2, 'good', g, 'bad', b, 'kind', rd.kind, 'lvl', rd.lvl,
                          'raw', pts[1] * g - pts[2] * b, 'next', case when public._safari_free(uid) then now() else now() + make_interval(hours => gr.safari_h) end);
end; $$;
revoke all on function public.safari_finish(uuid, int[], uuid) from public, anon;
grant execute on function public.safari_finish(uuid, int[], uuid) to authenticated;
comment on function public.safari_finish(uuid, int[], uuid) is '050 : Safari sans perte';

-- 6. Notifications (remplace 049, textes seuls) : « Plus ou moins cher ? » à la place de la pièce.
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
  ), wl as (
    -- 049 : une seule notification par carte (cycle « carte#dernière alerte »), pas plus d'une toutes les 6 heures.
    select x.uid, a.card_id, max(a.id) as last_id from x
      join public.want_alerts a on a.user_id = x.uid
      where x.wants_on and a.seen_at is null and a.created_at > now_at - interval '3 days'
      group by x.uid, a.card_id
  ), cand as (
    select wl.uid, 'want'::text as k, wl.card_id || '#' || wl.last_id as cyc, 0 as prio from wl
      where not exists (select 1 from public.push_sent ps where ps.user_id = wl.uid and ps.kind = 'want'
        and split_part(ps.cycle, '#', 1) = wl.card_id and ps.sent_at > now_at - interval '6 hours')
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
    select f.*, row_number() over (partition by f.uid order by f.prio, f.cyc) as rn,
      (select count(*) from public.push_sent ps where ps.user_id = f.uid and ps.kind <> 'test'
         and (ps.sent_at at time zone 'Europe/Paris')::date = today) as day_n
    from fresh f
  ), ins as (
    insert into public.push_sent (user_id, kind, cycle, sent_at)
    select c.uid, c.k, c.cyc, now_at from capped c where c.rn + c.day_n <= 6
    on conflict do nothing
    returning push_sent.user_id, push_sent.kind, push_sent.cycle
  ), wa as (
    select i.user_id, i.kind, i.cycle, a.card_id,
      case when i.kind = 'want' then public._want_text(i.user_id, a.card_id, coalesce(nullif(sc.card_name, ''), 'Une carte que tu cherches')) end as wtxt
    from ins i
    left join public.want_alerts a on i.kind = 'want' and a.id::text = split_part(i.cycle, '#', 2)
    left join lateral (select x.card_name from public.showcase x where x.card_id = a.card_id and x.card_name is not null order by x.updated_at desc limit 1) sc on true
  )
  select s.id, s.endpoint, s.p256dh, s.auth, i.user_id, i.kind,
    case i.kind when 'want' then 'Une carte que tu cherches est dispo !' when 'booster' then 'Booster PK prêt' when 'coin' then 'Plus ou moins cher ? prêt' when 'safari' then 'Safari éclair prêt'
      when 'pa' then 'PA dispo aujourd’hui' when 'away3' then 'Tes jeux t’attendent' else 'Ça fait une semaine !' end,
    case i.kind when 'want' then i.wtxt
      when 'booster' then 'Ton Booster PK gratuit peut être ouvert' when 'coin' then 'Tu peux rejouer à « Plus ou moins cher ? » pour gagner des PK'
      when 'safari' then 'Tu peux rejouer au Safari éclair' when 'pa' then 'Tes points d’Aura t’attendent'
      when 'away3' then 'Booster PK, jeux et PA du jour sont prêts. Reviens les récupérer !'
      else 'Ta collection a peut-être pris de la valeur. Viens voir sur Dropicards.' end,
    case when i.kind = 'want' then './?cherche=' || i.card_id when i.kind in ('booster', 'coin', 'safari') then './#marche' else './' end
  from wa i join public.push_subs s on s.user_id = i.user_id
  limit greatest(1, max_rows);
end; $$;
revoke all on function public.push_due(timestamptz, int) from public, anon, authenticated;
grant execute on function public.push_due(timestamptz, int), public.want_alerts_take() to service_role;

notify pgrst, 'reload schema';

-- Fin : l'API de Supabase relit la liste des fonctions.
notify pgrst, 'reload schema';
