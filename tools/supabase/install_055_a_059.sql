-- INSTALLATION EN UNE FOIS des scripts 055 à 059 (001 à 054 déjà installés).
-- 055 (2026-12-18) : Safari éclair ouvert dès Recrue, Cartes éclair au grade Collectionneur.
-- 056 (2026-12-20) : adresse déjà inscrite repérée dès la saisie (inscription), e-mail de sécurité au titulaire.
-- 057 (2026-12-21) : parrainage : 200 PL au parrain dès que le filleul valide son adresse e-mail (plus de 3 jours).
-- 058 (2026-12-23) : vitrine réservée au DropiPass (plus ouverte par un grade).
-- 059 (2026-12-26) : temps passé sur chaque page, par joueur, seulement avec son accord.
-- Supabase Studio › SQL Editor › New query › colle TOUT ce fichier › Run. Puis colle 000_verifier.sql › Run : les lignes
-- 055, 056, 057, 058 et 059 doivent être « oui ». Rejouable. Fichier fabriqué par tools/supabase/make_install_024.sh : ne pas le
-- modifier à la main.

-- ================= 055_jeux_echange.sql =================
-- 055 : Safari éclair et Cartes éclair échangent leur grade (2026-12-18, porteur : « inverse le fait de ne plus pouvoir
-- jouer au Safari éclair si tu n'es pas Collectionneur ; mets à la place le jeu où il faut retourner les cartes, au
-- grade Collectionneur ; et le Safari éclair débloqué dès le début de l'application »). Après 050 (Studio › SQL Editor ›
-- Run, puis 000_verifier.sql). Rejouable.
--   - Safari éclair : ouvert à tous les grades. Une partie toutes les 24 h (Recrue, Chasseur), 12 h (Collectionneur),
--     8 h (Dresseur Pokémon), 6 h (Maître Pokémon), 4 h (Grand maître Pokémon).
--   - Cartes éclair : fermé à la Recrue et au Chasseur, puis 24 h (Collectionneur), 12 h (Dresseur Pokémon), 6 h (Maître
--     Pokémon), 4 h (Grand maître Pokémon).
--   - Les mêmes valeurs que l'app (profile.js, PF_GRADES : safariH, coinH). Booster PK inchangé.
--   - Rien d'autre ne change : délais comptés depuis la dernière partie, notifications (push_due) et grade du mode Admin
--     (045) lisent la même table.
do $$ begin
  if to_regprocedure('public.memo_start(uuid)') is null then raise exception 'Installe d''abord 050 (install_049_050.sql)'; end if;
end $$;

-- 1. Délais de chaque grade (heures ; 0 = jeu fermé à ce grade). coin_h = Cartes éclair (ancienne pièce).
update public.game_grades g set coin_h = v.c, safari_h = v.s
from (values (0, 0, 24), (1, 0, 24), (2, 24, 12), (3, 12, 8), (4, 6, 6), (5, 4, 4)) as v(i, c, s)
where g.i = v.i;

-- 2. Cartes éclair : même départ qu'en 050, message du nouveau grade.
create or replace function public.memo_start(req uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare uid uuid := public._game_begin(); gr public.game_grades%rowtype; last timestamptz; old public.memo_rounds%rowtype; rid uuid; lay int[];
begin
  select * into old from public.memo_rounds x where x.user_id = uid and x.req = memo_start.req;
  if found then return jsonb_build_object('round', old.id, 'layout', to_jsonb(old.layout), 'server_now', now()); end if;
  select * into gr from public.game_grades where i = public._game_grade(uid);
  if coalesce(gr.coin_h, 0) = 0 then raise exception 'Cartes éclair s’ouvre au grade Collectionneur' using errcode = 'P0001'; end if;
  select max(at) into last from public.ledger where user_id = uid and kind = 'coin';
  if not public._game_free(uid) and last is not null and last + make_interval(hours => gr.coin_h) > now() then
    raise exception 'Cartes éclair pas encore prêt' using errcode = 'P0001';
  end if;
  select array_agg(p order by k) into lay from (select g % 6 as p, public._game_rand() as k from generate_series(0, 11) g) t;
  delete from public.memo_rounds x where x.user_id = uid and x.finished_at is null;
  insert into public.memo_rounds (user_id, req, layout) values (uid, memo_start.req, lay) returning id into rid;
  return jsonb_build_object('round', rid, 'layout', to_jsonb(lay), 'server_now', now());
end; $$;
revoke all on function public.memo_start(uuid) from public, anon;
grant execute on function public.memo_start(uuid) to authenticated;
comment on function public.memo_start(uuid) is '055 : Cartes éclair dès Collectionneur, Safari éclair dès Recrue';

-- ================= 056_compte_existant.sql =================
-- 056 : adresse déjà inscrite repérée dès la saisie, et e-mail de sécurité (2026-12-20, « go » du porteur, lot 1).
-- À installer dans Supabase Studio (SQL Editor), après 001 à 055. Rejouable.
--
-- 1. public.email_taken(p_email) : l'app demande, dès que l'adresse est tapée (page « Crée ton compte »), si un compte
--    l'utilise déjà ; le joueur peut alors se connecter ou changer de mot de passe AVANT d'avoir choisi son âge et son
--    compagnon. Dire « ce compte existe » permet aussi à un curieux de tester des adresses : la réponse est limitée à
--    10 questions par 10 minutes et 60 par jour pour une même connexion (adresse IP, gardée sous forme d'empreinte,
--    effacée après 24 h), et à 3 000 par heure pour tout le monde. Au-delà : « Trop de vérifications ».
-- 2. public.signup_attempt_due(p_email, p_ip) : réservé au serveur (fonction « notify », route /notify/signup-attempt).
--    Quand quelqu'un essaie de CRÉER un compte avec une adresse déjà inscrite, le vrai titulaire reçoit un e-mail de
--    sécurité, au plus un par 24 h ; au plus 5 envois par heure pour une même connexion (pas de bombardement d'e-mails).

do $$ begin
  if to_regclass('public.profiles') is null then raise exception '056 : installe d''abord 001 à 055'; end if;
end $$;

create table if not exists public.email_checks (
  id bigserial primary key,
  ip_hash text not null,
  kind text not null default 'check',
  at timestamptz not null default now()
);
create index if not exists email_checks_ip_at on public.email_checks (ip_hash, kind, at);
create index if not exists email_checks_at on public.email_checks (at);
alter table public.email_checks enable row level security;
revoke all on public.email_checks from anon, authenticated;

create table if not exists public.signup_attempt_notices (
  user_id uuid primary key references auth.users (id) on delete cascade,
  last_at timestamptz not null default now()
);
alter table public.signup_attempt_notices enable row level security;
revoke all on public.signup_attempt_notices from anon, authenticated;

-- Empreinte de l'adresse IP du demandeur (en-têtes transmis par Kong et PostgREST) : jamais l'adresse elle-même.
create or replace function public.email_check_ip(p_ip text default null) returns text
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare h json; ip text := nullif(trim(coalesce(p_ip, '')), '');
begin
  if ip is null then
    begin h := nullif(current_setting('request.headers', true), '')::json; exception when others then h := null; end;
    ip := nullif(trim(split_part(coalesce(h->>'x-forwarded-for', h->>'x-real-ip', ''), ',', 1)), '');
  end if;
  return md5('dropicards-056:' || coalesce(ip, 'inconnue'));
end; $$;
revoke all on function public.email_check_ip(text) from public, anon, authenticated;

create or replace function public.email_taken(p_email text) returns boolean
language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare e text := lower(trim(coalesce(p_email, ''))); ip text := public.email_check_ip();
begin
  if e !~ '^[^\s@]+@[^\s@]+\.[^\s@]{2,}$' or length(e) > 254 then return false; end if;
  delete from public.email_checks where at < now() - interval '24 hours';
  if (select count(*) from public.email_checks where ip_hash = ip and kind = 'check' and at > now() - interval '10 minutes') >= 10
     or (select count(*) from public.email_checks where ip_hash = ip and kind = 'check') >= 60
     or (select count(*) from public.email_checks where kind = 'check' and at > now() - interval '1 hour') >= 3000 then
    raise exception 'Trop de vérifications d’adresse : réessaie dans quelques minutes.' using errcode = 'P0001';
  end if;
  insert into public.email_checks (ip_hash, kind) values (ip, 'check');
  return exists (select 1 from auth.users u where lower(u.email) = e);
end; $$;
revoke all on function public.email_taken(text) from public;
grant execute on function public.email_taken(text) to anon, authenticated;
comment on function public.email_taken(text) is '056 : adresse déjà inscrite repérée dès la saisie (limitée par connexion)';

-- Réservé au serveur (service_role) : { due, email, pseudo }. due = false sans compte, déjà prévenu depuis moins de
-- 24 h, ou trop d'essais depuis cette connexion ; sinon la date d'envoi est notée (un seul e-mail même si l'envoi rate).
create or replace function public.signup_attempt_due(p_email text, p_ip text default null) returns jsonb
language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare e text := lower(trim(coalesce(p_email, ''))); ip text := public.email_check_ip(p_ip); u record; last timestamptz;
begin
  select a.id, a.email, p.pseudo into u from auth.users a left join public.profiles p on p.id = a.id where lower(a.email) = e limit 1;
  if u.id is null then return jsonb_build_object('due', false); end if;
  if (select count(*) from public.email_checks where ip_hash = ip and kind = 'notice' and at > now() - interval '1 hour') >= 5 then
    return jsonb_build_object('due', false, 'why', 'ip');
  end if;
  select n.last_at into last from public.signup_attempt_notices n where n.user_id = u.id;
  if last is not null and last > now() - interval '24 hours' then return jsonb_build_object('due', false, 'why', 'recent'); end if;
  insert into public.email_checks (ip_hash, kind) values (ip, 'notice');
  insert into public.signup_attempt_notices (user_id, last_at) values (u.id, now())
    on conflict (user_id) do update set last_at = excluded.last_at;
  return jsonb_build_object('due', true, 'email', u.email, 'pseudo', coalesce(u.pseudo, ''));
end; $$;
revoke all on function public.signup_attempt_due(text, text) from public, anon, authenticated;
grant execute on function public.signup_attempt_due(text, text) to service_role;
comment on function public.signup_attempt_due(text, text) is '056 : e-mail de sécurité après une inscription avec une adresse déjà utilisée';

-- ================= 057_parrainage_email.sql =================
-- 057 : parrainage validé par l'adresse e-mail seule (2026-12-21, porteur : « pour gagner le point des parrainages, il
-- suffit juste de valider son adresse mail, pas besoin d'ouvrir l'app pendant 3 jours »).
-- Après 028 et 037. Rejouable (Studio › SQL Editor › Run). Inclus dans install_055_a_059.sql.
-- Ce qui change :
--   1. _pl_qualify : 200 PL au parrain dès que le filleul a validé son adresse e-mail (compte actif). Plus de condition
--      « app ouverte 3 jours dans les 14 premiers jours ». Le reste ne bouge pas : 20 filleuls comptés par saison et par
--      parrain, rien pour une 2ᵉ adresse d'un même compte (alias Gmail), parrain actif.
--   2. Déclencheur sur auth.users : les 200 PL partent au moment même où l'adresse est validée (lien ou code à 6 chiffres),
--      sans attendre qu'un des deux rouvre l'app. Le parrain voit l'animation « +200 PL » à sa prochaine ouverture.
--      Une erreur ici n'empêche jamais la validation de l'adresse.
--   3. _pl_ref_progress : « need » = 0 (plus de jours à compter) ; l'app n'affiche plus que l'étape de l'adresse.
--      Un filleul déjà inscrit dont l'adresse est validée compte à la prochaine ouverture de l'app (le sien ou celle de
--      son parrain), même si ses 14 premiers jours sont passés.

do $$ begin
  if to_regprocedure('public._pl_qualify(uuid, boolean)') is null or to_regprocedure('public._pl_ref_progress(uuid)') is null then
    raise exception 'Installe d''abord 028_points_loyaute.sql et 037_parrainage.sql (install_024_a_034.sql)';
  end if;
end $$;

-- 1. Filleul qualifié = adresse validée (compte actif).
create or replace function public._pl_qualify(f uuid, inc_today boolean) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare r public.pl_referrals%rowtype; conf timestamptz; born timestamptz; st text; pst text; s int := public._pl_season();
  cnt int; ok boolean; ps text; g jsonb; fm text; dup boolean;
begin
  select * into r from public.pl_referrals where filleul = f and qualified_at is null for update;
  if not found then return null; end if;
  select u.email_confirmed_at, u.created_at, u.email into conf, born, fm from auth.users u where u.id = f;
  select p.status, p.pseudo into st, ps from public.profiles p where p.id = f;
  if conf is null or st is distinct from 'active' then return null; end if;
  select p.status into pst from public.profiles p where p.id = r.parrain;
  select count(*) into cnt from public.pl_ledger l where l.user_id = r.parrain and l.kind = 'referral' and l.season = s;
  dup := exists (select 1 from auth.users u where u.id <> f and u.created_at <= born and public._pl_mailkey(u.email) = public._pl_mailkey(fm));
  ok := cnt < 20 and pst = 'active' and not dup;
  update public.pl_referrals set qualified_at = now(), counted = ok where filleul = f;
  if ok then g := public._pl_give(r.parrain, 'referral', f::text, 200, s, 'Filleul : ' || coalesce(ps, 'nouveau dresseur')); end if;
  return g;
end; $$;
revoke all on function public._pl_qualify(uuid, boolean) from public, anon, authenticated;

-- 2. Adresse validée : 200 PL tout de suite.
create or replace function public.pl_email_confirmed() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.email_confirmed_at is null and new.email_confirmed_at is not null then
    begin
      perform public._pl_qualify(new.id, false);
    exception when others then
      return new; -- la validation de l'adresse passe toujours ; les PL partiront à la prochaine ouverture de l'app
    end;
  end if;
  return new;
end; $$;
revoke all on function public.pl_email_confirmed() from public, anon, authenticated;
drop trigger if exists pl_parrain_email on auth.users;
create trigger pl_parrain_email after update of email_confirmed_at on auth.users for each row execute function public.pl_email_confirmed();

-- 3. Avancement du filleul : seule l'adresse compte. « days » reste à 3 pour les anciennes versions de l'app et pour
--    pl_state (037), qui ne marquent plus jamais « Délai passé ».
create or replace function public._pl_ref_progress(f uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare conf timestamptz; born timestamptz; a date;
begin
  select u.email_confirmed_at, u.created_at into conf, born from auth.users u where u.id = f;
  if born is null then return null; end if;
  a := public._pl_day(born);
  return jsonb_build_object('verified', conf is not null, 'days', 3, 'need', 0, 'since', a, 'until', a + 13, 'open', true);
end; $$;
revoke all on function public._pl_ref_progress(uuid) from public, anon, authenticated;

comment on function public.pl_email_confirmed() is '057 : 200 PL au parrain dès que le filleul valide son adresse e-mail';

-- ================= 058_vitrine_dropipass.sql =================
-- 058_vitrine_dropipass.sql — Vitrine réservée au DropiPass (2026-12-23, porteur : « pour la vitrine, enlève-moi le grade ;
-- il sera dispo que avec DropiPass »). Reprend et remplace 053 (qui l'ouvrait aussi au grade Dresseur Pokémon) : 053 n'a
-- pas besoin d'être installé avant ; ne pas relancer 053 après. Studio › SQL Editor › Run, puis 000_verifier.sql. Rejouable.
--   - Ouverte : DropiPass actif (Stripe ou Apple, _premium_on), ou compte admin actif. Plus aucun grade.
--   - Fermée : showcase_set refuse d'ajouter ou de garder des cartes (une vitrine vide est toujours acceptée, pour
--     retirer ses cartes). Les cartes déjà en vitrine restent visibles pour les autres joueurs : rien n'est effacé.
--   - « Je la cherche », la recherche et les propositions reçues ne changent pas.
do $$ begin
  if to_regprocedure('public.want_alerts_take()') is null then raise exception 'Installe d''abord 047 (install_043_a_047.sql)'; end if;
  if to_regprocedure('public._premium_on(uuid)') is null then raise exception 'Installe d''abord 010_premium.sql'; end if;
end $$;

create or replace function public._vitrine_open(uid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public._premium_on(uid)
    or exists (select 1 from public.profiles where id = uid and role = 'admin' and status = 'active');
$$;
revoke all on function public._vitrine_open(uuid) from public, anon, authenticated;

-- L'app lit l'état (ouverte ou non) pour afficher ou cacher les réglages de la vitrine.
create or replace function public.vitrine_open() returns boolean
language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null and public._vitrine_open(auth.uid());
$$;
revoke all on function public.vitrine_open() from public, anon;
grant execute on function public.vitrine_open() to authenticated;
comment on function public.vitrine_open() is '058 : vitrine réservée au DropiPass';

create or replace function public.showcase_set(items jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare uid uuid := auth.uid(); n int; it jsonb; i int := 0; refs text[] := '{}'; tr boolean; sl boolean; pc int;
begin
  if uid is null then raise exception 'Connecte-toi à ton compte Dropicards.' using errcode = '42501'; end if;
  if not public._trade_visible(uid) then raise exception 'Compte suspendu ou sans pseudo.' using errcode = '42501'; end if;
  if items is null or jsonb_typeof(items) <> 'array' then raise exception 'Vitrine illisible.' using errcode = 'P0001'; end if;
  n := jsonb_array_length(items);
  -- 058 : sans DropiPass, la vitrine se vide mais ne se remplit plus.
  if n > 0 and not public._vitrine_open(uid) then
    raise exception 'Ta vitrine est réservée au DropiPass.' using errcode = 'P0001';
  end if;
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

-- ================= 059_temps_par_page.sql =================
-- 059 : temps passé sur chaque page, par joueur (2026-12-26, porteur : « du tracking sur combien de temps chaque
-- utilisateur passe sur chaque page exactement, et optimiser ça par la suite » ; « Go version par joueur »).
-- Après 025 et 007 (Studio › SQL Editor › Run, puis 000_verifier.sql). Rejouable.
--   - Rien sans l'accord du joueur : réponse « oui » ou « non » gardée avec sa date (usage_consents). Le serveur refuse
--     toute mesure sans un « oui ». Jamais demandé ni mesuré avant 15 ans (ni quand l'âge est inconnu, sauf admins).
--   - Une ligne par visite d'une page : page, secondes, heure, séance (numéro tiré au hasard à chaque ouverture) et rang
--     dans la séance. Jamais le contenu de la page (ni carte, ni recherche, ni position, ni appareil).
--   - Effacé après 90 jours, dès que le joueur retire son accord, et avec son compte.
--   - Lecture : admins déverrouillés seulement (is_admin, 007). Les totaux ne comptent pas les comptes admin.

create table if not exists public.usage_consents (
  user_id uuid primary key references auth.users (id) on delete cascade,
  ok boolean not null,
  at timestamptz not null default now()
);
create table if not exists public.page_visits (
  user_id uuid not null references auth.users (id) on delete cascade,
  sess text not null check (sess ~ '^[a-z0-9]{8,32}$'),
  n int not null check (n between 0 and 100000),
  page text not null check (page ~ '^[a-z][a-z0-9_-]{0,31}$'),
  secs int not null check (secs between 0 and 7200),
  at timestamptz not null default now(),
  primary key (user_id, sess, n)
);
create index if not exists page_visits_at on public.page_visits (at);
alter table public.usage_consents enable row level security;
alter table public.page_visits enable row level security;
-- Aucune politique : ni lecture ni écriture directes, seulement par les fonctions ci-dessous.
revoke all on public.usage_consents, public.page_visits from public, anon, authenticated;

-- 1. Le joueur peut-il être mesuré (âge) ?
create or replace function public._usage_allowed(uid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles p where p.id = uid and p.status = 'active'
    and (p.role = 'admin' or (p.age_range is not null and p.age_range <> 'u15')));
$$;
revoke all on function public._usage_allowed(uuid) from public, anon, authenticated;

-- 2. État pour l'app : faut-il poser la question, et quelle a été la réponse ?
create or replace function public.usage_state() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'Connexion requise'; end if;
  return jsonb_build_object('allowed', public._usage_allowed(uid), 'ok', (select c.ok from public.usage_consents c where c.user_id = uid));
end; $$;

-- 3. Réponse du joueur. « Non » efface tout de suite ce qui avait été mesuré.
create or replace function public.usage_consent(yes boolean) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'Connexion requise'; end if;
  if yes is null then raise exception 'Réponse manquante'; end if;
  if yes and not public._usage_allowed(uid) then raise exception 'Mesure réservée aux 15 ans et plus'; end if;
  insert into public.usage_consents as c (user_id, ok, at) values (uid, yes, now())
    on conflict (user_id) do update set ok = excluded.ok, at = case when c.ok = excluded.ok then c.at else now() end;
  if not yes then delete from public.page_visits v where v.user_id = uid; end if;
  return public.usage_state();
end; $$;

-- 4. Envoi de l'app : visites de la séance [{ "n": rang, "p": page, "s": secondes }]. La visite en cours est renvoyée avec
--    son temps à jour : même rang, donc jamais comptée deux fois.
create or replace function public.page_track(sid text, visits jsonb) returns boolean
language plpgsql volatile security definer set search_path = '' as $$
declare uid uuid := auth.uid(); today int;
begin
  if uid is null then raise exception 'Connexion requise'; end if;
  if not public._usage_allowed(uid) or not exists (select 1 from public.usage_consents c where c.user_id = uid and c.ok) then return false; end if;
  if sid is null or sid !~ '^[a-z0-9]{8,32}$' or visits is null or jsonb_typeof(visits) <> 'array' or jsonb_array_length(visits) > 200 then
    raise exception 'Mesure illisible';
  end if;
  select count(*) into today from public.page_visits v where v.user_id = uid and v.at > now() - interval '24 hours';
  if today > 3000 then return true; end if;
  insert into public.page_visits as t (user_id, sess, n, page, secs, at)
    select distinct on (x.n) uid, sid, x.n, x.p, least(7200, x.s), now()
    from (select case when e->>'n' ~ '^\d{1,5}$' then (e->>'n')::int end as n, e->>'p' as p,
                 case when e->>'s' ~ '^\d{1,6}$' then (e->>'s')::int end as s
          from jsonb_array_elements(visits) e) x
    where x.n is not null and x.s is not null and x.p ~ '^[a-z][a-z0-9_-]{0,31}$'
    order by x.n, x.s desc
  on conflict (user_id, sess, n) do update set secs = greatest(t.secs, excluded.secs) where t.page = excluded.page;
  -- Ménage : 90 jours au plus, pour tout le monde.
  delete from public.page_visits v where v.at < now() - interval '90 days';
  return true;
end; $$;

-- 5. Admins : chiffres de chaque page sur « days » jours (sans les comptes admin).
create or replace function public.admin_pages(days int default 7) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare r jsonb; since timestamptz := now() - make_interval(days => greatest(1, least(coalesce(days, 7), 90)));
begin
  if not public.is_admin() then raise exception 'Réservé aux admins'; end if;
  with v as (
    select x.user_id, x.sess, x.n, x.page, x.secs,
      lag(x.page) over w as prev, lead(x.page) over w as nxt
    from public.page_visits x join public.profiles p on p.id = x.user_id and p.role <> 'admin'
    where x.at > since
    window w as (partition by x.user_id, x.sess order by x.n)
  ), g as (
    select page, count(*) as visits, count(distinct user_id) as users, sum(secs) as total,
      round(percentile_cont(0.5) within group (order by secs)) as med, count(*) filter (where nxt is null) as exits
    from v group by page
  ), nx as (
    select page, nxt as o, count(*) as c, row_number() over (partition by page order by count(*) desc, nxt) as k from v where nxt is not null group by page, nxt
  ), pv as (
    select page, prev as o, count(*) as c, row_number() over (partition by page order by count(*) desc, prev) as k from v where prev is not null group by page, prev
  )
  select jsonb_build_object(
    'yes', (select count(*) from public.usage_consents c join public.profiles p on p.id = c.user_id and p.role <> 'admin' where c.ok),
    'no', (select count(*) from public.usage_consents c join public.profiles p on p.id = c.user_id and p.role <> 'admin' where not c.ok),
    'users', (select count(distinct user_id) from v),
    'sessions', (select count(*) from (select distinct user_id, sess from v) z),
    'pages', coalesce((select jsonb_agg(jsonb_build_object('p', g.page, 'visits', g.visits, 'users', g.users, 'total', g.total, 'med', g.med, 'exits', g.exits,
        'next', coalesce((select jsonb_agg(jsonb_build_object('p', nx.o, 'n', nx.c) order by nx.k) from nx where nx.page = g.page and nx.k <= 3), '[]'::jsonb),
        'prev', coalesce((select jsonb_agg(jsonb_build_object('p', pv.o, 'n', pv.c) order by pv.k) from pv where pv.page = g.page and pv.k <= 3), '[]'::jsonb)
      ) order by g.total desc, g.page) from g), '[]'::jsonb)) into r;
  return r;
end; $$;

-- 6. Admins : pages d'un joueur (admins compris, pour essayer).
create or replace function public.admin_player_pages(uid uuid, days int default 30) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare since timestamptz := now() - make_interval(days => greatest(1, least(coalesce(days, 30), 90)));
begin
  if not public.is_admin() then raise exception 'Réservé aux admins'; end if;
  return jsonb_build_object(
    'ok', (select c.ok from public.usage_consents c where c.user_id = uid),
    'pages', coalesce((select jsonb_agg(jsonb_build_object('p', z.page, 'visits', z.visits, 'total', z.total) order by z.total desc, z.page)
      from (select v.page, count(*) as visits, sum(v.secs) as total from public.page_visits v where v.user_id = uid and v.at > since group by v.page) z), '[]'::jsonb));
end; $$;

revoke all on function public.usage_state(), public.usage_consent(boolean), public.page_track(text, jsonb), public.admin_pages(int), public.admin_player_pages(uuid, int) from public, anon;
grant execute on function public.usage_state(), public.usage_consent(boolean), public.page_track(text, jsonb), public.admin_pages(int), public.admin_player_pages(uuid, int) to authenticated;
notify pgrst, 'reload schema';

-- Fin : l'API de Supabase relit la liste des fonctions.
notify pgrst, 'reload schema';
