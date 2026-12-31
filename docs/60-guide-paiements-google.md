# Guide : DropiPass et packs de PA dans l'app Android (Google Play)

*Créé le 2026-12-31 · porteur : « que tout soit similaire à ce qui se passe sur Apple, mais sur Android » · équivalent Android de `docs/50`*

## 0. Où on en est

- **Fait par Claude** : la partie serveur, la partie app et la nouvelle version Android **1.1.0**. L'app Android affiche alors la même chose que l'app iPhone : DropiPass, packs de PA, essai gratuit, Radar des boutiques, pré-gradation, historique des prix, PK shop, vitrine.
- **À faire par toi** : les étapes 1 à 7. Rien n'est vendu avant l'étape 7. La version 12, celle du public aujourd'hui, ne change pas.
- **Jamais testé en vrai** : tout a été vérifié avec un faux Google Play. L'étape 6 est le premier vrai achat, gratuit pour toi.

**Comment ça marche** : le joueur achète dans l'app, Google encaisse, l'app envoie le jeton de l'achat au serveur Dropicards, le serveur relit l'achat chez Google (jamais confiance dans l'app), ouvre le DropiPass ou ajoute les PA, puis confirme à Google. Sans cette confirmation, Google rembourse le joueur au bout de 3 jours. Toutes les heures, le serveur relit les abonnements (renouvellement, arrêt, échec) et reprend les PA des achats remboursés.

**Commission de Google en France, en Belgique et au Luxembourg** : 15 % (10 % de service et 5 % de paiement) sur les abonnements, et sur les packs de PA jusqu'à 1 million de dollars par an. En Suisse : 15 % aussi, à condition d'être inscrit au palier à 15 %, que la Play Console propose, pour les packs de PA. Source : aide Play Console, « Service fees », lue le 2026-12-31.

## 1. Compte marchand (10 min)

> **À savoir avant** : Google affiche publiquement **l'adresse complète** des comptes qui vendent quelque chose. Avec un compte personnel, c'est ton adresse à toi. Si tu veux l'éviter, passe d'abord en société avec une adresse professionnelle.

1. Play Console › **Paramètres** › **Profil de paiement** › **Créer un profil de paiement**. Remplis les informations demandées, puis ajoute ton compte bancaire.
2. Si la page propose de s'inscrire au palier de frais à 15 %, accepte.

## 2. Déposer la version 1.1.0 en test interne (10 min)

Google n'ouvre la création des produits qu'après avoir reçu une version de l'app qui contient les achats.

1. Télécharge le fichier `.aab` que Claude te donne.
2. Play Console › Dropicards › **Tester et publier** › **Tests** › **Test interne** › **Créer une version**. Dépose le fichier, puis **Suivant** et **Enregistrer et publier**.
3. Onglet **Testeurs** : crée une liste avec l'adresse Gmail de ton téléphone Android. Garde le lien d'invitation affiché en bas.

**Ne mets pas cette version en production** avant l'étape 7.

## 3. Créer les 8 produits (40 min)

Les identifiants doivent être recopiés **exactement** : ils ne peuvent plus être changés ensuite.

### Les 4 abonnements

Play Console › **Monétiser avec Play** › **Produits** › **Abonnements** › **Créer un abonnement**.

| ID du produit | Nom | ID du forfait de base | Période | Prix France |
|---|---|---|---|---|
| `fr.dropicards.app.dropipass.annuel` | DropiPass annuel | `annuel` | 1 an | 69,99 € |
| `fr.dropicards.app.dropipass.semestriel` | DropiPass semestriel | `semestriel` | 6 mois | 39,99 € |
| `fr.dropicards.app.dropipass.trimestriel` | DropiPass trimestriel | `trimestriel` | 3 mois | 24,99 € |
| `fr.dropicards.app.dropipass.mensuel` | DropiPass mensuel | `mensuel` | 1 mois | 9,99 € |

Pour chacun :

1. Crée l'abonnement, ouvre-le, puis **Ajouter un forfait de base** : type **Renouvellement automatique**, un seul forfait par abonnement.
2. Choisis les pays (France, Belgique, Suisse, Luxembourg) et le prix, taxes comprises.
3. **Enregistrer**, puis **Activer**.

### L'essai gratuit (sur chacun des 4)

1. Dans l'abonnement › **Ajouter une offre**, choisis le forfait de base. ID de l'offre : `essai-14`.
2. Critère : **Acquisition de nouveaux clients**, puis **N'a jamais eu d'abonnement** dans l'app (pas « n'a jamais eu cet abonnement », sinon un joueur aurait 4 essais).
3. **Ajouter une phase** › **Essai gratuit** › **14 jours**. **Enregistrer**, puis **Activer**.
4. **Le 7 janvier 2027** : désactive `essai-14` et crée la même offre `essai-7` avec 7 jours, comme sur Apple. L'app lit la durée chez Google : rien à changer dans le code.

### Les 4 packs de PA

**Monétiser avec Play** › **Produits** › **Produits ponctuels** (ou « Produits intégrés ») › **Créer**.

| ID du produit | Nom | Prix France |
|---|---|---|
| `fr.dropicards.app.pa.500` | 500 PA | 4,99 € |
| `fr.dropicards.app.pa.1500` | 1 500 PA | 9,99 € |
| `fr.dropicards.app.pa.3000` | 3 000 PA | 14,99 € |
| `fr.dropicards.app.pa.5000` | 5 000 PA | 19,99 € |

Laisse l'achat **en plusieurs exemplaires désactivé**, puis **Activer** chaque produit.

## 4. Clé pour le serveur (20 min, puis jusqu'à 24 h d'attente)

1. **console.cloud.google.com** : crée un projet « Dropicards ».
2. **API et services** › **Bibliothèque** › **Google Play Android Developer API** › **Activer**.
3. **IAM et administration** › **Comptes de service** › **Créer** : nom « serveur-dropicards », aucun rôle à donner. Ouvre-le › **Clés** › **Ajouter une clé** › **JSON**. Un fichier se télécharge : c'est la clé. Ne l'envoie à personne, même pas à Claude.
4. Copie l'adresse e-mail du compte de service (elle finit par `.iam.gserviceaccount.com`).
5. Play Console › **Utilisateurs et autorisations** › **Inviter un utilisateur** : colle cette adresse, ajoute l'app Dropicards et coche **Afficher les données financières, les commandes et les réponses à l'enquête sur les résiliations** et **Gérer les commandes et les abonnements**. Google peut mettre jusqu'à 24 h à l'appliquer.

## 5. Serveur (15 min)

1. **Supabase Studio** › SQL Editor : colle tout `tools/supabase/071_paiements_google.sql` › **Run**, puis `000_verifier.sql` › **Run**. La ligne `071_paiements_google` doit dire « oui ».
2. **Coolify** › Supabase › **Edit Compose File** : dans le bloc `supabase-edge-functions:`, sous `- APPLE_PRIVATE_KEY=${APPLE_PRIVATE_KEY}`, ajoute cette ligne, alignée pareil :

```yaml
      - GOOGLE_PLAY_KEY=${GOOGLE_PLAY_KEY}
```

3. **Environment Variables** › `GOOGLE_PLAY_KEY` = tout le contenu du fichier `.json` (ouvre-le avec le Bloc-notes, Ctrl + A, Ctrl + C). Enregistre, puis **Restart** : les comptes sont coupés environ une minute.
4. **Coolify › Terminal** › « localhost » › **Connect**, puis colle ces trois lignes, l'une après l'autre :

```bash
curl -fsSL https://raw.githubusercontent.com/XxSpeedTouchxX/pokemon-appli/claude/pokemon-app-mockup-1mxt7p/tools/supabase/functions/install-google.sh | bash
curl -fsSL https://raw.githubusercontent.com/XxSpeedTouchxX/pokemon-appli/claude/pokemon-app-mockup-1mxt7p/tools/supabase/functions/install-stripe.sh | bash
curl -fsSL https://raw.githubusercontent.com/XxSpeedTouchxX/pokemon-appli/claude/pokemon-app-mockup-1mxt7p/tools/supabase/functions/install-notify.sh | bash
```

La première doit finir par `OK : Google répond, et la base est prête (071).` Sinon, envoie à Claude la ligne « À VOIR » : elle ne montre aucun secret.

## 6. Essai sans payer (20 min)

1. Play Console › **Paramètres** › **Test de licence** : ajoute ton adresse Gmail. Tes achats sont alors gratuits et marqués « test ».
2. Ouvre le lien d'invitation de l'étape 2 sur ton téléphone Android, accepte, puis installe l'app.
3. Connecte-toi à Dropicards et vérifie :
   - DropiPass : « Essayer 14 jours gratuits », puis l'achat. Le DropiPass s'ouvre.
   - Mes PA › Recharger : un pack de 500 PA. La première recharge est doublée, donc +1 000 PA. Rachète le même pack : +500 PA.
   - « Gérer mon abonnement » ouvre le Play Store. Arrête l'abonnement.
   - « Restaurer mes achats » ne redonne pas de PA.
4. Les abonnements de test sont très courts chez Google : ils se renouvellent en quelques minutes, puis s'arrêtent seuls. C'est normal.

## 7. Ouvrir au public

1. Play Console › **Contenu de l'application** : refais le **questionnaire de classification**. L'app vend maintenant des objets numériques, et la boîte mystère payée en PA est un contenu aléatoire acheté : dis-le. La classification PEGI 7 peut monter.
2. **Sécurité des données** : ajoute **Historique des achats** (collecté, lié au compte, pour le fonctionnement de l'app).
3. **Fiche Play Store** : le Radar, l'historique des prix et la vitrine existent maintenant sur Android. La description enregistrée en brouillon le 30 décembre les avait retirés : demande à Claude la nouvelle.
4. **Production** › **Créer une version** › ajoute la 1.1.0 depuis la bibliothèque › **Envoyer pour examen**.

Pour revenir en arrière : désactive les produits dans la Play Console. Plus rien ne s'achète, et les abonnés gardent leur DropiPass.

## 8. Pour les développeurs

- Serveur : `tools/supabase/071_paiements_google.sql` (`tests/test_071.sql`), `tools/supabase/functions/google/` (`test.mjs`), `install-google.sh`. App : `store.js` (`storeGoogle`), `iap.js`, `trial.js`, test `e2e/t-gplay.mjs`. Projet Android : `@capgo/native-purchases` 8.11.2 (Play Billing 9.1.0).
- Les achats ne s'affichent que dans les versions dont le nom de navigateur contient `GP/1` (`mobile/capacitor.config.json`).
- Abonnement mis en pause par le joueur (possible chez Google) : rangé `past_due`, il se ferme puis se rouvre tout seul à la reprise.
