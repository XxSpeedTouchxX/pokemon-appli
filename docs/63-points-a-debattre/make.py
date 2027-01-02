# Fabrique « points-a-debattre.pdf » : python3 make.py (HTML), puis node print.mjs (PDF, Chromium).
# Chaque point : (type, priorité, taille, titre, texte). Type C = constaté dans l'app, I = idée, F = déjà fait mais fermé.
import html, os
H = os.path.dirname(os.path.abspath(__file__))
C, I, F = 'C', 'I', 'F'
S = [
("A", "Prix et cotes", "Le cœur de l'app : si un prix paraît faux, le reste ne compte plus.", [
(C,1,'G',"Le prix « français » mélange toutes les langues","Cardmarket donne une tendance unique pour les versions française, allemande, italienne… Une carte française rare peut donc être mal cotée. Il faut une source par langue : accord PokéItem (en pause), API Cardmarket (demandes fermées) ou fournisseur payant."),
(C,1,'P',"Textes qui ne disent plus la vraie règle","L'accueil dit « Calculé selon les cotes Cardmarket » et la fiche « Moyenne sur le prix du marché », alors que la cote est la tendance Cardmarket, et la moyenne eBay × 0,95 pour 248 cartes. Un texte juste évite les accusations de faux prix."),
(C,2,'M',"Les 248 cotes eBay vieillissent sans prévenir","Elles restent fixes tant que tu ne dis pas le contraire. Proposition : t'alerter quand un relevé a plus de 30 jours ou s'écarte beaucoup de Cardmarket."),
(C,2,'M',"1 823 cartes signalées douteuses par le contrôle du jour","Soit 8 % du catalogue. Traiter d'abord les plus chères et les plus possédées par les joueurs, avec une liste de travail dans le panneau Admin."),
(C,2,'M',"Estimations très nombreuses dans la fiche","Vinted et la plupart des prix gradés sont des calculs, pas des ventes. À débattre : les garder, les replier, ou n'afficher que ce qui vient de vraies ventes."),
(C,2,'P',"Édition 1 française estimée","La cote est une estimation (moitié de l'écart américain). Tu as déjà fixé Lugia à la main : faire de même pour les 20 cartes Édition 1 les plus recherchées."),
(I,2,'P',"Bouton « Ce prix me paraît faux »","Un appui envoie la carte, le prix affiché et la version de l'app. Tes joueurs deviennent ton contrôle qualité."),
(I,2,'M',"« Pourquoi ce prix ? »","Une petite fenêtre : la source, la date, la formule et le nombre de ventes. Répond à la question que tout le monde se pose."),
(I,2,'M',"Alerte de prix","« Préviens-moi si cette carte passe sous 50 € » ou « si ma carte prend 20 % ». Forte raison de revenir, et bon avantage DropiPass."),
(I,2,'M',"Hausses et baisses de ma collection","Les 5 cartes qui ont le plus monté ou baissé cette semaine. Explique la courbe de l'accueil, qui aujourd'hui baisse sans dire pourquoi."),
(I,3,'M',"Prix sortie contre prix du jour pour le scellé","Étendre à tous les produits le calcul « acheté 55,99 €, vaut 68 € », aujourd'hui limité à quelques dizaines de produits."),
]),
("B", "Scan", "La première chose qu'un nouveau joueur essaie.", [
(C,1,'M',"Aucune mesure sur de vrais téléphones","La rapidité et la justesse sont mesurées sur ordinateur, avec des cartes simulées. Il faut une séance avec 50 vraies cartes, sur iPhone et sur Android, et noter chaque erreur."),
(C,2,'M',"Reflets sous toploader encore difficiles","Nettement amélioré, mais un reflet vif fait encore échouer la lecture dans les essais."),
(C,2,'P',"Multi-scan : langue à choisir à la main","Le scan simple reconnaît la langue, pas le multi-scan."),
(I,2,'P',"Bilan de la séance de scan","« 12 cartes scannées, 84 € », avec la liste et la possibilité d'en retirer. Très satisfaisant, et facile à partager."),
(I,3,'G',"Scan du scellé par code-barres","Ajouter un ETB ou un display en scannant la boîte. Il faut trouver une source fiable des codes-barres."),
(I,3,'M',"Reconnaître l'étiquette d'une carte gradée","Lire PSA 10 ou PCA 9,5 directement sur le boîtier au lieu de le saisir."),
]),
("C", "Classeur et collection", "Ce que le joueur possède, et ce qu'il perdrait s'il partait.", [
(C,1,'P',"Vérifier que la sauvegarde en ligne fonctionne","Le classeur en ligne demande l'installation d'un script sur le serveur (065). À contrôler avec un compte test : vider le téléphone, se reconnecter, tout retrouver."),
(C,1,'M',"Le prix payé n'est plus demandé","L'ajout ne demande plus combien la carte a coûté : impossible de dire « tu as gagné 120 € ». Il reste possible de le saisir après coup, en modifiant l'ajout, mais personne n'y pense. Proposition : un champ facultatif et replié."),
(I,2,'M',"Statistiques de ma collection","Nombre de cartes par rareté, par série, par langue, valeur moyenne, carte la plus chère, extensions terminées."),
(I,2,'M',"Coût pour finir une extension","L'anneau affiche déjà « Il te manque ». Ajouter la liste d'achat triée par prix, avec les liens, et un objectif affiché sur l'accueil."),
(I,2,'M',"Inventaire pour l'assurance","Un PDF daté avec photos, états et valeurs, utile en cas de vol ou de dégât. Bon argument pour le DropiPass."),
(I,2,'M',"Partager son classeur en image","Une belle image de 9 cartes avec la valeur et le logo, prête pour TikTok ou Instagram. Publicité gratuite."),
(I,2,'P',"Liste de mes doubles","À envoyer à un ami en un appui, même sans rouvrir la vitrine d'échange."),
(I,3,'P',"Corbeille de 30 jours","Récupérer une carte retirée par erreur ; aujourd'hui, l'annulation ne dure que quelques secondes."),
(I,3,'M',"Plusieurs classeurs","« Mes Dracaufeu », « À vendre », « Classeur de mon fils »."),
(I,3,'P',"Où est rangée ma carte","« Classeur 2, page 14 » ou « Boîte ETB ». Simple, et apprécié dès 500 cartes."),
]),
("D", "Écrans et navigation", "Ce qui gêne l'œil ou fait chercher.", [
(C,1,'P',"Le bouton du scan recouvre des boutons","Sur l'accueil, à l'ouverture, il passe devant « Mes cartes » et « Mes produits scellés ». Remonter le contenu ou réduire le logo du classeur suffirait."),
(C,2,'M',"Barre du bas sans aucun mot","5 icônes sans nom : un nouveau ne devine pas que les deux dresseurs mènent à la ligue et au calendrier. À tester : un mot sous l'icône active."),
(C,2,'M',"En-tête chargé","Deux soldes, une pastille, un badge 2XP, l'emblème, le logo et l'avatar en haut de chaque onglet. Avec la barre du bas, près d'un quart de l'écran est pris. À tester : en-tête réduit quand on descend."),
(C,2,'P',"La recherche a quitté l'accueil","Pour chercher une carte, il faut savoir qu'on va dans « Toutes les séries ». Une petite loupe en haut, sur tous les onglets, réglerait la question."),
(C,2,'M',"Accueil long, ordre à revoir","Valeur, points, classeur, boutiques, pré-gradation. Pour un joueur sans DropiPass, les deux dernières rubriques sont verrouillées."),
(C,2,'P',"Textes très petits","Sur l'accueil, environ un quart du texte est écrit en moins de 12 pixels (axes, légendes, prix sous les cartes). Difficile après 45 ans."),
(C,2,'M',"Fiche d'une carte très longue","Prix, annonces, historique, états, gradation : plusieurs écrans à faire défiler. À débattre : des onglets « Prix », « Historique », « Gradé »."),
(C,3,'P',"Textes dépassés dans les Réglages","L'aide des fonds animés parle encore du « Marché » et de « Territoire », deux onglets qui n'existent plus."),
(C,3,'P',"Fonds de carte par langue : ton choix attendu","Variantes K, L, M et N proposées hier, pour mieux mettre la carte en valeur."),
(I,3,'G',"Version tablette et ordinateur","Aujourd'hui, l'app reste une colonne de téléphone. Utile surtout pour trier une grande collection."),
]),
("E", "Arrivée d'un nouveau joueur", "Les cinq premières minutes décident de tout.", [
(C,1,'M',"Trop de choses à comprendre","PK, PA, PL, grades, 2XP, DropiPass, saison : trois monnaies et quatre systèmes. À débattre : n'afficher les PL et la ligue qu'après quelques jours d'utilisation."),
(C,1,'M',"Didacticiel de 15 étapes","Long pour une première visite. Proposition : 4 étapes au départ, puis une bulle la première fois qu'on ouvre chaque page."),
(C,2,'P',"Mesurer où les gens abandonnent","Tu as déjà « Temps par page ». Il manque l'entonnoir : premier écran, 3 cartes scannées, compte créé, didacticiel fini, retour le lendemain."),
(C,2,'P',"La question sur la mesure arrive tôt","« Tu nous aides à améliorer Dropicards ? » s'ajoute aux demandes de caméra, de position et de notifications. Les espacer sur plusieurs jours."),
(I,2,'M',"Connexion avec Apple et Google","Un appui au lieu d'une adresse et d'un mot de passe. Moins d'abandons, moins de mots de passe oubliés."),
(I,2,'P',"Glossaire","Near Mint, ETB, AR, ALT, reverse, display : un appui sur le mot donne l'explication."),
]),
("F", "Ce qui est affiché mais fermé", "Beaucoup de portes montrent « bientôt ». Il faut choisir : ouvrir, dater ou cacher.", [
(F,1,'M',"Saison 1 de la ligue","Attend 100 dresseurs. À débattre : démarrer à 30, ou lancer une saison d'essai avec un petit lot."),
(F,1,'P',"PK shop : 2 articles sur 3 fermés","Item semi-rare et item rare sont en « Bientôt disponible ». Les cacher donnerait une boutique plus nette."),
(F,1,'M',"Giveaway construit, pas ouvert","Il attend le règlement relu par l'avocat, puis ton ouverture dans le panneau Admin."),
(F,2,'P',"Ventes fermées sur le site","Le DropiPass s'achète seulement dans l'app iPhone (et Android une fois la nouvelle version publiée). Sur le site, tu gardes presque tout le prix : à rouvrir ?"),
(F,2,'M',"Vitrine et échanges entre joueurs","Construits puis mis de côté. C'est la fonction qui crée une communauté ; elle demande de la modération. À reprendre cette année ?"),
(F,2,'P',"Tickets de tirage retirés","Même question : les supprimer pour de bon ou les rouvrir avec un règlement."),
(F,2,'P',"Une seule boutique partenaire","« La vitrine de nos partenaires » ne contient que PokéPépites. Viser 5 partenaires, ou ranger la rubrique ailleurs en attendant."),
(F,3,'P',"Badges « Version Proto »","La pré-gradation et le multi-scan les portent encore alors qu'ils sont vendus dans le DropiPass. Quel résultat faut-il atteindre pour les retirer ?"),
]),
("G", "Jeux, points et Pokédex", "Ce qui fait revenir chaque jour.", [
(C,2,'P',"15 000 PK pour un booster : atteignable ?","Le Booster PK en donne 100 par ouverture : il en faut 150 pour un booster réel. À recalculer avec les vrais gains de tes joueurs, visibles dans le panneau Admin."),
(C,2,'M',"Les PK ne servent qu'au PK shop, réservé aux abonnés","Un joueur gratuit gagne des PK qu'il ne peut pas dépenser ; ils comptent seulement pour son grade. Lui donner au moins un petit achat possible."),
(C,2,'P',"Grades hauts très lointains","Grand maître demande 200 000 PK et les 171 Pokémon. Vérifier combien de joueurs atteignent Collectionneur après un mois."),
(C,3,'P',"Un jour oublié coûte cher","La série de connexion repart en arrière. Un « joker » par mois éviterait de perdre un joueur régulier parti en vacances."),
(I,2,'M',"Mini-jeu lié aux vraies cotes","« Cote de demain » : deviner si une carte va monter ou baisser. Il relie le jeu au cœur de l'app, sans hasard pur."),
(I,2,'M',"Défis de la semaine","« Scanne 5 cartes Eau », « Termine une page ». Récompense en PA, sans coût pour toi."),
(I,3,'M',"Étendre le Pokédex","Après les 171, plus rien à débloquer. Prévoir la 2ᵉ génération, par petites vagues."),
(I,3,'P',"Historique complet des points","Voir d'où vient chaque PK et chaque PA ; règle beaucoup de questions au support."),
]),
("H", "DropiPass et revenus", "Ce qui doit payer le serveur, les lots et la publicité.", [
(C,1,'P',"Onze avantages, lequel fait acheter ?","Aucun n'est mis en avant. Regarder quel verrou est touché juste avant un abonnement, puis placer celui-là en premier."),
(C,1,'P',"Des abonnés qui annulent pendant l'essai","Mesurer combien passent de l'essai gratuit au paiement, et leur demander pourquoi en une question."),
(C,2,'P',"Lots accessibles pendant l'essai gratuit","Le PK shop s'ouvre dès l'essai. Réserver les lots physiques au premier paiement évite les comptes créés pour un booster."),
(C,2,'P',"Nombre de lots lié au nombre d'abonnés","Ta feuille de calcul donnait un seuil d'environ 80 abonnés payants. Écrire la règle : tant d'abonnés, tant de lots."),
(C,2,'P',"Part réelle prise par Apple","Vérifier l'inscription au programme pour petites entreprises : 15 % au lieu de 30 %. Gain immédiat, sans rien changer dans l'app."),
(I,2,'M',"Trop de verrous, ou pas assez ?","Radar, historique, pré-gradation, multi-scan, PK shop et calendrier (au début) sont fermés. Essayer d'en offrir un par semaine pour donner envie."),
(I,2,'P',"Liens affiliés eBay","Le compte d'affiliation peut rapporter sur les annonces déjà affichées, sans rien demander au joueur."),
(I,3,'M',"Offrir un DropiPass à un ami","Carte cadeau, utile à Noël et pour les anniversaires."),
]),
("I", "Notifications et retour dans l'app", "Sans rappel, un joueur oublie.", [
(C,1,'G',"Les apps iPhone et Android ne reçoivent pas les notifications","L'envoi du serveur ne fonctionne que pour le site ajouté à l'écran d'accueil. Dans les apps des stores, il manque le module natif d'Apple et de Google. C'est, pour moi, le plus gros manque pour faire revenir les joueurs."),
(I,2,'P',"Récapitulatif du dimanche","« Ta collection : +34 € cette semaine, ta carte star : Pikachu-ex. » Une notification utile plutôt qu'un rappel de jeu."),
(I,2,'M',"Sorties de la semaine","Rappel automatique la veille d'une sortie pour tous ceux qui l'acceptent, pas seulement ceux qui ont touché la cloche."),
(I,3,'G',"Widget sur l'écran d'accueil","La valeur de la collection visible sans ouvrir l'app."),
]),
("J", "Technique et fiabilité", "Ce qui peut casser sans prévenir.", [
(C,1,'M',"1 014 visuels dépendent d'un service qui change","811 viennent de pokemontcg.io, dont l'arrêt est annoncé pour le 1ᵉʳ mars 2027, et 203 de Scrydex, son successeur. Il faut une solution avant cette date, sinon ces cartes risquent de perdre leur image."),
(C,1,'M',"Aucun rapport de bug automatique","Quand l'app plante chez un joueur, tu ne le sais pas. Un suivi des erreurs sans donnée personnelle te donnerait la liste chaque matin."),
(C,1,'P',"Pas de site d'essai","Chaque modification part directement chez tous les joueurs. Un deuxième site, privé, permettrait de valider sur ton téléphone avant."),
(C,1,'P',"Tester la restauration de la base","Une sauvegarde jamais restaurée n'est pas une vraie sauvegarde. À faire une fois, puis tous les trois mois."),
(C,1,'P',"Liste des installations en attente","Plusieurs scripts et fonctions du serveur dépendent de toi (071 à 074, e-mails, Google). Faire un contrôle unique avec le script de vérification."),
(C,2,'M',"Tests faits sur Chrome, pas sur Safari","Plusieurs soucis n'apparaissaient que sur iPhone (défilement, sons, zones floues). Ajouter les tests sur le moteur de Safari."),
(C,2,'G',"L'app grossit","Le programme pèse 2 Mo (0,6 Mo transmis), plus 3 Mo de catalogue. Charger le scan, le Radar et l'Admin seulement quand on les ouvre."),
(C,2,'P',"Tout dépend d'une seule personne","Les mots de passe, clés et accès sont chez toi seul. Prévoir un accès de secours pour une personne de confiance."),
(C,3,'P',"Projet très lourd","Le dépôt dépasse 500 Mo, dont 111 Mo de vidéos. Les ranger ailleurs accélérerait le travail."),
]),
("K", "Catalogue et visuels", "", [
(C,2,'M',"Photos du scellé","@@SC@@ produits scellés sur 2 410 n'ont pas de photo et affichent le logo de l'extension ou un dessin."),
(C,2,'P',"55 cartes sans aucun visuel","Petits jeux promotionnels surtout. Solution possible : une photo prise par un joueur et validée par toi."),
(C,2,'M',"Reverse et versions spéciales","Une carte normale et sa version reverse ne sont pas deux entrées séparées dans le classeur. Indispensable pour les collectionneurs qui visent le set complet."),
(C,3,'P',"Extensions japonaises à ajouter à la main","Chaque nouvelle sortie doit être inscrite dans une liste. Prévoir un rappel automatique."),
(I,3,'G',"Extensions japonaises complètes","Une vraie page par extension japonaise, pas seulement le prix et le visuel de la version japonaise."),
]),
("L", "Boutiques, calendrier et communauté", "", [
(C,2,'M',"Les chances de stock sont des estimations","Le Radar affiche des pourcentages sans information réelle de la boutique. À débattre : garder, rendre plus discret, ou remplacer par des signalements de joueurs."),
(I,2,'M',"« J'en ai trouvé ici »","Un joueur signale un stock en un appui, visible 24 heures. Donne enfin une information réelle au Radar."),
(I,2,'P',"Filtre « Ouvert maintenant » et boutiques favorites","Les horaires sont déjà dans les données."),
(C,3,'P',"Calendrier tenu à la main","Un contrôle automatique existe le lundi, mais les nouvelles sorties sont saisies une par une."),
(C,2,'P',"Faire vivre le Discord","Le lien est en place. Il faut des salons, des règles et au moins un modérateur avant d'y envoyer du monde."),
]),
("M", "Juridique et confiance", "À régler avant de faire venir beaucoup de monde.", [
(C,1,'P',"Médiateur manquant dans les conditions de vente","La page publique affiche encore « [à compléter par l'éditeur avant publication] » alors que le DropiPass est en vente. L'adhésion à un médiateur est obligatoire pour vendre à des particuliers."),
(C,1,'G',"Droits Pokémon","Noms, visuels, grades et sprites. Tu assumes ce choix, mais un avis écrit d'avocat reste le premier filet de sécurité si l'app grandit."),
(C,1,'M',"Règlements de la ligue et du giveaway","À faire relire avant le premier lot. Un tirage réservé à des abonnés payants mérite un avis précis."),
(C,2,'P',"Marque « Dropicards »","Vérifier qu'elle est libre et la déposer à l'INPI."),
(C,2,'P',"Prix américains de TCGplayer","Leurs conditions demandent un accord écrit. Choix déjà assumé ; à rediscuter si l'app gagne de l'argent."),
(I,2,'P',"Bouton « Télécharger mes données »","Un droit prévu par la loi (RGPD). Aujourd'hui, il faut écrire un e-mail."),
(I,2,'P',"Aide et questions fréquentes dans l'app","Une page courte éviterait beaucoup de messages : prix, état des cartes, DropiPass, lots."),
]),
("N", "Faire connaître l'app", "", [
(C,1,'P',"Parler à 10 utilisateurs","Noté « non fait » dans les documents du projet. Dix appels de 15 minutes apprendraient plus que dix nouvelles fonctions."),
(C,1,'P',"Trois chiffres à suivre chaque semaine","Nouveaux comptes, joueurs encore là après 7 jours, abonnés payants. Le reste est secondaire."),
(C,2,'P',"Bilan des publicités Apple","Décider à date fixe : continuer, changer les mots-clés ou arrêter, selon le coût par abonné."),
(I,2,'M',"Vidéos courtes régulières","Une carte, son prix, une surprise. Deux par semaine, avec un modèle toujours identique."),
(I,2,'P',"Avis sur les stores","La fenêtre à étoiles est prête ; elle demande de publier les versions iPhone 1.5 et Android 1.2."),
(I,3,'M',"Belgique, Suisse, Luxembourg","L'app Android y est publiée, mais le Radar ne connaît que les boutiques de France."),
]),
]
TOP = ["A1","I1","J1","C1","E1","F1","H1","J3","M1","N1"]
WHY = {"A1":"c'est la promesse de l'app","I1":"sans cela, personne ne revient","J1":"il y a une date limite : 1ᵉʳ mars 2027","C1":"perdre une collection ferait partir un joueur","E1":"c'est le premier frein d'un nouveau","F1":"trop de « bientôt » fait inachevé","H1":"pour savoir quoi vendre","J3":"pour ne plus tester en direct chez les joueurs","M1":"obligatoire pour vendre","N1":"pour savoir si on va dans le bon sens"}
Q = ["Dropicards est d'abord une app de prix, ou d'abord un jeu ? L'accueil doit suivre la réponse.",
"Le prix français séparé : on relance PokéItem, on paie un fournisseur, ou on assume le prix Cardmarket actuel ?",
"Que doit-on fermer ou cacher pour que l'app paraisse finie ?",
"Trois monnaies (PK, PA, PL) : peut-on en supprimer une ?",
"Le PK shop réservé aux abonnés : que peut espérer un joueur gratuit ?",
"Les échanges entre joueurs : cette année, ou jamais ?",
"Pendant un mois, arrête-t-on les nouveautés pour ne faire que réparer et simplifier ?",
"À partir de combien d'abonnés ouvre-t-on plus de lots ?"]
e = html.escape
pts = {k+str(i+1): p for k,_,_,l in S for i,p in enumerate(l)}
n = len(pts); cnt = {t: sum(p[0]==t for p in pts.values()) for t in 'CIF'}; p1 = sum(p[1]==1 for p in pts.values())
TY = {'C':'Constaté','I':'Idée','F':'Fermé'}; SZ = {'P':'Petit','M':'Moyen','G':'Gros'}; PR = {1:'Urgent',2:'Important',3:'Confort'}
def build(sc):
    o = []
    o.append(f'''<section class="cover"><img src="logo.png" class="logo"><h1>Le point complet sur l'app</h1><p class="lead">{n} points à débattre, pour décider de la suite</p>
<div class="k"><div><b>{cnt['C']}</b>points constatés dans l'app</div><div><b>{cnt['F']}</b>choses prêtes mais fermées</div><div><b>{cnt['I']}</b>idées nouvelles</div><div><b>{p1}</b>points urgents</div></div>
<h2>Par quoi commencer</h2><table class="top">''' + ''.join(f'<tr><td class="id">{k}</td><td><b>{e(pts[k][3])}</b></td><td>{e(WHY[k])}</td></tr>' for k in TOP) + '''</table>
<p class="foot">Établi le 2 janvier 2027, version 560 de l'app.</p></section>''')
    o.append('''<section class="pg"><h2>Comment s'en servir</h2><p>Lis chaque point et coche : <b>Oui</b> (on le fait), <b>Plus tard</b> ou <b>Non</b>. La ligne sert à noter ton avis. Tu peux ensuite me répondre avec les numéros, par exemple : « A1 oui, E2 plus tard, F2 non ».</p>
<table class="leg"><tr><td><i class="t C">Constaté</i></td><td>vu dans l'app, dans ses données ou dans les documents du projet</td></tr><tr><td><i class="t F">Fermé</i></td><td>déjà construit, mais pas ouvert aux joueurs</td></tr><tr><td><i class="t I">Idée</i></td><td>nouveauté proposée, rien n'est commencé</td></tr><tr><td>Petit, Moyen, Gros</td><td>quantité de travail ; je donnerai une durée pour les points que tu retiens</td></tr></table>
<h2>Les 8 questions de fond</h2><p>Elles pèsent plus que toutes les lignes qui suivent. Mieux vaut commencer par elles.</p><ol class="q">''' + ''.join(f'<li>{e(q)}<span></span></li>' for q in Q) + '''</ol>
<h2>Ce qui marche bien et qu'il ne faut pas casser</h2><p>Le catalogue (21 545 cartes, toutes avec un prix, dans 3 langues), la mise à jour chaque nuit, le scan sans envoi de photo, l'historique des prix, la fiche d'une carte et l'identité visuelle. L'accueil s'ouvre en environ une seconde sur mon ordinateur de test.</p></section>''')
    o.append('''<section class="pg shots"><h2>Trois écrans à regarder ensemble</h2><div class="sh"><figure><img src="s1.png"><figcaption><b>Accueil.</b> Le scan couvre les deux onglets du classeur (D1). Le texte sous la courbe n'est plus exact (A2). La baisse n'est pas expliquée (A10).</figcaption></figure><figure><img src="s2.png"><figcaption><b>Jeux.</b> Clair et bien rangé. Mais les PK gagnés ici ne peuvent pas être dépensés sans DropiPass (G2).</figcaption></figure><figure><img src="s3.png"><figcaption><b>PK shop.</b> Le premier article est réservé aux abonnés, les deux suivants ne sont pas encore ouverts (F2).</figcaption></figure></div><p class="small">Captures faites sur la version de test, avec une collection de démonstration.</p></section>''')
    for k,t,sub,l in S:
        o.append(f'<section class="grp"><div class="hd"><div class="gh"><h2><span>{k}</span>{e(t)}</h2>' + (f'<p>{e(sub)}</p>' if sub else '') + '</div>')
        for i,(ty,pr,sz,ti,tx) in enumerate(l):
            o.append(f'''<div class="it p{pr}"><div class="id">{k}{i+1}</div><div class="bd"><h3>{e(ti)}</h3><p>{e(tx.replace('@@SC@@',sc))}</p><div class="nt"><span>Oui</span><span>Plus tard</span><span>Non</span><i></i></div></div><div class="sd"><div><i class="t {ty}">{TY[ty]}</i></div><div class="pr{pr}">{PR[pr]}</div><div class="sz">{SZ[sz]}</div></div></div>''' + ('</div>' if i == 0 else ''))
        o.append('</section>')
    o.append('<section class="grp last"><div class="gh"><h2><span>+</span>Tes propres points</h2><p>Ce que tu as remarqué et qui n\'est pas dans la liste.</p></div>' + '<div class="ln"></div>'*9 + '</section>')
    css = '''@font-face{font-family:S;font-weight:700;src:url(../../web/fonts/sora-latin-700-normal.woff2)}''' + ''.join(f"@font-face{{font-family:J;font-weight:{w};src:url(../../web/fonts/plus-jakarta-sans-latin-{w}-normal.woff2);unicode-range:U+0-FF,U+131,U+152-153,U+2BB-2DC,U+2000-206F,U+20AC}}@font-face{{font-family:J;font-weight:{w};src:url(../../web/fonts/plus-jakarta-sans-latin-ext-{w}-normal.woff2);unicode-range:U+100-130,U+132-151,U+154-2BA,U+1D00-1DBF,U+1E00-1E9F}}" for w in (400,600,700)) + '''
@page{size:A4;margin:15mm 14mm 16mm}*{box-sizing:border-box}body{margin:0;font:400 10pt/1.42 J,sans-serif;color:#1b2233}h1,h2{font-family:S,sans-serif;font-weight:700;margin:0;text-wrap:balance}p{margin:0}
.cover,.pg{break-after:page}.cover .logo{height:19mm;background:#22252e;padding:4mm 6mm;border-radius:4mm}h1{font-size:28pt;line-height:1.1;margin-top:10mm}.lead{font-size:14pt;margin:3mm 0 8mm;color:#4a5368}
.k{display:grid;grid-template-columns:repeat(4,1fr);gap:4mm;margin-bottom:10mm}.k div{border-top:1mm solid #ffd000;padding-top:2.5mm;font-size:9.5pt;color:#4a5368}.k b{display:block;font:700 24pt/1.1 S;color:#1b2233}
h2{font-size:15pt;margin-bottom:3mm}table{border-collapse:collapse;width:100%}td{padding:2.1mm 3mm 2.1mm 0;border-bottom:.2mm solid #d9dde6;vertical-align:top}.top .id{width:11mm;font-weight:700;color:#7a5f00}.top td:last-child{color:#4a5368;width:66mm}.foot{margin-top:8mm;font-size:9pt;color:#6a7285}
.pg h2{margin-top:9mm}.pg h2:first-child{margin-top:0}.leg{margin-top:4mm}.leg td:first-child{width:42mm;font-weight:600}.q{margin:4mm 0 0;padding-left:6mm}.q li{margin-bottom:2.5mm;font-weight:600;break-inside:avoid}.q span{display:block;border-bottom:.2mm dotted #8b93a5;height:6.5mm}
.sh{display:grid;grid-template-columns:repeat(3,1fr);gap:6mm;margin-top:5mm}figure{margin:0}.sh img{width:100%;border-radius:4mm;display:block}figcaption{margin-top:3mm;font-size:9.5pt}.small{font-size:9pt;color:#6a7285;margin-top:7mm}
.grp{margin-bottom:9mm}.gh{break-after:avoid;border-bottom:.6mm solid #1b2233;padding-bottom:2mm;margin-bottom:1mm}.gh h2{margin:0;display:flex;gap:3mm;align-items:center}.gh h2 span{background:#ffd000;border-radius:1.5mm;min-width:8mm;text-align:center;padding:0 1.5mm}.gh p{color:#4a5368;margin-top:1mm}
.it{display:grid;grid-template-columns:10mm 1fr 27mm;gap:3mm;padding:3mm 0 2.6mm;border-bottom:.2mm solid #d9dde6;break-inside:avoid}.it .id{font-weight:700;color:#7a5f00}.it h3{font:700 10.5pt/1.3 J;margin:0 0 .8mm}.it p{font-size:9.5pt;color:#333c50}.nt{display:flex;gap:4mm;align-items:flex-end;margin-top:1.6mm;font-size:9pt}.nt i{flex:1;border-bottom:.2mm dotted #8b93a5;height:5.5mm}
.sd{font-size:8.5pt;line-height:1.55}.t{font-style:normal;font-weight:700;border-radius:1mm;padding:.3mm 1.6mm;font-size:8pt}.t.C{background:#e4e9f5;color:#26365f}.t.I{background:#def3e6;color:#175a35}.t.F{background:#fbe3d8;color:#85340f}.pr1{font-weight:700;color:#b3261e;margin-top:.8mm}.pr2{font-weight:600;margin-top:.8mm}.pr3{color:#6a7285;margin-top:.8mm}.sz{color:#4a5368}
.last{break-inside:avoid}.hd{break-inside:avoid}.nt span:before{content:"";display:inline-block;width:2.6mm;height:2.6mm;border:.3mm solid #1b2233;border-radius:.5mm;margin-right:1.6mm;vertical-align:-.3mm}.ln{border-bottom:.2mm dotted #8b93a5;height:10mm}'''
    return f'<!doctype html><html lang="fr"><meta charset="utf-8"><title>Dropicards : le point complet sur l\'app</title><style>{css}</style><body>{"".join(o)}</body></html>'
import json
s=json.load(open(H+'/../../web/data/sealed.json'));fi=s['fields'];a,b=fi.index('photo'),fi.index('imgUrl');g=lambda p,i:p[i] if i<len(p) else None
sc=sum(not g(p,a) and not g(p,b) for p in s['products'])
open(H+'/page.html','w').write(build(f'{sc:,}'.replace(',',' ')));print(n,cnt,p1,sc)
