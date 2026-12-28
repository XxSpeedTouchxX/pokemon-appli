-- Chiffres des publicités Apple Ads (2026-12-17). Supabase Studio › SQL Editor › New query : coller UNE requête, Run.
-- Lecture seule : rien n'est modifié. Il faut 060_pubs_apple_ads.sql (install_055_a_060.sql) et la fonction
-- « attribution » (install-attribution.sh). Le même tableau, plus complet, est dans l'app : mode Admin › « Pubs Apple Ads ».
-- Comptes admin, achats de test, DropiPass offerts et remboursements ne sont pas comptés.

-- 1. TABLEAU PAR CAMPAGNE, GROUPE ET MOT-CLÉ, installations des 30 derniers jours (changer 30 pour une autre durée) :
--    comptes, joueurs revenus un autre jour, abonnés DropiPass, achats de PA, revenu payé et revenu net estimé
--    (après TVA et commission d'Apple), dépense et coût par abonné. Les noms et la dépense viennent du rapport importé
--    dans le mode Admin ; sans import, les numéros d'Apple Ads s'affichent.
select * from public.ads_report(30);

-- 2. TOTAL : installations de l'app iPhone par origine (pub Apple Ads, sans pub, jeton refusé, en attente).
select status as origine, count(*) as installations, count(user_id) as reliees_a_un_compte
from public.ad_attributions group by status order by 2 desc;

-- 3. INSTALLATIONS PAR JOUR (30 derniers jours) : pub Apple Ads contre le reste.
select created_at::date as jour,
  count(*) filter (where status = 'attributed') as via_apple_ads,
  count(*) filter (where status = 'organic') as sans_pub,
  count(*) as total
from public.ad_attributions where created_at > now() - interval '30 days'
group by 1 order by 1 desc;

-- 4. DÉTAIL DES JOUEURS venus d'une pub (pseudo, campagne, mot-clé, pays, DropiPass). Les adresses e-mail ne sont pas
--    affichées : ces chiffres servent à mesurer les pubs, pas à contacter les joueurs.
select p.pseudo, a.campaign_id as campagne, a.keyword_id as mot_cle, a.country as pays, a.click_date as clic,
  a.created_at as installation, public._premium_on(a.user_id) as dropipass
from public.ad_attributions a left join public.profiles p on p.id = a.user_id
where a.status = 'attributed' order by a.created_at desc limit 200;
