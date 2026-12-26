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
