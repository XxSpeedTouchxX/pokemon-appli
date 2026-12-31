-- 072 (2026-12-31, « go » du porteur) : giveaway du PK shop. Maquettes : docs/59-maquette-giveaway/v2/.
--   - Un lot tiré au sort toutes les 3 semaines, le dimanche à 21 h 30 (heure de Paris), aucun PK dépensé.
--   - Seuls les abonnés du DropiPass qui ont touché « Je participe » sont tirés ; une participation par compte, adresse
--     e-mail vérifiée ; les comptes admin ne participent pas (sauf pendant l'essai).
--   - Le porteur garde la main : à 21 h 30 les participations se ferment seules, puis RIEN ne se passe tant qu'il n'a pas
--     touché « Lancer le tirage ». Le serveur choisit au hasard ; le résultat reste visible des seuls admins jusqu'à
--     « Annoncer le gagnant ». Le gagnant a 5 jours pour donner son adresse ; ensuite, l'admin peut tirer quelqu'un
--     d'autre. Tout nouveau tirage demande une raison, et chaque tirage est inscrit (giveaway_draws, admin_log).
--   - Fermé aux joueurs au départ : seuls les comptes admin le voient, en essai (tirage possible tout de suite).
--     « Ouvrir à tous » (panneau Admin) efface les essais et crée le premier vrai giveaway.
-- Supabase Studio › SQL Editor › Run. Après 049/050 (notifications), 010 (DropiPass) et 007. Rejouable : une relance ne touche ni aux
-- participants ni au réglage « ouvert ». Si un script plus ancien qui redéfinit push_due (036, 047, 049, 050) est relancé,
-- relance aussi 072. Tests : tests/test_072.sql.

do $$ begin
  if to_regprocedure('public.push_due(timestamptz,int)') is null or to_regprocedure('public._premium_on(uuid)') is null then
    raise exception 'Installe d''abord 010_premium.sql, 036_notifications_push.sql et install_049_050.sql';
  end if;
end $$;

-- 1. Tables (aucun accès direct : tout passe par les fonctions).
create table if not exists public.giveaway_settings (id int primary key default 1 check (id = 1), open boolean not null default false, opened_at timestamptz);
insert into public.giveaway_settings (id) values (1) on conflict do nothing;
create table if not exists public.giveaways (
  id uuid primary key default gen_random_uuid(),
  test boolean not null default false,
  lot text not null check (length(lot) between 3 and 60),
  img text not null check (img ~ '^img/[a-z0-9][a-z0-9/_-]*\.(webp|png|svg)$'),
  draw_at timestamptz not null,
  status text not null default 'open' check (status in ('open', 'drawn', 'announced', 'sent')),
  winner uuid references auth.users (id) on delete set null,
  drawn_at timestamptz, announced_at timestamptz, deadline timestamptz, sent_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index if not exists giveaways_one_open on public.giveaways ((status)) where status = 'open';
create table if not exists public.giveaway_entries (
  giveaway_id uuid not null references public.giveaways (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (giveaway_id, user_id)
);
create table if not exists public.giveaway_draws (
  id bigint generated always as identity primary key,
  giveaway_id uuid not null references public.giveaways (id) on delete cascade,
  user_id uuid references auth.users (id) on delete set null,
  among int not null, admin_id uuid, reason text, at timestamptz not null default now()
);
create table if not exists public.giveaway_claims (
  giveaway_id uuid primary key references public.giveaways (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null, address text not null, zip text not null, city text not null, phone text not null default '',
  created_at timestamptz not null default now()
);
create table if not exists public.giveaway_mails (
  giveaway_id uuid not null references public.giveaways (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('win', 'ship')), at timestamptz not null default now(),
  primary key (giveaway_id, user_id, kind)
);
do $$ declare t text; begin
  foreach t in array array['giveaway_settings', 'giveaways', 'giveaway_entries', 'giveaway_draws', 'giveaway_claims', 'giveaway_mails'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end $$;

-- 2. Règles.
-- Prochain tirage après une date : dimanche 17 janvier 2027 à 21 h 30, puis toutes les 3 semaines (heure de Paris).
create or replace function public._gw_next(after timestamptz) returns timestamptz
language sql immutable set search_path = '' as $$
  select (timestamp '2027-01-17 21:30' + make_interval(days => 21 * k)) at time zone 'Europe/Paris'
  from generate_series(0, 2000) k
  where (timestamp '2027-01-17 21:30' + make_interval(days => 21 * k)) at time zone 'Europe/Paris' > after order by k limit 1;
$$;
create or replace function public._gw_role(uid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = uid and role = 'admin' and status = 'active');
$$;
create or replace function public._gw_pass(uid uuid) returns boolean
language sql stable security definer set search_path = '' as $$ select public._premium_on(uid) or public._game_free(uid); $$;
-- Participant qui peut être tiré : compte actif, DropiPass actif, adresse e-mail vérifiée ; pas un admin hors essai.
create or replace function public._gw_ok(uid uuid, is_test boolean) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles p join auth.users u on u.id = p.id
    where p.id = uid and p.status = 'active' and u.email_confirmed_at is not null
      and (is_test or (p.role <> 'admin' and public._premium_on(uid))));
$$;
create or replace function public._gw_new(is_test boolean, after timestamptz) returns uuid
language plpgsql volatile security definer set search_path = '' as $$
declare l public.giveaways%rowtype; r uuid;
begin
  select * into l from public.giveaways order by created_at desc limit 1;
  insert into public.giveaways (test, lot, img, draw_at)
  values (is_test, coalesce(l.lot, 'Booster Règne Delta'), coalesce(l.img, 'img/shop-booster-regne-delta.webp'), public._gw_next(after))
  returning id into r;
  return r;
end; $$;
create or replace function public._gw_admin() returns uuid
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'Réservé aux admins' using errcode = '42501'; end if;
  return auth.uid();
end; $$;
create or replace function public._gw_log(act text, g public.giveaways, extra jsonb default '{}'::jsonb, why text default null) returns void
language sql volatile security definer set search_path = '' as $$
  insert into public.admin_log (admin_id, action, details, reason)
  values (auth.uid(), act, jsonb_build_object('giveaway', g.id, 'lot', g.lot, 'draw_at', g.draw_at, 'test', g.test) || extra,
    coalesce(why, case act when 'giveaway_lot' then 'Lot du giveaway changé' when 'giveaway_draw' then 'Tirage au sort du giveaway' when 'giveaway_announce' then 'Gagnant du giveaway annoncé' when 'giveaway_sent' then 'Lot du giveaway envoyé' else 'Ouverture du giveaway' end));
$$;

-- 3. Joueur : état du giveaway. { on: false } tant que ce n'est pas ouvert (sauf pour un admin).
create or replace function public.giveaway_state() returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare uid uuid := auth.uid(); op boolean; cur public.giveaways%rowtype; res jsonb; mine jsonb; wins jsonb;
begin
  if uid is null then raise exception 'Connexion requise' using errcode = '28000'; end if;
  select open into op from public.giveaway_settings where id = 1;
  if not op and not public._gw_role(uid) then return jsonb_build_object('on', false); end if;
  if not exists (select 1 from public.giveaways where status = 'open') then
    begin perform public._gw_new(not op, now()); exception when unique_violation then null; end;
  end if;
  -- Avant l'annonce, le giveaway en cours reste celui dont le tirage attend (« Tirage en cours »).
  select * into cur from public.giveaways where status in ('open', 'drawn') order by (status = 'drawn') desc, draw_at limit 1;
  -- Dernier résultat, pour ceux qui ont participé (le gagnant voit « mine »).
  select jsonb_build_object('id', g.id, 'lot', g.lot, 'img', g.img, 'at', g.announced_at, 'pseudo', p.pseudo, 'avatar', p.avatar) into res
    from public.giveaways g join public.profiles p on p.id = g.winner
    where g.status in ('announced', 'sent') and g.winner <> uid and g.announced_at > now() - interval '20 days'
      and exists (select 1 from public.giveaway_entries e where e.giveaway_id = g.id and e.user_id = uid)
    order by g.announced_at desc limit 1;
  select jsonb_build_object('id', g.id, 'lot', g.lot, 'img', g.img, 'at', g.announced_at, 'deadline', g.deadline, 'sent', g.status = 'sent',
      'claim', (select jsonb_build_object('name', c.name, 'address', c.address, 'zip', c.zip, 'city', c.city, 'phone', c.phone) from public.giveaway_claims c where c.giveaway_id = g.id and c.user_id = uid)) into mine
    from public.giveaways g where g.winner = uid and (g.status = 'announced' or (g.status = 'sent' and g.sent_at > now() - interval '20 days'))
    order by (g.status = 'announced') desc, g.announced_at desc limit 1;
  select coalesce(jsonb_agg(x), '[]'::jsonb) into wins from (
    select jsonb_build_object('pseudo', coalesce(p.pseudo, 'Un dresseur'), 'lot', g.lot, 'img', g.img, 'at', g.announced_at) as x
    from public.giveaways g join public.profiles p on p.id = g.winner
    where g.status in ('announced', 'sent') order by g.announced_at desc limit 3) q;
  return jsonb_build_object('on', true, 'test', not op, 'now', now(), 'pass', public._gw_pass(uid),
    'cur', jsonb_build_object('id', cur.id, 'lot', cur.lot, 'img', cur.img, 'draw_at', cur.draw_at, 'closed', cur.status <> 'open' or cur.draw_at <= now(),
      'n', (select count(*) from public.giveaway_entries where giveaway_id = cur.id),
      'in', exists (select 1 from public.giveaway_entries where giveaway_id = cur.id and user_id = uid)),
    'res', res, 'mine', mine, 'winners', wins);
end; $$;

create or replace function public.giveaway_join(gid uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare uid uuid := auth.uid(); g public.giveaways%rowtype; op boolean; conf timestamptz; st text;
begin
  if uid is null then raise exception 'Connexion requise' using errcode = '28000'; end if;
  select open into op from public.giveaway_settings where id = 1;
  select * into g from public.giveaways where id = gid for share;
  if not found or (g.test and not public._gw_role(uid)) or (not op and not public._gw_role(uid)) then raise exception 'Giveaway introuvable' using errcode = 'P0001'; end if;
  if g.status <> 'open' or g.draw_at <= now() then raise exception 'Les participations sont fermées' using errcode = 'P0001'; end if;
  if not g.test and public._gw_role(uid) then raise exception 'Les comptes admin ne participent pas au giveaway' using errcode = 'P0001'; end if;
  select u.email_confirmed_at, p.status into conf, st from auth.users u join public.profiles p on p.id = u.id where u.id = uid;
  if st is distinct from 'active' then raise exception 'Compte suspendu' using errcode = 'P0001'; end if;
  if not public._gw_pass(uid) then raise exception 'Le giveaway est réservé au DropiPass' using errcode = 'P0001'; end if;
  if conf is null then raise exception 'Vérifie d''abord ton adresse e-mail pour participer (Mon profil › « Renvoyer l''e-mail »)' using errcode = 'P0001'; end if;
  insert into public.giveaway_entries (giveaway_id, user_id) values (gid, uid) on conflict do nothing;
  return public.giveaway_state();
end; $$;

-- Adresse du gagnant ; modifiable tant que le lot n'est pas parti.
create or replace function public.giveaway_claim(gid uuid, name text, address text, zip text, city text, phone text, agree boolean) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare uid uuid := auth.uid(); g public.giveaways%rowtype;
  n text := btrim(coalesce(name, '')); a text := btrim(coalesce(address, '')); z text := replace(coalesce(zip, ''), ' ', ''); c text := btrim(coalesce(city, '')); t text := btrim(coalesce(phone, ''));
begin
  if uid is null then raise exception 'Connexion requise' using errcode = '28000'; end if;
  select * into g from public.giveaways where id = gid for update;
  if not found or g.winner is distinct from uid or g.status not in ('announced', 'sent') then raise exception 'Ce lot n''est plus à ton nom' using errcode = 'P0001'; end if;
  if g.status = 'sent' then raise exception 'Ton lot est déjà parti' using errcode = 'P0001'; end if;
  if g.deadline < now() and not exists (select 1 from public.giveaway_claims where giveaway_id = gid and user_id = uid) then raise exception 'Les 5 jours sont passés' using errcode = 'P0001'; end if;
  if agree is not true then raise exception 'Coche la case pour confirmer' using errcode = 'P0001'; end if;
  if length(n) < 3 or length(n) > 80 then raise exception 'Écris ton prénom et ton nom' using errcode = 'P0001'; end if;
  if length(a) < 5 or length(a) > 160 then raise exception 'Écris ton adresse complète' using errcode = 'P0001'; end if;
  if z !~ '^[0-9]{5}$' then raise exception 'Le code postal a 5 chiffres (envoi en France)' using errcode = 'P0001'; end if;
  if length(c) < 2 or length(c) > 80 then raise exception 'Écris ta ville' using errcode = 'P0001'; end if;
  if t <> '' and t !~ '^\+?[0-9 .()-]{8,20}$' then raise exception 'Vérifie ton numéro de téléphone' using errcode = 'P0001'; end if;
  insert into public.giveaway_claims as k (giveaway_id, user_id, name, address, zip, city, phone) values (gid, uid, n, a, z, c, t)
  on conflict (giveaway_id) do update set user_id = uid, name = n, address = a, zip = z, city = c, phone = t, created_at = now();
  return public.giveaway_state();
end; $$;

-- 4. Admin.
create or replace function public.admin_giveaway() returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare op boolean; r jsonb;
begin
  perform public._gw_admin();
  select open into op from public.giveaway_settings where id = 1;
  -- Adresses effacées 90 jours après l'envoi : elles ne servent plus.
  delete from public.giveaway_claims c using public.giveaways g where g.id = c.giveaway_id and g.status = 'sent' and g.sent_at < now() - interval '90 days';
  if not exists (select 1 from public.giveaways where status = 'open') then
    begin perform public._gw_new(not op, now()); exception when unique_violation then null; end;
  end if;
  select jsonb_agg(x order by d) into r from (
    select g.draw_at as d, jsonb_build_object('id', g.id, 'test', g.test, 'lot', g.lot, 'img', g.img, 'draw_at', g.draw_at, 'status', g.status, 'can_draw', g.status = 'open' and (g.test or g.draw_at <= now()),
      'announced_at', g.announced_at, 'deadline', g.deadline,
      'can_redraw', g.status = 'drawn' or (g.status = 'announced' and (g.winner is null or (g.deadline < now() and not exists (select 1 from public.giveaway_claims c where c.giveaway_id = g.id)))),
      'entries', (select coalesce(jsonb_agg(jsonb_build_object('pseudo', coalesce(p.pseudo, 'Sans pseudo'), 'avatar', p.avatar, 'at', e.joined_at, 'ok', public._gw_ok(e.user_id, g.test)) order by e.joined_at), '[]'::jsonb)
        from public.giveaway_entries e join public.profiles p on p.id = e.user_id where e.giveaway_id = g.id),
      'draws', (select count(*) from public.giveaway_draws where giveaway_id = g.id),
      'left', (select count(*) from public.giveaway_entries e where e.giveaway_id = g.id and public._gw_ok(e.user_id, g.test) and not exists (select 1 from public.giveaway_draws w where w.giveaway_id = g.id and w.user_id = e.user_id)),
      'winner', (select jsonb_build_object('pseudo', coalesce(p.pseudo, 'Sans pseudo'), 'avatar', p.avatar, 'joined', exists (select 1 from public.giveaway_entries e where e.giveaway_id = g.id and e.user_id = p.id),
          'pass', public._premium_on(p.id), 'mail', u.email_confirmed_at is not null, 'admin', p.role = 'admin')
        from public.profiles p join auth.users u on u.id = p.id where p.id = g.winner),
      'claim', (select jsonb_build_object('name', c.name, 'address', c.address, 'zip', c.zip, 'city', c.city, 'phone', c.phone, 'at', c.created_at) from public.giveaway_claims c where c.giveaway_id = g.id)) as x
    from public.giveaways g where g.status <> 'sent') q;
  return jsonb_build_object('open', op, 'now', now(), 'next', public._gw_next(now()), 'list', coalesce(r, '[]'::jsonb));
end; $$;

create or replace function public.admin_giveaway_lot(gid uuid, lot text, img text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare g public.giveaways%rowtype; l text := btrim(coalesce(lot, ''));
begin
  perform public._gw_admin();
  select * into g from public.giveaways where id = gid for update;
  if not found or g.status <> 'open' then raise exception 'Ce giveaway ne peut plus changer' using errcode = 'P0001'; end if;
  if g.draw_at <= now() then raise exception 'Les participations sont fermées : le lot ne change plus' using errcode = 'P0001'; end if;
  if length(l) < 3 or length(l) > 60 then raise exception 'Nom du lot : 3 à 60 lettres' using errcode = 'P0001'; end if;
  if coalesce(img, '') !~ '^img/[a-z0-9][a-z0-9/_-]*\.(webp|png|svg)$' then raise exception 'Visuel inconnu' using errcode = 'P0001'; end if;
  perform public._gw_log('giveaway_lot', g, jsonb_build_object('new_lot', l));
  update public.giveaways as x set lot = l, img = admin_giveaway_lot.img where x.id = gid;
  return public.admin_giveaway();
end; $$;

-- Tirage : au hasard parmi les inscrits qui remplissent les conditions, sans ceux déjà tirés pour ce giveaway.
create or replace function public.admin_giveaway_draw(gid uuid, reason text default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare a uuid := public._gw_admin(); g public.giveaways%rowtype; w uuid; n int; why text := nullif(btrim(coalesce(reason, '')), ''); again boolean;
begin
  select * into g from public.giveaways where id = gid for update;
  if not found or g.status = 'sent' then raise exception 'Ce giveaway est terminé' using errcode = 'P0001'; end if;
  again := g.status <> 'open';
  if not again and not g.test and g.draw_at > now() then raise exception 'Le tirage s''ouvre dimanche à 21 h 30, quand les participations sont fermées' using errcode = 'P0001'; end if;
  if g.status = 'announced' and g.winner is not null then
    if exists (select 1 from public.giveaway_claims where giveaway_id = gid) then raise exception 'Le gagnant a donné son adresse : son lot est à lui' using errcode = 'P0001'; end if;
    if g.deadline >= now() then raise exception 'Le gagnant a encore le temps de donner son adresse' using errcode = 'P0001'; end if;
    why := coalesce(why, 'Pas d''adresse au bout de 5 jours');
  end if;
  if again and g.winner is null then why := coalesce(why, 'Compte supprimé'); end if;
  if again and why is null then raise exception 'Indique la raison du nouveau tirage' using errcode = 'P0001'; end if;
  select count(*) into n from public.giveaway_entries e where e.giveaway_id = gid and public._gw_ok(e.user_id, g.test)
    and not exists (select 1 from public.giveaway_draws d where d.giveaway_id = gid and d.user_id = e.user_id);
  if n = 0 then raise exception 'Aucun participant à tirer au sort' using errcode = 'P0001'; end if;
  -- gen_random_uuid() : hasard cryptographique du serveur, la même chance pour chacun.
  select e.user_id into w from public.giveaway_entries e where e.giveaway_id = gid and public._gw_ok(e.user_id, g.test)
    and not exists (select 1 from public.giveaway_draws d where d.giveaway_id = gid and d.user_id = e.user_id)
    order by gen_random_uuid() limit 1;
  insert into public.giveaway_draws (giveaway_id, user_id, among, admin_id, reason) values (gid, w, n, a, why);
  delete from public.giveaway_claims where giveaway_id = gid;
  update public.giveaways set status = 'drawn', winner = w, drawn_at = now(), announced_at = null, deadline = null where id = gid;
  perform public._gw_log('giveaway_draw', g, jsonb_build_object('winner', w, 'among', n), why);
  return public.admin_giveaway();
end; $$;

create or replace function public.admin_giveaway_announce(gid uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare g public.giveaways%rowtype;
begin
  perform public._gw_admin();
  select * into g from public.giveaways where id = gid for update;
  if not found or g.status <> 'drawn' then raise exception 'Lance d''abord le tirage' using errcode = 'P0001'; end if;
  if g.winner is null or not public._gw_ok(g.winner, g.test) then raise exception 'Ce gagnant ne remplit plus les conditions : tire un autre gagnant' using errcode = 'P0001'; end if;
  update public.giveaways set status = 'announced', announced_at = now(), deadline = now() + interval '5 days' where id = gid;
  perform public._gw_log('giveaway_announce', g, jsonb_build_object('winner', g.winner));
  -- Le giveaway suivant s'ouvre aussitôt, avec le même lot (modifiable).
  if not exists (select 1 from public.giveaways where status = 'open') then perform public._gw_new(g.test, greatest(now(), g.draw_at)); end if;
  return public.admin_giveaway();
end; $$;

create or replace function public.admin_giveaway_sent(gid uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare g public.giveaways%rowtype;
begin
  perform public._gw_admin();
  select * into g from public.giveaways where id = gid for update;
  if not found or g.status <> 'announced' or not exists (select 1 from public.giveaway_claims where giveaway_id = gid) then raise exception 'L''adresse n''est pas encore arrivée' using errcode = 'P0001'; end if;
  update public.giveaways set status = 'sent', sent_at = now() where id = gid;
  perform public._gw_log('giveaway_sent', g, jsonb_build_object('winner', g.winner));
  return public.admin_giveaway();
end; $$;

-- Ouvrir à tous : essais effacés, premier vrai tirage dans 3 jours au moins. Refermer : seulement si personne n'attend.
create or replace function public.admin_giveaway_open(yes boolean) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare op boolean; g public.giveaways%rowtype;
begin
  perform public._gw_admin();
  select open into op from public.giveaway_settings where id = 1 for update;
  if yes is not distinct from op then return public.admin_giveaway(); end if;
  if yes then
    select * into g from public.giveaways where test and status = 'open';
    delete from public.giveaways where test;
    update public.giveaway_settings set open = true, opened_at = now() where id = 1;
    if not exists (select 1 from public.giveaways where status = 'open') then
      insert into public.giveaways (test, lot, img, draw_at) values (false, coalesce(g.lot, 'Booster Règne Delta'), coalesce(g.img, 'img/shop-booster-regne-delta.webp'), public._gw_next(now() + interval '3 days'));
    end if;
  else
    if exists (select 1 from public.giveaways x where not x.test and (x.status in ('drawn', 'announced') or (x.status = 'open' and exists (select 1 from public.giveaway_entries e where e.giveaway_id = x.id)))) then
      raise exception 'Des dresseurs participent déjà : termine ce giveaway avant de le fermer' using errcode = 'P0001';
    end if;
    delete from public.giveaways where status = 'open';
    update public.giveaway_settings set open = false where id = 1;
  end if;
  select * into g from public.giveaways where status = 'open';
  perform public._gw_log('giveaway_open', g, jsonb_build_object('open', yes));
  return public.admin_giveaway();
end; $$;

-- 5. E-mails (fonction « notify », route /notify/giveaway) : gagnant annoncé, lot parti ; un seul de chaque.
create or replace function public.giveaway_mails_claim(lim int default 20) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare r jsonb;
begin
  with due as (
    select g.id, g.winner, case when g.status = 'sent' then 'ship' else 'win' end as k from public.giveaways g
    where g.winner is not null and ((g.status = 'announced' and g.deadline > now()) or (g.status = 'sent' and g.sent_at > now() - interval '3 days'))
  ), ins as (
    insert into public.giveaway_mails (giveaway_id, user_id, kind)
    select d.id, d.winner, d.k from due d where not exists (select 1 from public.giveaway_mails m where m.giveaway_id = d.id and m.user_id = d.winner and m.kind = d.k)
    limit greatest(1, least(coalesce(lim, 20), 50)) on conflict do nothing returning giveaway_id, user_id, kind
  )
  select coalesce(jsonb_agg(jsonb_build_object('id', i.giveaway_id, 'user_id', i.user_id, 'kind', i.kind, 'email', u.email::text, 'pseudo', p.pseudo, 'lot', g.lot, 'deadline', g.deadline)), '[]'::jsonb) into r
  from ins i join auth.users u on u.id = i.user_id join public.giveaways g on g.id = i.giveaway_id left join public.profiles p on p.id = i.user_id where coalesce(u.email, '') <> '';
  return r;
end; $$;
create or replace function public.giveaway_mail_release(gid uuid, uid uuid, k text) returns void
language sql volatile security definer set search_path = '' as $$ delete from public.giveaway_mails where giveaway_id = gid and user_id = uid and kind = k; $$;

-- 6. Notifications du téléphone : l'ancienne push_due est gardée (push_due_base), celles du giveaway s'y ajoutent.
alter table public.push_sent drop constraint if exists push_sent_kind_check;
alter table public.push_sent add constraint push_sent_kind_check check (kind in ('booster', 'coin', 'safari', 'pa', 'away3', 'away7', 'test', 'want', 'gwin', 'gres', 'gship', 'gadm'));
do $$ begin
  if (select prosrc from pg_proc where oid = 'public.push_due(timestamptz,int)'::regprocedure) not like '%push_due_base%' then
    drop function if exists public.push_due_base(timestamptz, int);
    alter function public.push_due(timestamptz, int) rename to push_due_base;
  end if;
end $$;
create or replace function public._gw_push(now_at timestamptz, max_rows int)
returns table (sub_id bigint, endpoint text, p256dh text, auth text, user_id uuid, kind text, title text, body text, url text)
language plpgsql security definer set search_path = '' as $$
declare h int := extract(hour from now_at at time zone 'Europe/Paris')::int;
begin
  if h < 9 or h >= 22 then return; end if;
  return query
  with cand as (
    select g.winner as uid, case when g.status = 'sent' then 'gship' else 'gwin' end as k, g.id, g.lot, p.pseudo from public.giveaways g join public.profiles p on p.id = g.winner
      where (g.status = 'announced' and g.deadline > now_at) or (g.status = 'sent' and g.sent_at > now_at - interval '2 days')
    union all
    select e.user_id, 'gres', g.id, g.lot, p.pseudo from public.giveaways g join public.giveaway_entries e on e.giveaway_id = g.id join public.profiles p on p.id = g.winner
      where g.status in ('announced', 'sent') and g.announced_at > now_at - interval '1 day' and e.user_id <> g.winner
    union all
    -- 21 h 30 : le tirage attend les admins.
    select a.id, 'gadm', g.id, g.lot, a.pseudo from public.giveaways g cross join public.profiles a
      where g.status = 'open' and not g.test and g.draw_at <= now_at and g.draw_at > now_at - interval '2 days' and a.role = 'admin' and a.status = 'active'
  ), ins as (
    insert into public.push_sent (user_id, kind, cycle, sent_at)
    select c.uid, c.k, c.id::text, now_at from cand c where exists (select 1 from public.push_subs s where s.user_id = c.uid) limit greatest(1, max_rows)
    on conflict do nothing returning push_sent.user_id, push_sent.kind, push_sent.cycle
  )
  select s.id, s.endpoint, s.p256dh, s.auth, i.user_id, i.kind,
    case i.kind when 'gwin' then 'Tu as gagné le giveaway !' when 'gship' then 'Ton lot est parti !' when 'gadm' then 'Giveaway : à toi de jouer' else 'Résultat du giveaway' end,
    case i.kind when 'gwin' then c.lot || ' est pour toi. Tu as 5 jours pour donner ton adresse.' when 'gship' then c.lot || ' est en route vers chez toi.'
      when 'gadm' then 'Les participations sont fermées. Lance le tirage dans ton mode Admin.' else coalesce(c.pseudo, 'Un dresseur') || ' remporte : ' || c.lot || '. Le prochain giveaway est ouvert !' end,
    './?start=pkshop'
  from ins i join cand c on c.uid = i.user_id and c.k = i.kind and c.id::text = i.cycle join public.push_subs s on s.user_id = i.user_id;
end; $$;
create or replace function public.push_due(now_at timestamptz default now(), max_rows int default 2000)
returns table (sub_id bigint, endpoint text, p256dh text, auth text, user_id uuid, kind text, title text, body text, url text)
language plpgsql security definer set search_path = '' as $$
begin
  return query select * from public._gw_push(now_at, max_rows);
  return query select * from public.push_due_base(now_at, max_rows);
end; $$;

-- 7. Droits.
revoke all on function public._gw_next(timestamptz), public._gw_role(uuid), public._gw_pass(uuid), public._gw_ok(uuid, boolean), public._gw_new(boolean, timestamptz), public._gw_admin(),
  public._gw_log(text, public.giveaways, jsonb, text), public.giveaway_mails_claim(int), public.giveaway_mail_release(uuid, uuid, text),
  public._gw_push(timestamptz, int), public.push_due(timestamptz, int), public.push_due_base(timestamptz, int) from public, anon, authenticated;
grant execute on function public.giveaway_mails_claim(int), public.giveaway_mail_release(uuid, uuid, text), public.push_due(timestamptz, int) to service_role;
revoke all on function public.giveaway_state(), public.giveaway_join(uuid), public.giveaway_claim(uuid, text, text, text, text, text, boolean), public.admin_giveaway(), public.admin_giveaway_lot(uuid, text, text),
  public.admin_giveaway_draw(uuid, text), public.admin_giveaway_announce(uuid), public.admin_giveaway_sent(uuid), public.admin_giveaway_open(boolean) from public, anon;
grant execute on function public.giveaway_state(), public.giveaway_join(uuid), public.giveaway_claim(uuid, text, text, text, text, text, boolean), public.admin_giveaway(), public.admin_giveaway_lot(uuid, text, text),
  public.admin_giveaway_draw(uuid, text), public.admin_giveaway_announce(uuid), public.admin_giveaway_sent(uuid), public.admin_giveaway_open(boolean) to authenticated;

-- 8. E-mails repris toutes les 15 minutes si l'appel de l'app n'a pas abouti (clé « anon » publique, comme 061).
do $cron$
declare anon text := 'eyJ0eXAiOiJKV1QiLCJhbGciOiJIUzI1NiJ9.eyJpc3MiOiJzdXBhYmFzZSIsImlhdCI6MTc5Mzk1OTI2MCwiZXhwIjo0OTQ5NjMyODYwLCJyb2xlIjoiYW5vbiJ9.MHlBLPLkoVqE9-SnparqMbxnkG7cQpRngeSHC5HmZss';
begin
  if to_regnamespace('cron') is null or to_regnamespace('net') is null then raise notice 'Reprise automatique des e-mails NON programmée (pg_cron ou pg_net absent).'; return; end if;
  perform cron.schedule('giveaway-mails', '*/15 * * * *', format($job$select net.http_post(
      url := 'https://api.dropicards.fr/functions/v1/notify/giveaway',
      headers := jsonb_build_object('Content-Type', 'application/json', 'apikey', %L, 'Authorization', 'Bearer ' || %L),
      body := '{}'::jsonb, timeout_milliseconds := 60000)$job$, anon, anon));
end $cron$;

notify pgrst, 'reload schema';
