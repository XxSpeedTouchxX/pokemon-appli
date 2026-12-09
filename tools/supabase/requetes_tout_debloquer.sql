-- Tout débloquer pour un compte (2026-12-02, porteur : « prépare-moi la commande pour mettre une adresse mail en compte
-- avec tout de débloqué sur l'application »).
-- À coller dans Supabase Studio › SQL Editor › New query, après avoir rempli les 3 lignes marquées « ← », puis Run.
-- Le compte doit déjà exister et avoir ouvert l'app une fois (inscription faite dans l'app).
-- Rejouable : relancer prolonge le DropiPass depuis aujourd'hui et redonne les PA choisis (mets 0 pour ne rien redonner).
-- Ce que ça fait :
--   1. grade le plus haut, « Grand maître Pokémon » : les 171 Pokémon du Pokédex débloqués (méga-évolutions comprises)
--      et « PK gagnés au total » mis au palier du grade le plus haut (150 000 depuis le 2026-12-09) s'il en a moins (son solde de PK à dépenser ne change pas) ;
--   2. DropiPass offert pour le nombre de mois choisi, sans paiement ni Stripe : scans illimités, classeur illimité,
--      pré-gradation, historique des prix complet, calendrier JCC, Radar, double XP des PA, et tout le mode avatar
--      (Pokémon, shiny, accessoires, styles). Il s'arrête tout seul à la date de fin (l'app affiche « s'arrête le … ») ;
--      rien n'est jamais débité. Un vrai abonnement payé par carte n'est pas touché ;
--   3. ajoute les PA choisis à son solde (avec une ligne dans son historique) ;
--   4. écrit une ligne dans le journal admin.
-- Ce n'est pas le rôle admin : il ne voit ni le panneau Admin ni les comptes des autres. Il garde les vrais délais des
-- jeux de son grade (Booster PK 4 h, pièce 4 h, Safari 4 h) et les règles du PK shop (stock, un achat par mois).
-- Tout s'affiche à sa prochaine ouverture de l'app. Pour tout retirer : requetes_remise_a_zero.sql (le DropiPass offert
-- s'arrête alors à sa date de fin, ou tout de suite avec la requête 2 tout en bas).
do $$
declare
  adresse text := 'ADRESSE-DU-COMPTE@exemple.fr';   -- ← l'adresse e-mail du compte
  mois_dropipass int := 12;                         -- ← mois de DropiPass offerts (0 pour aucun)
  pa_offerts int := 5000;                           -- ← PA offerts (0 pour aucun)
  uid uuid;
  w public.wallets;
  p public.premium;
  fin timestamptz;
begin
  select id into uid from auth.users where lower(email) = lower(trim(adresse));
  if uid is null then raise exception 'Aucun compte avec l''adresse %', adresse; end if;
  if coalesce(pa_offerts, 0) < 0 or pa_offerts > 1000000 then raise exception 'PA offerts : entre 0 et 1 000 000'; end if;
  if coalesce(mois_dropipass, 0) < 0 or mois_dropipass > 120 then raise exception 'Mois de DropiPass : entre 0 et 120'; end if;

  -- 1. Grade le plus haut.
  insert into public.dex_unlocks (user_id, pokemon) select uid, g.n from public.game_pokemon g on conflict do nothing;
  update public.wallets set pk_earned = greatest(pk_earned, (select pk_earned from public.game_grades where i = 5)),
    pa = pa + coalesce(pa_offerts, 0), updated_at = now()
  where user_id = uid returning * into w;
  if w.user_id is null then raise exception 'Le compte % n''a pas encore de porte-monnaie : il doit ouvrir l''app une fois', adresse; end if;

  -- 2. DropiPass offert (sans Stripe ; un abonnement payé en cours n'est pas modifié).
  select * into p from public.premium where user_id = uid;
  if coalesce(mois_dropipass, 0) > 0 then
    if p.user_id is not null and p.stripe_subscription is not null and p.status in ('active', 'trialing', 'past_due') then
      raise notice 'Ce compte a déjà un DropiPass payé par carte : il n''est pas modifié.';
    else
      fin := now() + make_interval(months => mois_dropipass);
      insert into public.premium (user_id, plan, status, period_end, cancel_at_period_end, livemode, started_at, updated_at)
      values (uid, case when mois_dropipass >= 12 then 'year' when mois_dropipass >= 6 then 'semester'
                        when mois_dropipass >= 3 then 'quarter' else 'month' end,
              'active', fin, true, false, now(), now())
      on conflict (user_id) do update set plan = excluded.plan, status = 'active', period_end = fin,
        cancel_at_period_end = true, started_at = coalesce(public.premium.started_at, now()), updated_at = now();
    end if;
  end if;

  -- 3. PA offerts dans l'historique.
  if coalesce(pa_offerts, 0) > 0 then
    insert into public.ledger (user_id, kind, pk, pa, pk_after, pa_after, ref)
    values (uid, 'admin', 0, pa_offerts, w.pk, w.pa, 'cadeau');
  end if;

  -- 4. Journal admin.
  insert into public.admin_log (admin_id, action, target_user, details, reason)
  values (null, 'grade', uid, jsonb_build_object('grade', 'Grand maître Pokémon', 'pa', coalesce(pa_offerts, 0),
    'dropipass_mois', coalesce(mois_dropipass, 0)), 'Tout débloqué par le porteur depuis Studio');

  raise notice 'Grade : % · solde de PA : % · DropiPass : %', (select name from public.game_grades where i = public._game_grade(uid)), w.pa,
    case when public._premium_on(uid) then 'actif jusqu''au ' || to_char((select period_end from public.premium where user_id = uid), 'DD/MM/YYYY') else 'non' end;
end $$;

-- Requête 2 (facultative) : arrêter tout de suite un DropiPass offert (jamais un abonnement payé par carte).
-- update public.premium set status = 'canceled', period_end = now(), updated_at = now()
-- where stripe_subscription is null and user_id = (select id from auth.users where lower(email) = lower('ADRESSE-DU-COMPTE@exemple.fr'));
