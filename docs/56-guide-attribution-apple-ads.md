# Guide : savoir quels joueurs viennent des pubs Apple Ads (PKM-App, vivant)

> 17 décembre 2026. Pour le lancement des pubs Apple Ads prévu le 26 décembre.
> **Mis à jour le 28 décembre 2026** : le tableau est maintenant dans l'app (mode Admin › « Pubs Apple Ads »). Commence par la partie 5.
> But : pour chaque campagne et chaque mot-clé, connaître les installations, les abonnés DropiPass et les achats de PA, et en déduire le coût par abonné.

## 1. Comment ça marche, en bref

1. Au **premier lancement** de l'app iPhone (version **1.2** et suivantes), iOS donne à l'app un « jeton d'attribution ». Il ne contient aucun identifiant publicitaire. Il **ne demande pas** l'autorisation de suivi (la fenêtre « Autoriser … à suivre votre activité »).
2. L'app l'envoie au serveur de Dropicards, avec un numéro d'installation tiré au hasard. Le serveur le transmet à Apple.
3. Apple répond si l'installation vient d'une pub Apple Ads. Si oui, il indique laquelle : campagne, groupe d'annonces, mot-clé, pays et parfois la date du clic.
4. Le serveur range la réponse. Il la relie au compte du joueur dès que celui-ci crée son compte ou se connecte.
5. Dans Studio, une requête affiche par campagne et mot-clé :
   - les installations ;
   - les comptes créés ;
   - les abonnés DropiPass ;
   - les achats de PA ;
   - le revenu sur 30 jours.

Fichiers :
- base : `tools/supabase/054_attribution_apple_ads.sql` ;
- fonction du serveur : `tools/supabase/functions/attribution/` ;
- app : `tools/web/attrib.js` ;
- module natif iPhone : `mobile/ios/App/App/AdAttributionPlugin.swift` ;
- requêtes : `tools/supabase/requetes_apple_ads.sql`.

## 2. Ce que tu dois faire (dans l'ordre)

### Étape 1 : la base (Studio, 1 minute)

1. Supabase Studio › **SQL Editor** › **New query**.
2. Colle tout le fichier `tools/supabase/054_attribution_apple_ads.sql`, puis clique sur **Run**. Tu dois voir « Success ».
3. Colle `tools/supabase/000_verifier.sql`, puis clique sur **Run**. La ligne **054_attribution_apple_ads** doit indiquer **oui**.

### Étape 2 : la fonction du serveur (Coolify, 1 minute)

1. Ouvre Coolify › **Terminal** › **localhost** › **Connect**.
2. Colle cette ligne, puis appuie sur Entrée :

```
curl -fsSL https://raw.githubusercontent.com/XxSpeedTouchxX/pokemon-appli/claude/pokemon-app-mockup-1mxt7p/tools/supabase/functions/install-attribution.sh | bash
```

3. Tu dois voir « OK : fonction « attribution » installée ».
4. Ouvre https://api.dropicards.fr/functions/v1/attribution dans ton navigateur. Tu dois voir `"ok":true`.

Aucune clé à régler : Apple n'en demande pas pour ce service.

### Étape 3 : la nouvelle app iPhone 1.2 (Codemagic, puis Apple)

L'app 1.2 contient un petit module natif qui lit le jeton d'Apple. **Sans une nouvelle fabrication, rien ne marche.** Le site ne peut pas lire ce jeton.

1. Codemagic › **Start new build** (comme pour la 1.1). La version affichée est maintenant **1.2**.
2. Attends « Publishing » en vert. Ensuite, installe la 1.2 par TestFlight et ouvre-la une fois.
3. Dans App Store Connect › ton app › **+** (nouvelle version) › **1.2**, choisis la fabrication, puis **Ajouter pour vérification**.
   - Si la 1.1 (Face ID) **attend encore la vérification d'Apple** : retire-la de la vérification et envoie la 1.2 à sa place. La 1.2 contient aussi Face ID.
   - Si la 1.1 est déjà publiée : envoie simplement la 1.2.
4. Compte 1 à 2 jours de vérification. **Envoie-la au plus tard le 23 décembre** pour qu'elle soit en ligne le 26.

Les joueurs qui installent l'app depuis une pub reçoivent toujours la dernière version publiée. Il faut donc que la 1.2 soit en ligne avant le début des pubs.

### Étape 4 : la fiche « Confidentialité de l'app » sur App Store Connect

App Store Connect › ton app › **Confidentialité de l'app** › **Modifier**. **Une seule réponse change** :

- Coche **Données d'utilisation › Données publicitaires**. Puis réponds :
  - « Ces données sont-elles associées à l'identité de l'utilisateur ? » → **Oui**. On les relie au compte pour compter les abonnés par campagne.
  - « Ces données sont-elles utilisées à des fins de suivi ? » → **Non**. Les données viennent d'Apple, ne sont croisées avec aucune donnée d'une autre société et ne sont partagées avec personne.
  - Finalité → **Analyses**.

Le reste ne change pas. Le numéro d'installation est tiré au hasard par l'app : ce n'est pas un identifiant de l'appareil ni l'identifiant publicitaire (IDFA). Il ne demande pas de case en plus.

La **politique de confidentialité** de dropicards.fr est déjà à jour (17 décembre 2026, rubrique « Origine de l'installation (app iPhone) »).

**Pas de fenêtre de suivi (ATT) à ajouter.** Apple l'écrit lui-même : le service AdServices n'en demande pas.

## 3. Voir les chiffres

Dans l'app : **mode Admin › « Pubs Apple Ads »** (partie 5). Dans Studio, le même tableau en plus court :

```sql
select * from public.ads_report(30);
```

## 4. Bon à savoir

- Seuls les **nouveaux** téléchargements de l'app 1.2 et suivantes sont mesurés. Les joueurs déjà installés avant n'ont pas d'origine.
- Apple garde l'origine **30 jours** après le clic sur la pub. Il peut mettre quelques minutes à la donner : l'app réessaie, de plus en plus rarement, pendant 30 jours (24 h seulement avant le 28 décembre 2026).
- La **date du clic** est parfois vide. Apple ne la donne qu'à certains utilisateurs. Campagne, groupe et mot-clé, eux, sont toujours là.
- Un joueur qui supprime son compte : son installation reste comptée, sans aucun lien avec lui.
- Les chiffres ne voient que l'**app iPhone**. Le site et Android ne sont pas concernés.

## 5. Suivi complet, du mot-clé à l'abonné (28 décembre 2026)

### À faire une fois (3 minutes)

1. **Studio** › SQL Editor › New query. Colle **tout** le fichier `tools/supabase/install_055_a_060.sql`, puis **Run**. Il ne risque rien si 055 à 059 sont déjà installés.
2. Colle `tools/supabase/000_verifier.sql`, puis **Run**. La ligne **060_pubs_apple_ads** doit indiquer **oui**.
3. **Coolify** › Terminal › localhost › Connect. Colle de nouveau la ligne de l'étape 2 de la partie 2 (`install-attribution.sh`). L'adresse https://api.dropicards.fr/functions/v1/attribution doit ensuite afficher `"version":2`.

Pas de nouvelle app à fabriquer. Rien à changer dans la fiche « Confidentialité de l'app » d'Apple : ce sont les mêmes « Données publicitaires », associées à l'identité, sans suivi, pour l'analyse.

### Importer les dépenses et les noms

Apple ne donne à l'app que des numéros, jamais la dépense. Il faut donc importer un rapport d'Apple Ads, par exemple une fois par semaine :

1. ads.apple.com › campagne › **Mots-clés**. Choisis les dates **depuis le début de la campagne**. Affiche les colonnes Campaign ID, Ad Group ID, Keyword ID, Keyword et Spend, puis télécharge le tableau.
2. App › mode Admin › « Pubs Apple Ads » › **Importer un rapport Apple Ads**. Mets les mêmes dates, choisis le fichier, puis **Importer**. S'il manque une colonne, l'app dit laquelle.
3. Pour le groupe Search Match, qui n'a pas de mot-clé : fais de même avec le tableau des **groupes d'annonces**, aux mêmes dates.

Un nouveau rapport remplace l'ancien : rien n'est compté deux fois.

Les noms exacts des colonnes de l'export d'Apple n'ont pas pu être vérifiés sur un vrai fichier. L'app en accepte plusieurs, en français et en anglais.

### Lire le tableau

| Chiffre | Ce que c'est |
|---|---|
| installations | premières ouvertures de l'app reconnues par Apple comme venant de la pub |
| joueurs | nouveaux joueurs avec un compte, comptés une seule fois |
| abonnés | joueurs qui ont **payé** un DropiPass (ni offert, ni essai, ni remboursé) |
| par installation | dépense ÷ installations annoncées par Apple Ads |
| par abonné | dépense ÷ abonnés |
| revenu net | ce qui te reste, estimé : prix ÷ 1,20 (TVA) × 0,85 (commission d'Apple) |
| revenus un autre jour | joueurs qui ont rouvert l'app après le jour de l'installation |
| offre DropiPass vue | seulement chez les joueurs qui ont accepté la mesure d'utilisation |

La ligne **Sans pub** sert à comparer : si les joueurs venus d'un mot-clé reviennent moins et s'abonnent moins que ceux venus sans pub, ce mot-clé coûte trop cher.

### Limites

- Les installations d'avant la version 1.2 de l'app ne pourront jamais être reliées à une pub.
- Celles que l'ancienne version du suivi avait abandonnées sont reprises à la prochaine ouverture de l'app. Apple ne garantit pas de réponse au-delà de 30 jours après le clic.
- Un écart avec Apple Ads est normal : Apple compte les téléchargements, l'app compte les ouvertures.

## Ajout du 26 décembre 2026 : temps passé sur chaque page

L'app mesure le temps par page des joueurs qui l'acceptent (`059_temps_par_page.sql`). Dans App Store Connect › ton app › **Confidentialité de l'app** › Modifier :

- coche **Données d'utilisation › Interactions avec le produit** ;
- à quoi ça sert : **Analyses** seulement ;
- associées à l'identité de l'utilisateur : **Oui** ;
- utilisées pour le suivi : **Non** ;
- enregistre, puis **Publier**. Pas besoin de refabriquer l'app.

Google Play, le jour venu (Sécurité des données) : « Activité dans l'application › Interactions avec l'application », collectées, facultatives, finalité « Analyse ».
