# Guide : savoir quels joueurs viennent des pubs Apple Ads (PKM-App, vivant)

> 17 décembre 2026. Pour le lancement des pubs Apple Ads prévu le 26 décembre.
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

Supabase Studio › **SQL Editor** › **New query**. Colle **une** requête de `tools/supabase/requetes_apple_ads.sql`, puis clique sur **Run**. La requête principale :

```sql
select * from public.ads_report(30);
```

Une ligne par campagne, groupe d'annonces et mot-clé (numéros d'Apple Ads, visibles dans ads.apple.com, colonne « ID ») :

| Colonne | Ce que c'est |
|---|---|
| `installations` | installations venues de cette pub |
| `comptes` | dont celles qui ont créé un compte ou se sont connectées |
| `abonnes_dropipass` | dont les joueurs avec un DropiPass actif aujourd'hui |
| `achats_pa` | recharges de PA payées sur les 30 derniers jours |
| `revenu_dropipass_eur`, `revenu_pa_eur`, `revenu_total_eur` | montants payés sur les 30 derniers jours, en euros TTC, **avant** la commission d'Apple (15 %) |

**Coût par abonné** = dépense de la campagne dans Apple Ads ÷ `abonnes_dropipass`.
**Coût par achat de PA** = dépense ÷ `achats_pa`.

Les autres requêtes du fichier donnent :
- le total des installations par origine ;
- les installations jour par jour ;
- la liste des joueurs venus d'une pub, sans leur adresse e-mail.

## 4. Bon à savoir

- Seuls les **nouveaux** téléchargements de l'app 1.2 et suivantes sont mesurés. Les joueurs déjà installés avant n'ont pas d'origine.
- Apple garde l'origine **30 jours** après le clic sur la pub. Il peut mettre quelques minutes à la donner : l'app réessaie aux ouvertures suivantes, pendant 24 h.
- La **date du clic** est parfois vide. Apple ne la donne qu'à certains utilisateurs. Campagne, groupe et mot-clé, eux, sont toujours là.
- Un joueur qui supprime son compte : son installation reste comptée, sans aucun lien avec lui.
- Les chiffres ne voient que l'**app iPhone**. Le site et Android ne sont pas concernés.

## Ajout du 26 décembre 2026 : temps passé sur chaque page

L'app mesure le temps par page des joueurs qui l'acceptent (`059_temps_par_page.sql`). Dans App Store Connect › ton app › **Confidentialité de l'app** › Modifier :

- coche **Données d'utilisation › Interactions avec le produit** ;
- à quoi ça sert : **Analyses** seulement ;
- associées à l'identité de l'utilisateur : **Oui** ;
- utilisées pour le suivi : **Non** ;
- enregistre, puis **Publier**. Pas besoin de refabriquer l'app.

Google Play, le jour venu (Sécurité des données) : « Activité dans l'application › Interactions avec l'application », collectées, facultatives, finalité « Analyse ».
