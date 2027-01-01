-- Offrir le DropiPass à un compte, et rien d'autre (2027-01-01, porteur). À coller dans Supabase Studio › SQL Editor, puis Run.
-- Le compte doit exister. Rien n'est jamais débité ; il s'arrête tout seul à la date de fin. Ni grade, ni PA, ni rôle admin.
-- Un abonnement déjà payé (carte, Apple ou Google) n'est jamais modifié. Rejouable : repart d'aujourd'hui.
do $$
declare
  adresse text := 'ADRESSE-DU-COMPTE@exemple.fr';   -- ← l'adresse e-mail du compte
  mois int := 12;                                   -- ← mois offerts (1 à 120)
  uid uuid;
begin
  select id into uid from auth.users where lower(email) = lower(trim(adresse));
  if uid is null then raise exception 'Aucun compte avec l''adresse %', adresse; end if;
  if mois < 1 or mois > 120 then raise exception 'Mois offerts : entre 1 et 120'; end if;
  if exists (select 1 from public.premium where user_id = uid and status in ('active', 'trialing', 'past_due')
      and period_end > now() and (stripe_subscription is not null or store <> 'stripe')) then
    raise exception 'Ce compte a déjà un DropiPass payé : rien n''est modifié';
  end if;
  insert into public.premium (user_id, plan, status, period_end, cancel_at_period_end, started_at)
    values (uid, case when mois >= 12 then 'year' when mois >= 6 then 'semester' when mois >= 3 then 'quarter' else 'month' end,
      'active', now() + make_interval(months => mois), true, now())
    on conflict (user_id) do update set plan = excluded.plan, status = 'active', period_end = excluded.period_end,
      cancel_at_period_end = true, livemode = false, store = 'stripe', stripe_subscription = null,
      started_at = coalesce(public.premium.started_at, now()), updated_at = now();
  insert into public.admin_log (admin_id, action, target_user, details, reason)
    values (null, 'dropipass', uid, jsonb_build_object('mois', mois), 'DropiPass offert par le porteur depuis Studio');
end $$;

-- Vérification : les 5 derniers DropiPass modifiés.
select u.email, public._premium_on(p.user_id) as dropipass_actif, to_char(p.period_end, 'DD/MM/YYYY') as jusqu_au
from public.premium p join auth.users u on u.id = p.user_id order by p.updated_at desc limit 5;
