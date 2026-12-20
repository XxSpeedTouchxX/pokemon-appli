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
