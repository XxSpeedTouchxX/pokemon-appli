# Face ID, Touch ID et empreinte : clés d'accès (PKM-App, vivant)

*Créé le 2026-11-06 · « go » du porteur le même jour (« on passe uniquement sur le Face ID et les empreintes »).*

> **Mis de côté par le porteur le 2026-11-06** (cache v138), **remis pour tout le monde le 2026-11-07** (« go » du porteur, cache v149) : le bouton Face ID / empreinte s'affiche dès que le téléphone sait le faire. Essai sur un vrai téléphone encore à faire.

## 1. Ce que ça fait

- Après la création du compte, l'accueil propose une fois « **Activer Face ID / mon empreinte** ». C'est aussi possible à tout moment dans Mon profil › Informations du dresseur.
- La fois suivante, sur « Connecte-toi », le bouton « **Face ID / empreinte** » connecte sans adresse ni mot de passe.
- Le mot de passe reste toujours possible en secours.
- Mon profil liste les appareils enregistrés. « Retirer » supprime l'un d'eux, par exemple un téléphone perdu.
- La clé reste dans le téléphone : trousseau iCloud sur iPhone, gestionnaire de mots de passe Google sur Android. Elle suit l'utilisateur sur ses autres appareils du même compte Apple ou Google.
- Le serveur ne garde que la partie publique de la clé. Elle ne peut pas être devinée, et un faux site ne peut pas la voler.
- Comptes admin : le code à 6 chiffres reste demandé pour ouvrir le mode Admin (`docs/25`, D1). Pour enregistrer Face ID sur un compte admin, il faut d'abord ouvrir le mode Admin.

## 2. Ce qu'il faut sur le serveur

- **Supabase Auth 2.188 ou plus récent.** Le serveur avait la 2.186 (version de Coolify). On passe à la **2.197.0**, dernière version stable (septembre 2026), vérifiée dans le code officiel de Supabase.
- **4 réglages** dans le service `supabase-auth`, noms relevés dans le code de Supabase Auth 2.197.0 :

```yaml
      - GOTRUE_PASSKEY_ENABLED=true
      - GOTRUE_WEBAUTHN_RP_ID=dropicards.fr
      - GOTRUE_WEBAUTHN_RP_DISPLAY_NAME=Dropicards
      - GOTRUE_WEBAUTHN_RP_ORIGINS=https://dropicards.fr
```

## 3. Étapes pour le porteur (≈ 15 min)

0. **Sauvegarde avant de toucher au serveur** : Coolify › service Supabase › Backups, une sauvegarde manuelle (« Backup Now »).
1. Coolify › service Supabase › **Edit Compose File** :
   - dans le bloc `supabase-auth:`, remplacer `image: supabase/gotrue:v2.186.0` par `image: supabase/gotrue:v2.197.0` ;
   - sous `environment:`, ajouter les 4 lignes ci-dessus, avec le même retrait que les lignes voisines ;
   - Save.
2. **Restart** du service. Attendre que tout redevienne vert.
3. Vérifier dans **Logs** du conteneur `supabase-auth` : pas de ligne « WebAuthn configuration is invalid ».
4. Sur le téléphone : ouvrir l'app (cache v137), se connecter, accepter « Activer Face ID / mon empreinte ». Puis Mon profil › Me déconnecter › Me reconnecter › « Face ID / empreinte ».

**Fait le 2026-11-06 (porteur)** : sauvegarde manuelle réussie (408 Ko), Supabase Auth 2.197.0 lancé, migrations appliquées (dont `add_passkeys`), aucune erreur de réglage. Coolify refusait d'enregistrer le fichier tant que le champ « Database Name » de la page General était vide (variable `POSTGRES_DB`) : il a été rempli avec `postgres`, la valeur que Supabase utilisait déjà.

**Retour en arrière** : remettre `v2.186.0` et retirer les 4 lignes, Save, Restart. Les comptes et les mots de passe ne changent pas.

## 3 bis. Face ID refusé (« Une erreur est survenue ») : vérifier puis corriger (2026-12-16)

**Vérifier (lecture seule, ne change rien)** : Coolify › Terminal › localhost › Connect, coller cette ligne, Entrée :

```bash
curl -fsSL https://raw.githubusercontent.com/XxSpeedTouchxX/pokemon-appli/claude/pokemon-app-mockup-1mxt7p/tools/server/check-faceid.sh | bash
```

Le script (`tools/server/check-faceid.sh`) affiche la version de Supabase Auth, les 4 réglages, les erreurs récentes et un vrai essai sur api.dropicards.fr, puis « TOUT EST BON » ou « N point(s) à corriger ».

**Étape A, corriger (seulement si le script dit « À CORRIGER »)** :
1. Coolify › projet de Supabase › service Supabase › **Backups** › **Backup Now** (sauvegarde d'abord).
2. Même service › **Edit Compose File** › chercher le bloc `supabase-auth:` :
   - ligne `image:` → `image: 'supabase/gotrue:v2.197.0'` ;
   - sous `environment:`, les 4 lignes (même retrait que les voisines) :
     ```yaml
           - GOTRUE_PASSKEY_ENABLED=true
           - GOTRUE_WEBAUTHN_RP_ID=dropicards.fr
           - GOTRUE_WEBAUTHN_RP_DISPLAY_NAME=Dropicards
           - GOTRUE_WEBAUTHN_RP_ORIGINS=https://dropicards.fr,https://www.dropicards.fr
     ```
   - **Save**.
3. **Restart** du service, attendre que tout soit vert (1 à 2 min).
4. Relancer la ligne de vérification : tout doit être « OK ».
5. Sur l'iPhone, **dans Safari** sur https://dropicards.fr (pas dans l'app de l'App Store, où Face ID reste masqué tant que l'app n'a pas ses « domaines associés ») : se connecter avec le mot de passe, Mon profil › activer Face ID, se déconnecter, « Me connecter avec Face ID / Touch ID ».

Pourquoi ça a pu casser : une mise à jour du modèle Supabase de Coolify peut remettre l'ancienne image (`v2.186.0`) ou retirer les lignes ajoutées le 2026-11-06.

## 3 ter. Face ID dans l'app iPhone (« go » du porteur, 2026-12-16)

Serveur vérifié le même jour par `check-faceid.sh` : tout « OK ». Ce qui manquait est côté app : Apple n'autorise une clé
d'accès de dropicards.fr dans l'app que si l'app **et** le site se déclarent l'un l'autre (« domaines associés »).

- **App (fait)** : `mobile/ios/App/App/App.entitlements` (`webcredentials:dropicards.fr`), relié au projet
  (`CODE_SIGN_ENTITLEMENTS`) ; nom de navigateur `DropicardsApp/iOS PK/1` pour reconnaître la nouvelle version.
- **Apple (fait par Codemagic, plus rien à cocher à la main)** : `codemagic.yaml` coche « Associated Domains » sur
  `fr.dropicards.app`, remplace le profil devenu invalide (`--delete-stale-profiles`) et **affiche le TEAM ID** dans le
  journal (étape « Identifiant de l'équipe Apple »).
- **Site (dès que le Team ID est connu)** : `web/.well-known/apple-app-site-association` :
  `{"webcredentials":{"apps":["TEAMID.fr.dropicards.app"]}}`.
- **Affichage** (`Cloud.passkeyOk`) : Face ID réapparaît seulement dans une app `PK/1` **et** quand ce fichier nomme l'app ;
  l'app actuelle de l'App Store garde le mot de passe. Test `t-passkey.mjs` (17).

**1ʳᵉ fabrication (2026-12-16)** : étapes Apple et fabrication réussies ; envoi refusé par Apple (« train version '1.0' is closed » : la 1.0 est déjà publiée) → version **1.1** (`APP_VERSION` dans `codemagic.yaml`, à monter à chaque nouvelle version publiée) ; Team ID non affiché (profil rangé dans un autre dossier) → cherché dans les 2 dossiers, sinon dans le nom du certificat.

**Team ID reçu (2026-12-16) : X2DVDTFV47** ; fichier `web/.well-known/apple-app-site-association` publié ; bloc nginx facultatif (servi en JSON) dans `tools/server/coolify-nginx.conf` ; vérification : `check-faceid.sh` (point 6).

**À faire par le porteur** : Codemagic › Start new build › workflow « App iPhone (TestFlight) » ; recopier à Claude la
ligne `TEAM ID : …` du journal ; une fois le fichier publié, essayer sur TestFlight, puis envoyer la version à Apple.

## 4. Côté app

- `tools/web/cloud.js` :
  - `passkeyOk`, `passkeyRegister`, `passkeyLogin`, `passkeyList`, `passkeyDelete` ;
  - adresses `/auth/v1/passkeys/registration/…`, `/authentication/…`, `/passkeys` ;
  - messages en français pour chaque refus.
- `tools/web/start.js` : bouton de connexion.
- `tools/web/passkey.js` : proposition unique (clé `pkm-pky-asked` sur l'appareil) et Mon profil.
- Test : `tools/web/e2e/t-passkey.mjs`, avec un lecteur d'empreinte imité par Chrome et un serveur imité (10 vérifications).
- Sans serveur, ou sur un téléphone qui ne sait pas faire : rien n'est affiché. Si le serveur n'est pas encore réglé, la proposition explique que la fonction n'est pas encore activée.

## 5. Plus tard

- App installée depuis l'App Store ou le Play Store (Capacitor, `docs/23`) : déclarer le domaine `dropicards.fr` dans l'app (fichiers d'association Apple et Android) pour que les mêmes clés y marchent.
- Coût : 0 €.
