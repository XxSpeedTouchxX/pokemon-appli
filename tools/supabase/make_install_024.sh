#!/bin/bash
# Refait install_024_a_034.sql à partir des scripts 024 à 028, 030 à 034, 037 à 045 (sauf 036), et install_035_043_a_048.sql (035 et 043 à 048) (à relancer après toute modification de l'un d'eux).
# 029 (annonces Vinted) n'y est pas : il demande pg_cron et la fonction « annonces » (docs/42).
cd "$(dirname "$0")" && {
  cat <<'H'
-- INSTALLATION EN UNE FOIS des scripts 024 à 028 et 030 à 034 (2026-11-13 au 18, porteur : « ouvre le Safari à tous », « suivre tous
-- les joueurs en mode admin », « 3 niveaux de difficulté pour le safari », « Safari illimité pour les admins et mon ami »,
-- « Points de loyauté »). 024 : le jeu Safari éclair (le serveur
-- tire les Pokémon, compte et donne les PK). 025 : Admin › Joueurs (PK, PA, régularité) et temps passé dans l'app.
-- 026 : les 3 niveaux du Safari (Facile, Normal, Difficile ; perte de PK possible en Normal et Difficile).
-- 027 : Safari sans délai pour les comptes admin et ceux de la liste safari_free (requetes_safari.sql).
-- 028 : Points de loyauté (PL) : défis, parrainage, captures de partage à valider, classement de la saison en PL.
-- 030 : cartes des tirages du PK shop modifiables même déjà choisies (tickets gardés, carte à rechoisir).
-- 031 : carte de visite des joueurs du classement de « Ma ligue ».
-- 032 : messages rapides entre joueurs de « Ma ligue » (8 messages tout faits, « Mes messages »).
-- 033 : vitrine, « Pour trade », « À vendre » et « Je cherche » (échanges entre joueurs, étage 1).
-- 034 : « Le coin des dresseurs » : rechercher un dresseur par son pseudo et voir les vitrines des dresseurs.
-- 037 (2026-11-21) : parrainage fiabilisé : code du lien envoyé avec l'inscription (50 PL tout de suite), invitation
-- avec le pseudo du parrain, 200 PL du parrain enfin montrés, avancement de chaque filleul.
-- 038 (2026-11-21) : « Ma vitrine » : chercher une carte proposée Pour trade ou à vendre (quel dresseur la propose) ;
-- messages rapides retirés (les propositions d'échange restent dans « Mes messages »).
-- 039 (2026-11-23) : chaque jeu s'ouvre au grade prévu pour tout le monde (Safari dès Collectionneur, pièce dès
-- Chasseur) ; les comptes « sans délai » (admins, liste du Safari) gardent seulement l'absence d'attente.
-- 040 (2026-11-25) : chaque achat direct du PK shop (booster, item rare, ETB) retire un article du stock, achats faits
-- en mode Admin compris.
-- 041 (2026-11-25) : « Mes messages » : messages envoyés, modifier ou supprimer un message (proposition sans réponse
-- modifiable ou retirée pour les deux, réponse modifiable ou retirée, message reçu retiré de sa liste).
-- 042 (2026-11-25) : PK shop : booster à 10 000 PK, item rare au choix et ETB 30 ans « Bientôt disponible » (fermés).
-- 043 (2026-11-25) : e-mail de félicitations au joueur après un achat direct (booster, item rare, ETB), avec une fiche
-- à renvoyer à contact@dropicards.fr ; il faut aussi la nouvelle fonction « notify » (docs/30 § 9).
-- 044 (2026-11-26) : Safari éclair au délai du grade pour tous (plus de « sans délai » pour les admins, le mode Admin
-- ni la liste safari_free).
-- 045 (2026-11-28) : mode Admin : le grade choisi dans le panneau Admin vaut aussi sur le serveur (pièce et Safari
-- ouverts selon ce grade, tant que le mode Admin est ouvert ; les autres joueurs voient le vrai grade).
-- 029 (annonces Vinted) n'y est pas : il a sa propre installation (docs/42).
-- Il faut 001 à 023 déjà installés (fait le 2026-11-12). Rejouable : sans risque si l'un d'eux est déjà installé.
-- Supabase Studio › SQL Editor › New query › colle TOUT ce fichier › Run. Puis colle 000_verifier.sql › Run : les lignes
-- 024 à 028, 030 à 034 et 037 à 045 doivent être « oui ». Ce fichier est fabriqué à partir de ces scripts
-- (tools/supabase/make_install_024.sh) : ne pas le modifier à la main.
H
  for f in 024 025 026 027 028 030 031 032 033 034 037 038 039 040 041 042 043 044 045; do printf '\n-- ================= %s =================\n' "$(ls ${f}_*.sql)"; cat ${f}_*.sql; done
  printf "\n-- Fin : l'API de Supabase relit la liste des fonctions (sinon l'app ne les voit qu'au redémarrage).\nnotify pgrst, 'reload schema';\n"
} > install_024_a_034.sql.new && mv install_024_a_034.sql.new install_024_a_034.sql && echo "install_024_a_034.sql refait"

# Les derniers seuls (le porteur a déjà installé 024 à 042 le 2026-11-25 ; 036 à part, docs/46). 035 (recharges de PA
# du site, Stripe) est repris ici : rejouable, sans risque s'il est déjà installé.
cd "$(dirname "$0")" && {
  cat <<'H'
-- INSTALLATION EN UNE FOIS des scripts 035 et 043 à 048 (024 à 042 déjà installés le 2026-11-25, 036 le 2026-11-22).
-- 035 (2026-11-19) : recharges de PA payées avec Stripe sur le site (rejouable : sans risque s'il est déjà installé).
-- 043 (2026-11-25) : e-mail de félicitations au joueur après un achat direct (il faut aussi relancer
-- install-notify.sh dans Coolify, docs/30 § 9).
-- 044 (2026-11-26) : Safari éclair au délai du grade pour tous (admins compris).
-- 045 (2026-11-28) : mode Admin : le grade choisi dans le panneau Admin vaut aussi sur le serveur (pièce et Safari).
-- 046 (2026-12-03) : Ma ligue : nouvelle grille des lots de la saison (liste des gagnants dans Studio).
-- 047 (2026-12-04) : alerte « Je la cherche » : notification quand une carte cherchée arrive dans une vitrine.
-- 048 (2026-12-04) : paiements Apple de l'app iPhone (DropiPass et recharges de PA ; guide docs/50).
-- Supabase Studio › SQL Editor › New query › colle TOUT ce fichier › Run. Puis colle 000_verifier.sql › Run : les lignes
-- 035 et 043 à 048 doivent être « oui ». Rejouable. Fichier fabriqué par tools/supabase/make_install_024.sh : ne pas le
-- modifier à la main.
H
  for f in 035 043 044 045 046 047 048; do printf '\n-- ================= %s =================\n' "$(ls ${f}_*.sql)"; cat ${f}_*.sql; done
  printf "\n-- Fin : l'API de Supabase relit la liste des fonctions.\nnotify pgrst, 'reload schema';\n"
} > install_035_043_a_048.sql.new && mv install_035_043_a_048.sql.new install_035_043_a_048.sql && echo "install_035_043_a_048.sql refait"

# 049 et 050 (2026-12-09) : alerte « Je la cherche » à plusieurs dresseurs, puis jeux sans hasard (refus d'Apple).
cd "$(dirname "$0")" && {
  cat <<'H'
-- INSTALLATION EN UNE FOIS des scripts 049 et 050 (001 à 048 déjà installés le 2026-12-04).
-- 049 (2026-12-05) : alerte « Je la cherche » : tous les dresseurs à contacter dans la notification.
-- 050 (2026-12-09) : jeux à PK sans hasard (refus d'Apple) : Booster PK à 100 PK fixes, super booster de 300 PK tous
-- les 5 jours d'affilée, pile ou face remplacé par « Plus ou moins cher ? », nouveau jeu « Mémo des cartes »,
-- Safari éclair sans perte de PK.
-- Supabase Studio › SQL Editor › New query › colle TOUT ce fichier › Run. Puis colle 000_verifier.sql › Run : les lignes
-- 049 et 050 doivent être « oui ». Rejouable. Fichier fabriqué par tools/supabase/make_install_024.sh : ne pas le
-- modifier à la main.
H
  for f in 049 050; do printf '\n-- ================= %s =================\n' "$(ls ${f}_*.sql)"; cat ${f}_*.sql; done
  printf "\n-- Fin : l'API de Supabase relit la liste des fonctions.\nnotify pgrst, 'reload schema';\n"
} > install_049_050.sql.new && mv install_049_050.sql.new install_049_050.sql && echo "install_049_050.sql refait"

# 055 à 060 (2026-12-18 au 2026-12-28) : Safari éclair dès Recrue, Cartes éclair dès Collectionneur ; adresse déjà
# inscrite repérée dès la saisie et e-mail de sécurité ; parrainage validé par l'adresse e-mail seule ;
# vitrine réservée au DropiPass ; temps passé par page ;
# suivi des pubs Apple Ads.
cd "$(dirname "$0")" && {
  cat <<'H'
-- INSTALLATION EN UNE FOIS des scripts 055 à 060 (001 à 054 déjà installés).
-- 055 (2026-12-18) : Safari éclair ouvert dès Recrue, Cartes éclair au grade Collectionneur.
-- 056 (2026-12-20) : adresse déjà inscrite repérée dès la saisie (inscription), e-mail de sécurité au titulaire.
-- 057 (2026-12-21) : parrainage : 200 PL au parrain dès que le filleul valide son adresse e-mail (plus de 3 jours).
-- 058 (2026-12-23) : vitrine réservée au DropiPass (plus ouverte par un grade).
-- 059 (2026-12-26) : temps passé sur chaque page, par joueur, seulement avec son accord.
-- 060 (2026-12-28) : suivi des pubs Apple Ads, du mot-clé à l'abonné (relancer aussi install-attribution.sh, docs/56).
-- Supabase Studio › SQL Editor › New query › colle TOUT ce fichier › Run. Puis colle 000_verifier.sql › Run : les lignes
-- 055 à 060 doivent être « oui ». Rejouable : sans risque si 055 à 059 sont déjà installés. Fichier fabriqué par
-- tools/supabase/make_install_024.sh : ne pas le modifier à la main.
H
  for f in 055 056 057 058 059 060; do printf '\n-- ================= %s =================\n' "$(ls ${f}_*.sql)"; cat ${f}_*.sql; done
  printf "\n-- Fin : l'API de Supabase relit la liste des fonctions.\nnotify pgrst, 'reload schema';\n"
} > install_055_a_060.sql.new && mv install_055_a_060.sql.new install_055_a_060.sql && rm -f install_055_a_059.sql install_055_056.sql install_055_a_057.sql install_055_a_058.sql && echo "install_055_a_060.sql refait"
