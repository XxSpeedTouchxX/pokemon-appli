# Guide : notifications dans les apps iPhone et Android, récapitulatif du dimanche et widget (PKM-App, vivant)

*2027-01-02 · pour le porteur, sans jargon · points I1, I2 et I4 de la liste du 2 janvier.*

> **À retenir.** Le code est prêt. Il reste ce que seul ton compte Google, Apple ou ton serveur peut faire : environ 45 minutes, dans l'ordre ci-dessous. **Coût : 0 €.** Ne colle jamais une clé dans une conversation ni dans le dépôt : seulement dans Coolify. Une seule exception : le fichier `google-services.json`, qui n'est pas une clé secrète (il est dans chaque app téléchargée).

## Ce que voit le joueur

- **Notifications** : les mêmes que sur le site (jeux prêts, PA du jour, relances, sorties suivies), dans les vraies apps, même fermées. Il touche Mon profil › Notifications › « Autoriser les notifications », ou accepte quand il suit une sortie.
- **Récapitulatif du dimanche**, entre 18 h et 21 h : « Ta collection : +34 € cette semaine », puis « Elle vaut 1 234 €. Ta carte star : Pikachu-ex (+8,00 €). » Seuls les prix comptent, jamais les achats. Une case le coupe dans Mon profil › Notifications. Montants masqués dans l'app : aucun montant dans le message.
- **Widget « Ma collection »** : valeur, variation sur 7 jours, courbe et date des prix, sans ouvrir l'app. iPhone : petit, moyen et écran verrouillé. Android : taille réglable. Mis à jour environ toutes les 6 heures.

## Étape 1 · Google (10 min)

1. **console.firebase.google.com** › **Ajouter un projet** (ou « Créer un projet ») › choisis « Ajouter Firebase à un projet Google Cloud », puis le projet **dropicards** qui existe déjà. Google Analytics : **non**.
2. Dans le projet : **Ajouter une application** › icône **Android** › nom du package `fr.dropicards.app` › **Enregistrer l'application** › **Télécharger google-services.json**. Passe les autres écrans.
3. Dépose ce fichier `google-services.json` dans la conversation du projet : Claude l'ajoute à l'app Android. **Sans lui, l'app Android ne reçoit aucune notification** (le widget, lui, marche).
4. **console.cloud.google.com** › projet dropicards › **IAM et administration** › **IAM** › **Accorder l'accès** : adresse `serveur-dropicards@dropicards.iam.gserviceaccount.com`, rôle **Administrateur de l'API Firebase Cloud Messaging** (en anglais « Firebase Cloud Messaging API Admin ») › **Enregistrer**. La clé déjà dans Coolify (`GOOGLE_PLAY_KEY`) sert aussi à cela : rien d'autre à créer.

## Étape 2 · Apple (5 min)

1. **developer.apple.com/account** › **Certificates, Identifiers & Profiles** › **Keys** › **+**.
2. Nom : `Dropicards notifications`. Coche **Apple Push Notifications service (APNs)** › **Configure** › environnement **Sandbox & Production**, type **Team Scoped (All Topics)** › **Save** › **Continue** › **Register**.
3. Note le **Key ID** (10 caractères) et touche **Download** : le fichier `AuthKey_….p8` ne se télécharge **qu'une fois**. Garde-le en lieu sûr.

## Étape 3 · Ton serveur (15 min)

1. **Supabase Studio** › SQL Editor › New query : colle tout `tools/supabase/085_recap_dimanche.sql` › **Run**, puis `000_verifier.sql` › **Run** : la ligne `085_recap_dimanche` doit dire « oui ».
2. **Coolify** › Supabase › **Edit Compose File** : dans `supabase-edge-functions:`, sous `- GOOGLE_PLAY_KEY=${GOOGLE_PLAY_KEY}`, ajoute ces deux lignes, alignées pareil :

```yaml
      - APNS_KEY=${APNS_KEY}
      - APNS_KEY_ID=${APNS_KEY_ID}
```

3. **Environment Variables** : `APNS_KEY` = tout le contenu du fichier `.p8` (ouvert avec le Bloc-notes, lignes BEGIN et END comprises) ; `APNS_KEY_ID` = le Key ID. Enregistre, puis **Restart** (comptes coupés environ une minute).
4. **Coolify › Terminal** › « localhost » › **Connect**, puis :

```bash
curl -fsSL https://raw.githubusercontent.com/XxSpeedTouchxX/pokemon-appli/claude/pokemon-app-mockup-1mxt7p/tools/supabase/functions/install-push.sh | bash
```

Les deux dernières lignes doivent dire « OK : clé apple acceptée » et « OK : clé google acceptée ». Sinon, envoie à Claude la ligne « À FAIRE » : elle ne montre aucun secret. Une clé Apple toute neuve peut demander un quart d'heure.

**Dès cette étape**, le récapitulatif du dimanche marche pour les joueurs qui ont déjà autorisé les notifications sur dropicards.fr.

## Étape 4 · iPhone, version 1.5 (10 min, puis l'attente d'Apple)

1. **Codemagic** › pokemon-appli › **Start new build** › branche `claude/pokemon-app-mockup-1mxt7p`, « App iPhone (TestFlight) ». Il active lui-même les notifications et crée l'identifiant du widget chez Apple.
2. Installe cette version par **TestFlight** : autorise les notifications, touche « Envoyer une notification de test », ajoute le widget (appui long sur l'écran d'accueil › **+** ou **Modifier** › Dropicards).
3. **App Store Connect** › version **1.5** › choisis la fabrication › **Envoyer pour vérification**.

## Étape 5 · Android, version 1.2.0 (10 min, puis l'attente de Google)

À faire **après** que Claude a ajouté `google-services.json` (étape 1).

1. GitHub › **Actions** › **App Android (Google Play)** › **Run workflow** › version `1.2.0` ; télécharge le fichier `…-signe`.
2. **Play Console** › Tests internes › dépose le `.aab`, essaie-le sur un vrai téléphone, puis passe-le en production.
3. Play Console › **Sécurité des données** : déclare « Identifiants de l'appareil ou autres identifiants » (l'adresse d'envoi des notifications), collectés, non partagés, pour le fonctionnement de l'app.

## Fichiers (pour Claude)

- Base : `tools/supabase/085_recap_dimanche.sql` ; tests `tests/test_085.sql`.
- Serveur : `functions/push/index.ts` (APNs, FCM v1, calcul du récapitulatif, `/push/check`) ; tests `functions/push/test.mjs`.
- App : `tools/web/notif.js` (module PushNotifications), `tools/web/recap.js` (valeur, rappels, widget), `start.js` (`alertsPlan`) ; tests `e2e/t-natif.mjs`.
- iPhone : `WidgetPlugin.swift`, `mobile/ios/App/Widget/` ; valeur partagée par le trousseau `fr.dropicards.partage`. Android : `WidgetPlugin.java`, `ValeurWidget.java`.
- Vérifications GitHub : `ios-check.yml` et `android-check.yml` (images du widget dans Artifacts).
