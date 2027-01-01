-- Offrir des scans bonus à un compte (2027-01-01, porteur). À coller dans Supabase Studio › SQL Editor, puis Run.
-- Les scans bonus se prennent par 20 dans l'app (bouton « +… » en haut du scan, quand ceux du jour sont finis) : mettre
-- un multiple de 20. Ils s'ajoutent à ceux qu'il a déjà et restent jusqu'à ce qu'il les utilise. Il doit rouvrir l'app.
-- Lancer une seule fois : chaque lancement en rajoute.
do $$
declare
  adresse text := 'ADRESSE-DU-COMPTE@exemple.fr';   -- ← l'adresse e-mail du compte
  cadeau int := 60;                                 -- ← scans offerts (20, 40, 60…)
  uid uuid;
begin
  select id into uid from auth.users where lower(email) = lower(trim(adresse));
  if uid is null then raise exception 'Aucun compte avec l''adresse %', adresse; end if;
  if cadeau < 20 or cadeau > 1000 or cadeau % 20 <> 0 then raise exception 'Scans offerts : 20, 40, 60… jusqu''à 1000'; end if;
  insert into public.scan_bonus (user_id, scans) values (uid, cadeau)
    on conflict (user_id) do update set scans = public.scan_bonus.scans + excluded.scans, updated_at = now();
  insert into public.admin_log (admin_id, action, target_user, details, reason)
    values (null, 'scans', uid, jsonb_build_object('scans', cadeau), 'Scans offerts par le porteur depuis Studio');
end $$;

-- Vérification : les 5 derniers cadeaux de scans.
select u.email, b.scans as scans_bonus, b.updated_at from public.scan_bonus b join auth.users u on u.id = b.user_id order by b.updated_at desc limit 5;
