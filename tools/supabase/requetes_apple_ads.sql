-- Chiffres des publicités Apple Ads (2026-12-17). Supabase Studio › SQL Editor › New query : coller UNE requête, Run.
-- Lecture seule : rien n'est modifié. Il faut avoir installé 054_attribution_apple_ads.sql et la fonction « attribution »
-- (install-attribution.sh), et que les joueurs aient l'app iPhone 1.2 ou plus récente.
-- Les numéros de campagne, de groupe et de mot-clé sont ceux d'Apple Ads (ads.apple.com › Campagnes : colonne « ID »).
-- Montants payés par les joueurs, TTC, avant la commission d'Apple (15 % avec le Small Business Program) ou de Stripe.

-- 1. TABLEAU PAR CAMPAGNE ET MOT-CLÉ sur les 30 derniers jours (changer 30 pour une autre durée) :
--    installations venues de la pub, comptes créés, abonnés DropiPass actifs, achats de PA, revenu.
--    Coût par abonné = dépense de la campagne (Apple Ads) ÷ abonnes_dropipass.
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
