# Catalogue scellé

Produits scellés réels de l’app : ETB, UPC, displays, lots de boosters, boosters, coffrets, boîtes, decks, blisters. Les plus récents viennent de sources officielles ; ceux d’avant Écarlate et Violet, de la liste publique de Cardmarket (§ 2 ter).

## Les étapes

| Étape | Quand | Script | Résultat |
|---|---|---|---|
| 1. Découverte | À la demande | `discover.py` | `candidates.json`, un rapport de travail |
| 2. Liste figée | À la main | — | `products.json` |
| 2 bis. Produits officiels des extensions | À la demande, chaque lundi, ou si le script change | `expansions.py` | `tcg-products.json`, produits ajoutés dans `products.json` |
| 3. Visuels | Chaque jour (seulement les manquants) | `fetch_images.py` | `web/img/products/<id>.webp` |
| 4. Prix | Chaque jour | `build_sealed.py` | `web/data/sealed.json` |

### 1. Découverte (`discover.py`, workflow « Catalogue scellé »)

- **Galerie officielle Pokémon France :** https://www.pokemon.com/fr/jcc-pokemon/galerie-produits et ses pages par année. Pour chaque produit, le script retient :
  - le nom ;
  - la vignette officielle ;
  - la date et la description, si la fiche du produit est lisible.
- **Protection anti-robots :** le site bloque les lectures répétées des fiches. Le script n'insiste pas :
  - cookies de session gardés ;
  - trois secondes entre deux pages ;
  - une minute de pause au premier blocage, puis arrêt.

  Les produits gardent alors le nom et le visuel de leur vignette dans la galerie.
- **Articles mensuels** « produits du JCC Pokémon qui sortiront en… » : ils donnent les dates exactes, quand le site les laisse lire.
- **Cardmarket :** pour chaque produit, le rapport propose les produits Cardmarket qui pourraient correspondre, avec leur prix. Il s'appuie sur le catalogue et le guide des prix publics. Il liste aussi tous les produits Cardmarket ajoutés depuis juin 2025.

La découverte ne tourne qu'à la demande (onglet *Actions*) ou quand `discover.py` change.

### 2. Liste figée (`products.json`)

La liste des produits est arrêtée à la main à partir du rapport. Elle ne change plus d'elle-même : un ETB et un ETB Pokémon Center se ressemblent trop pour un rapprochement automatique quotidien.

Pour chaque produit :
- `id` : dossier de sa vignette officielle (en anglais) ;
- `name` : nom français ;
- `type` : ETB, UPC, DSP, BDL, TIN, BST, DCK ou CFT ;
- `set` : extension TCGdex ;
- `release` : date de sortie, seulement si elle est sûre ;
- `releaseText` : sortie telle que l'écrit la fiche officielle, par exemple « 4e trimestre 2026 » ;
- `year` : année de la galerie ;
- `gallery` : fiche officielle ;
- `img` : vignette officielle ;
- `cm` : identifiants Cardmarket. Il y en a plusieurs quand le produit existe en plusieurs versions.

Pour la page Sorties de l'app (champs facultatifs) :
- `dateSource` : source de la date de sortie (`pokemon.com` pour la date officielle ; sinon le site qui l'a publiée) ;
- `msrp` : prix de lancement constaté, une valeur ou une fourchette `[bas, haut]` en euros. Aucun prix conseillé officiel en euros n'est publié : ce sont des prix relevés en boutique ;
- `msrpSource` : source de ce prix, obligatoire avec `msrp` ;
- `amazon` : ASIN de la fiche Amazon.fr, vérifié à la main (10 lettres majuscules et chiffres). C'est sur cette fiche qu'on demande une invitation. Sans ASIN, l'app ouvre la recherche Amazon ;
- `q` : texte des recherches chez les enseignes (eBay, Fnac, Cultura, Micromania).

Relevés du 2026-10-04 (gamme 30ᵉ Anniversaire et Règne Delta) : poketrack.fr, boostacote.app, pokecop.com.

`demo` relie les produits de la démo (p1 à m4) aux produits réels.

Les displays et le booster 30ᵉ Anniversaire ne sont pas dans la galerie. Depuis le 2026-11-15, les displays prennent le visuel officiel de tcg.pokemon.com (`expansions.py`) et le booster 30ᵉ Anniversaire celui déjà utilisé dans l'app ; sans visuel, l'app affiche le logo de l'extension.

Règne Delta (6 novembre 2026, ajouté le 2026-11-08 à la demande du porteur) : ses 4 produits (Coffret Dresseur d'élite Méga-Rayquaza, display de 36 boosters, lot de 6 boosters, Boîtier Stratégies et Combats) ne sont pas encore dans la galerie. Leurs visuels viennent de l'article officiel « aperçu des produits » de pokemon.com (images de la boîte seule, au format PNG), noté dans `gallery`.

### 2 bis. Produits officiels des extensions (`expansions.py`, 2026-11-15)

Demande du porteur : « le visuel de tous absolument TOUS LES ITEMS par série et par extension ».

- **Source :** la page officielle de chaque extension Écarlate et Violet et Méga-Évolution sur tcg.pokemon.com
  (`https://tcg.pokemon.com/fr-fr/expansions/<extension>/`, section « Produits à l'affiche ») : nom exact et visuel
  officiel de chaque produit (Coffret Dresseur d'élite, lot de boosters, display, Boîtier Stratégies et Combats,
  booster sous pochette, collections). `collect` les range dans `tcg-products.json` ; une page illisible garde la liste
  déjà connue.
- **Fusion (`merge`) :**
  - produit déjà au catalogue (même extension, même sorte ; pour une collection, un mot distinctif en commun) : il reçoit
    le visuel officiel s'il n'en avait pas (les displays de Méga-Évolution à Nuit Noire) ;
  - produit absent : ajouté avec son nom français nettoyé, sa sorte, son extension et son visuel (`imgSource`) ;
  - prix : relié au catalogue public Cardmarket seulement si la correspondance est sûre (nom qui commence par
    l'extension et contient la sorte : ETB, lot, display, Stratégies et Combats, booster sous pochette, Ultra-Premium ;
    `cmAuto`). Les collections et boîtes ne sont jamais devinées : elles restent sans cote plutôt qu'avec une cote douteuse.
- **Booster 30ᵉ Anniversaire :** son visuel est celui déjà utilisé dans l'app (`web/img/shop-booster-30-anniversaire.webp`).
- **Produits sans extension précise** (coffrets, boîtes, decks, calendriers) : l'app les montre dans l'onglet Items de
  chaque extension de leur série, sous « Autres items de la série » (série déduite de la date de sortie).

### 2 ter. Produits des séries passées (`archive.py`, 2026-12-29, porteur)

- **2 314 produits**, du Set de Base à Écarlate et Violet, kits du dresseur et McDonald's compris, dans `archive-products.json` (fichier produit, ne pas le modifier à la main).
- **Source :** liste publique des produits de Cardmarket, relevée par `archive_sources.py` (workflow « Sources des archives du scellé », à la main) dans `archive-sources.json`. `python3 tools/sealed/archive.py` refait la liste ; les identifiants (`cm-…`) ne changent pas.
- **Rangement :** extension Cardmarket → extension de l'app (`EXPANSIONS`) ; coffrets et Pokébox sans extension précise → série (`SERIES`, champ `serie`), dans « Autres items de la série » ; série incertaine → « Autres produits », jamais devinée.
- **Noms :** en français (Pokémon d'après les cartes) ; noms des decks à thème et de quelques gammes gardés en anglais, comme chez Cardmarket.
- **Écartés :** pièces, boîtes vides, cartes en vrac, produits japonais, chinois ou coréens, versions américaines, magasins américains.
- **Prix :** ces produits se vendent rarement. `sane` (`build_sealed.py`) retire chaque jour les prix invraisemblables : l'app écrit « ~ prix demandé » ou « Sans prix ».
- **Sous-ensembles** (Galerie de Dresseurs, Coffre Étincelant…) : ils montrent les items de l'extension dont ils sortent (`SL_SAME`, `tools/web/sealed.js`).
- **Visuels officiels (`gallery_us.py`) :** la galerie américaine de Pokémon garde ses produits année par année. Le site refuse les lectures répétées : deux pages par jour, arrêt à la première page refusée, puis `archive.py` relie chaque vignette au produit dont le nom est exactement le même. 2013 et 2014 sont lues ; il en reste 11.
- **Sans photo officielle :** forme du produit dessinée par Dropicards (`tools/brand/sealed/make_sealed.mjs`, `web/img/sealed/`) avec le logo de l'extension.
- **Sources écartées (2026-12-29) :** TCGplayer (ses conditions interdisent de réutiliser ses photos), Bulbapedia (refuse les programmes), Poképédia (pas d'usage commercial, presque aucun produit scellé).

### 3. Visuels (`fetch_images.py`)

- **Image retenue :** la vignette de la galerie (16:9), qui montre toujours la boîte. Les images « inline » des fiches montrent souvent le contenu (cartes promo, dés…) : elles ne sont pas utilisées.
- **Format :** WebP, 800 px au plus. Chaque image est téléchargée une seule fois, avec une requête toutes les deux secondes.
- **Même taille partout (2026-11-11) :** une image opaque qui n'est pas en 16:9 (les 4 visuels de Règne Delta étaient en 4:3) est remise en 16:9 par `to_169` : 85 % du milieu en hauteur, côtés complétés par la couleur du bord. Ainsi la boîte occupe la même place dans « Mes produits scellés ».

### 4. Prix (`build_sealed.py`)

- **Cote :** tendance du guide des prix public Cardmarket (`price_guide_6.json`), et le plus bas.
  - Les colonnes `avg30`, `avg7` et `avg1` (moyennes sur 30, 7 et 1 jours) sont prévues, mais le guide public ne les remplit pas pour le scellé (vides en octobre 2026).
  - **Archive maison :** la tendance du jour est donc archivée dans `sealed.json`, sur 31 jours glissants : en-tête `days`, colonne `hist` alignée sur ces jours. Un passage le même jour remplace la valeur du jour ; sans guide des prix, l'archive reste telle quelle. Les jours se suivent sans trou : un jour sans guide accepté vaut `null` (depuis le 2026-10-11 ; le 2026-10-05, manquant, est comblé au passage suivant). Elle dessine la tendance du scellé sur l'accueil.
- **Plusieurs versions d'un produit :** l'app prend la médiane.
- **Avant la sortie :** pas de cote ; le prix des précommandes est affiché comme prix demandé.
- **Guide des prix injoignable :** les prix de la veille sont gardés, avec leur date. En local, `--offline` fait de même sans attendre.
- **Guide refusé (2026-10-11) :** `sealed.json` n'est pas modifié (prix de la veille gardés) et le script échoue, pour que GitHub prévienne le porteur, si :
  - le guide a plus de 30 h (`createdAt`) : Cardmarket n'a pas encore publié celui du jour ;
  - la liste `priceGuides` est vide ou absente (format changé) ;
  - moins de 80 % des produits cotés la veille ont un prix.
- **Contrôle avant publication :** `tools/check_data.py sealed` vérifie le fichier (format, jours consécutifs, guide de moins de 30 h, baisse de plus de 5 % des produits ou des produits cotés) et met à jour `web/data/status.json`. Les visuels et `status.json` sont publiés quoi qu'il arrive ; le job échoue à la fin en cas d'anomalie.
- **Champs de la page Sorties :** recopiés tels quels ; un ASIN mal formé ou un prix sans source est écarté.
- **Lancement :** chaque jour vers 06:17 (heure de Paris), par le workflow « Catalogue scellé », après les visuels. C'est le seul workflow qui écrit `sealed.json`, ce qui évite les conflits de publication. L'historique git de `sealed.json` sert d'archive quotidienne des prix.

## Tests

```bash
python3 -m unittest discover -s tools/sealed -p "test_*.py"
```

## À vérifier avant tout partage public

- les conditions d'utilisation des fichiers publics Cardmarket (points V1 à V6 de `docs/05-sources-donnees-prix.md`) ;
- l'usage des visuels de la galerie Pokémon. Les noms et visuels sont autorisés par le porteur (CLAUDE.md §4), avec la mention de non-affiliation.

- 2026-11-09 : guide des prix refusé → prix de la veille gardés, mais liste des produits et visuels mis à jour (`build_sealed.py` écrit le fichier et sort en erreur ; `check_data.py` n'en fait qu'un avertissement si la date des prix est inchangée).

**2026-11-15 (suite)** : rapprochement Cardmarket des produits officiels sur le nom exact « <extension> <sorte> » (`CM_EXACT`
dans `expansions.py` ; jamais « … Display », « … (18 Boosters) », « Enhanced … ») ; liens `cmAuto` recalculés à chaque passage.
`build_sealed.py` écrit `imgUrl` (visuel officiel, hôtes de Pokémon seulement) pour les produits sans image enregistrée ; l'app
l'affiche directement. `fetch_images.py` écrit la raison d'un échec (réponse HTTP) dans le journal.
