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
