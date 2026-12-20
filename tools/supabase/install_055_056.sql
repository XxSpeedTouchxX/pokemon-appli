-- INSTALLATION EN UNE FOIS des scripts 055 et 056 (001 à 054 déjà installés).
-- 055 (2026-12-18) : Safari éclair ouvert dès Recrue, Cartes éclair au grade Collectionneur.
-- 056 (2026-12-20) : adresse déjà inscrite repérée dès la saisie (inscription), e-mail de sécurité au titulaire.
-- Supabase Studio › SQL Editor › New query › colle TOUT ce fichier › Run. Puis colle 000_verifier.sql › Run : les lignes
-- 055 et 056 doivent être « oui ». Rejouable. Fichier fabriqué par tools/supabase/make_install_024.sh : ne pas le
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

-- Fin : l'API de Supabase relit la liste des fonctions.
notify pgrst, 'reload schema';
