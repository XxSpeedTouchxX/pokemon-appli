# Guide des paiements Apple dans l'app iPhone (PKM-App, vivant)

*Créé le 2026-12-04 à la demande du porteur (« passer tous les paiements sur Apple (StoreKit), retirer Stripe » ; choix « A ») · suite de `docs/23` (publication sur les stores) et `docs/28` (Stripe).*

## 0. Ce qui a été décidé et fait

- **Option A (porteur, 2026-12-04)** : dans l'**app iPhone**, le DropiPass et les recharges de PA s'achètent **uniquement avec l'achat intégré d'Apple** (ton identifiant Apple). L'app iPhone n'affiche jamais Stripe, ni de lien vers un autre paiement. Le **site dropicards.fr garde Stripe**.
- **Mêmes prix partout** (paliers d'Apple) : DropiPass 9,99 € par mois, 24,99 € pour 3 mois, 39,99 € pour 6 mois, 69,99 € par an ; PA : 500 PA 4,99 €, 1 500 PA 9,99 €, 3 000 PA 14,99 €, 5 000 PA 19,99 €. La 1ʳᵉ recharge reste doublée, une seule fois par compte (site et iPhone confondus).
- **Produits Apple** (à créer tels quels dans App Store Connect) :

| Identifiant du produit | Type | Prix | Contenu |
|---|---|---|---|
| `fr.dropicards.app.dropipass.annuel` | Abonnement auto-renouvelable, groupe « DropiPass », niveau 1 | 69,99 € / an | DropiPass |
| `fr.dropicards.app.dropipass.semestriel` | idem, niveau 2 | 39,99 € / 6 mois | DropiPass |
| `fr.dropicards.app.dropipass.trimestriel` | idem, niveau 3 | 24,99 € / 3 mois | DropiPass |
| `fr.dropicards.app.dropipass.mensuel` | idem, niveau 4 | 9,99 € / mois | DropiPass |
| `fr.dropicards.app.pa.500` | Consommable | 4,99 € | 500 PA |
| `fr.dropicards.app.pa.1500` | Consommable | 9,99 € | 1 500 PA (1 000 + 500 offerts) |
| `fr.dropicards.app.pa.3000` | Consommable | 14,99 € | 3 000 PA (1 500 + 1 500 offerts) |
| `fr.dropicards.app.pa.5000` | Consommable | 19,99 € | 5 000 PA (2 000 + 3 000 offerts) |

- **Comment ça marche** (sans jargon) : tu achètes dans l'app → Apple encaisse → l'app envoie le **numéro de l'achat** au serveur Dropicards → le serveur **redemande cet achat à Apple** (jamais confiance dans l'app) → il ouvre le DropiPass ou ajoute les PA → l'app dit à Apple « c'est livré ». Si le téléphone coupe au mauvais moment, l'achat revient tout seul à l'ouverture suivante, et le serveur ne crédite **jamais deux fois**. Apple prévient aussi le serveur tout seul (renouvellement, arrêt, remboursement : les PA d'un achat remboursé sont retirés, dans la limite du solde).
- **Dans l'app** : prix lus chez Apple, « Restaurer mes achats », « Gérer mon abonnement » (page des abonnements d'Apple), liens CGV, conditions d'utilisation et confidentialité, texte du renouvellement automatique, case « J'ai 18 ans ou plus » avant une recharge de PA.
- **Pas de tirage au sort dans l'app iPhone** (porteur, 2026-12-04) : tickets Bronze, Argent et Or, leur fiche et leurs règles retirés de l'app iPhone ; achats directs du PK shop gardés ; site inchangé.
- **Achats ouverts à tous les comptes connectés dans l'app iPhone et iPad** (2026-12-11, après le refus d'Apple 2.1(b)) ; sur le site, réservés aux admins tant que `NOBUY_ON` (`tools/web/store.js`) est vrai.
- **Fichiers** : serveur `tools/supabase/048_paiements_apple.sql` (33 tests), fonction `tools/supabase/functions/apple/` (27 tests), app `tools/web/iap.js` (test `t-iap.mjs`, 28 vérifications), projet iPhone `mobile/ios/` (module `@capgo/native-purchases` 8.11.2), essai local `mobile/ios/Dropicards.storekit`, fabrication `codemagic.yaml`.
- **L'historique Stripe n'est pas effacé** : tout reste dans la base (comptabilité, 10 ans).

## 1. Ce que tu dois faire, dans l'ordre

> Durée totale : environ 2 h la première fois, sans compter l'attente de la validation d'Apple. Aucun Mac n'est nécessaire.

### Étape 1 — Mettre le serveur à jour (10 min)

1. Supabase Studio › **SQL Editor** › colle tout le fichier `tools/supabase/install_035_043_a_048.sql` › **Run**. Il contient 035 (paiement des PA), 043 à 047 (déjà prévus) et **048 (achats Apple)** ; il peut être relancé sans risque.
2. Colle ensuite `tools/supabase/000_verifier.sql` › **Run** : chaque ligne de 035 et 043 à 048 doit dire « installé ».
3. Coolify › **Terminal** › « localhost » › **Connect** (comme dans `docs/47`), puis relance la fonction Stripe pour les nouveaux prix (9,99 € au lieu de 9,90 €) :
   `curl -fsSL https://raw.githubusercontent.com/XxSpeedTouchxX/pokemon-appli/claude/pokemon-app-mockup-1mxt7p/tools/supabase/functions/install-stripe.sh | bash`
4. Dans le même terminal, installe la fonction Apple :
   `curl -fsSL https://raw.githubusercontent.com/XxSpeedTouchxX/pokemon-appli/claude/pokemon-app-mockup-1mxt7p/tools/supabase/functions/install-apple.sh | bash`
   Elle répond « Les achats Apple ne sont pas encore configurés » tant que l'étape 4 n'est pas faite : c'est normal.

### Étape 2 — Compte Apple Developer et contrats (30 min, puis attente)

1. **developer.apple.com** › inscris-toi au **Apple Developer Program** (99 € par an) avec ta micro-entreprise. Apple demande ton numéro D-U-N-S s'il s'agit d'une société ; en entrepreneur individuel, l'inscription se fait à ton nom.
2. **App Store Connect** (appstoreconnect.apple.com) › **Accords, taxes et banques** : accepte l'accord **« Applications payantes »** (Paid Apps), puis remplis **coordonnées bancaires** et **informations fiscales** (formulaire W-8BEN pour la France). Sans cet accord, aucun achat ne marche, même en essai.
3. **Small Business Program** : developer.apple.com/app-store/small-business-program › **Enroll**. Apple prend alors **15 %** au lieu de 30 % (moins d'un million de dollars par an).

### Étape 3 — Créer l'app et ses 8 produits (40 min)

1. App Store Connect › **Apps** › **+** › **Nouvelle app** : plateforme iOS, nom **Dropicards**, langue principale Français, identifiant de lot **`fr.dropicards.app`** (à créer d'abord dans developer.apple.com › Certificates, IDs & Profiles › Identifiers si la liste est vide), référence `dropicards`.
2. Dans l'app › **Monétisation** › **Abonnements** › **Créer un groupe d'abonnements** nommé **DropiPass**. Ajoute les 4 abonnements du tableau ci-dessus (identifiant exact, durée, prix en France, nom affiché « DropiPass annuel »… et une courte description). Ordre dans le groupe : annuel en haut (niveau 1), mensuel en bas (niveau 4).
3. **Monétisation** › **Achats intégrés** › **+** › **Consommable**, 4 fois : les 4 packs de PA du tableau.
4. Pour chaque produit : une **capture d'écran** de l'écran d'achat (exigée pour la validation ; prends-la dans l'app sur TestFlight) et la note de validation « Achat dans l'écran DropiPass (PK shop) ou Mes PA › Recharger mes PA ».
5. **Informations sur l'app** : copie l'**identifiant Apple** (un nombre à 10 chiffres) ; il servira à l'étape 6.

### Étape 4 — Clé pour le serveur (15 min)

1. App Store Connect › **Utilisateurs et accès** › **Intégrations** › **Achat intégré** › **Générer une clé d'achat intégré** (nom : « Serveur Dropicards »). Télécharge le fichier `.p8` (**une seule fois possible** : garde-le dans ton gestionnaire de mots de passe).
2. Note l'**ID de la clé** (10 caractères) et l'**ID de l'émetteur** (affiché en haut de la page, forme `xxxxxxxx-xxxx-…`).
3. Coolify › projet de **Supabase** › **Edit Compose File**. Dans le bloc `supabase-edge-functions:`, sous la ligne `- STRIPE_WEBHOOK_SECRET=${STRIPE_WEBHOOK_SECRET}` (ajoutée pour Stripe, `docs/28` § 5), ajoute ces trois lignes, alignées exactement comme celle du dessus (mêmes espaces avant le tiret) :

```yaml
      - APPLE_ISSUER_ID=${APPLE_ISSUER_ID}
      - APPLE_KEY_ID=${APPLE_KEY_ID}
      - APPLE_PRIVATE_KEY=${APPLE_PRIVATE_KEY}
```

   Enregistre.
4. Onglet **Environment Variables** : trois nouvelles lignes apparaissent. Remplis-les :
   - `APPLE_ISSUER_ID` = l'ID de l'émetteur ;
   - `APPLE_KEY_ID` = l'ID de la clé ;
   - `APPLE_PRIVATE_KEY` = le contenu du fichier `.p8`. Le plus sûr : seulement la longue suite de lettres **entre** `-----BEGIN PRIVATE KEY-----` et `-----END PRIVATE KEY-----`, sur une seule ligne (la fonction accepte aussi le fichier entier).
   Enregistre. Ne colle **jamais** ces valeurs dans une conversation ni dans le dépôt.
5. **Restart** du service Supabase (les comptes Dropicards sont coupés environ une minute), puis relance la ligne `install-apple.sh` de l'étape 1 : les 3 lignes doivent dire « OK ».

### Étape 5 — Messages d'Apple vers le serveur (5 min) — faite le 2026-12-04

App Store Connect › ton app › **Informations sur l'app** › **Notifications de serveur App Store** : URL de production et URL de la sandbox = `https://api.dropicards.fr/functions/v1/apple/notifications`, version 2.

App Store Connect n'a pas de bouton de test. Pour vérifier que le serveur reçoit bien les messages d'Apple :
1. Coolify › **Terminal** › « localhost » › **Connect**. Mets d'abord la fonction à jour (elle sait maintenant demander un test) :
   `curl -fsSL https://raw.githubusercontent.com/XxSpeedTouchxX/pokemon-appli/claude/pokemon-app-mockup-1mxt7p/tools/supabase/functions/install-apple.sh | bash`
2. Puis demande le test :
   `curl -fsSL https://raw.githubusercontent.com/XxSpeedTouchxX/pokemon-appli/claude/pokemon-app-mockup-1mxt7p/tools/supabase/functions/test-apple.sh | bash`
3. Attendu, après une dizaine de secondes : `OK : Production : notification de test reçue…` et `OK : Sandbox : notification de test reçue…`. **Tant qu'aucune version de l'app n'est en ligne**, Apple refuse tous les appels de production (401) : le script affiche alors `NORMAL : Production : …` ; seule la ligne Sandbox doit dire `OK` (corrigé le 2026-12-05 : avant, ce refus arrêtait aussi le test de la Sandbox et la vérification des achats TestFlight). Le script compare aussi l'heure du serveur à celle d'Apple. Dans Studio, la table `apple_notifications` a une ligne `TEST` par environnement.

### Étape 6 — Fabriquer l'app avec Codemagic (30 min la première fois)

Pas besoin de Mac : Codemagic fabrique l'app dans le cloud et l'envoie sur TestFlight. Codemagic crée lui-même le certificat de distribution et le profil App Store chez Apple.

1. **Clé pour Codemagic** : App Store Connect › **Utilisateurs et accès** › **Intégrations** › **App Store Connect API** › onglet **Équipe** › **+** : nom « Codemagic », accès **Admin**. Télécharge le fichier `AuthKey_….p8` (une seule fois possible ; garde-le). Note l'**ID de la clé** et l'**ID de l'émetteur**. (Ce n'est pas la clé d'achat intégré de l'étape 4.)
2. **codemagic.io** › connexion avec GitHub › **Add application** › dépôt `pokemon-appli` › type **Other** (fichier `codemagic.yaml`).
3. Codemagic › **Team settings** › **Team integrations** › **Developer Portal** › **Manage keys** › **Add key** : nom exact **`Dropicards ASC`**, ID de l'émetteur, ID de la clé, fichier `.p8` › **Save**.
4. **Clé du certificat** : Coolify › Terminal › colle
   `ssh-keygen -t rsa -b 2048 -m PEM -f /root/dropicards_ios_cert_key -q -N "" && cat /root/dropicards_ios_cert_key`
   Le terminal affiche un bloc de `-----BEGIN RSA PRIVATE KEY-----` à `-----END RSA PRIVATE KEY-----`. Copie tout ce bloc. Pas d'inquiétude si la copie casse les retours à la ligne : la fabrication remet la clé en forme toute seule (étape « Clé du certificat remise en forme », 2026-12-05). (Le fichier reste sur le serveur : c'est ta copie de sauvegarde.)
5. Codemagic › ton application › **Environment variables** : nom **`CERTIFICATE_PRIVATE_KEY`**, valeur = le bloc copié, groupe **`code-signing`** (à créer), case **Secret** cochée › **Add**. Ne colle jamais ce bloc ailleurs.
6. **Start new build** › branche `claude/pokemon-app-mockup-1mxt7p` › workflow **App iPhone (TestFlight)**. Environ 15 à 20 min. Si la fabrication échoue, envoie à Claude la capture de l'étape en rouge (elle ne montre aucune clé).
7. L'app arrive dans App Store Connect › **TestFlight** (Apple la traite encore 10 à 30 min). Ajoute-toi en **testeur interne** et installe l'app **TestFlight** sur ton iPhone.

### Étape 7 — Essayer sans payer (Sandbox, 20 min)

1. App Store Connect › **Utilisateurs et accès** › **Sandbox** › **Testeurs** › **+** : crée un testeur avec une **adresse e-mail jamais utilisée chez Apple** (par exemple un alias de ta boîte).
2. Sur ton iPhone : Réglages › **App Store** › en bas, **Compte Sandbox** › connecte le testeur.
3. Installe Dropicards depuis **TestFlight**, connecte-toi à ton **compte admin Dropicards**, puis :
   - PK shop › bannière DropiPass › choisis une formule › « Prendre le DropiPass » : Apple affiche « [Environment: Sandbox] » ; rien n'est débité. Le DropiPass s'ouvre en quelques secondes. En Sandbox, un mois dure 5 minutes : le renouvellement arrive vite.
   - Mes PA › « Recharger mes PA » › un pack › case « 18 ans » › « Acheter » : les PA arrivent (doublés la 1ʳᵉ fois).
   - « Restaurer mes achats », « Gérer mon abonnement » : à essayer aussi.
4. Dis à Claude ce qui ne va pas (capture d'écran bienvenue).

### Étape 8 — Soumettre à Apple

Avec la version TestFlight validée : App Store Connect › ton app › **+ Version** › choisis la fabrication › joins **les 8 produits** à cette version (« Achats intégrés et abonnements ») › **Soumettre pour vérification**. Les produits sont validés en même temps que l'app.

## 2. Bon à savoir

- **Abonnement pris sur le site** : dans l'app iPhone, il marche aussi (avantages ouverts), mais il se gère sur le site ; l'app l'écrit sans mettre de lien (règle d'Apple).
- **Supprimer mon compte** : un abonnement Apple s'arrête seulement chez Apple (Réglages › ton nom › Abonnements) ; le serveur refuse la suppression tant qu'il est actif, avec ce message.
- **Remboursements** : un joueur iPhone les demande à Apple (reportaproblem.apple.com) ; Apple prévient le serveur, qui retire les PA de l'achat (dans la limite du solde) ou ferme le DropiPass.
- **App Android** : inchangée (aucune offre payante tant que le paiement de Google n'est pas branché).
- **Essai sur un Mac** (facultatif) : `mobile/ios/Dropicards.storekit` contient les 8 produits ; Xcode › Product › Scheme › Edit Scheme › Run › Options › **StoreKit Configuration** › `Dropicards.storekit`.
- **Si un prix change** : le changer dans App Store Connect **et** dans Stripe, puis demander à Claude de mettre à jour `apple_products` (048), `PREM_PLANS` (`premium.js`) et les CGV.

## 3. Coût

- Apple Developer Program : **99 € par an**.
- Commission d'Apple : **15 %** de chaque achat dans l'app avec le Small Business Program (30 % sans). Exemple : DropiPass annuel à 69,99 € → environ 59,49 € pour toi (TVA reversée par Apple comprise dans le calcul d'Apple).
- Codemagic : 500 minutes de fabrication gratuites par mois (une fabrication ≈ 15 min).
- Serveur : rien de plus (même serveur, même base).
