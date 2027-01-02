# Inventaire pour l'assurance (PKM-App, vivant)

> 2 janvier 2027, point C5 du document 63. Demande du porteur : un PDF « le plus professionnel possible avec le plus d'infos », inclus dans le DropiPass. Construit sur la branche `claude/inventaire-assurance`, **pas publié sans son accord**.

## 1. Peut-on faire valoir ce PDF auprès d'une assurance ?

**Oui comme pièce du dossier de l'assuré, non comme garantie.** La preuve est libre, mais c'est à l'assuré de prouver qu'il possédait les objets et ce qu'ils valaient. L'assureur, son expert ou un juge apprécie. Dropicards n'a aucun agrément à demander pour fournir un inventaire, mais ne doit jamais l'appeler expertise, certificat ou garantie.

| Ce qui pèse | Ce que fait l'app |
|---|---|
| Photos personnelles et datées, d'avant le sinistre | Recto, verso, étiquette, avec la date d'ajout |
| Factures, tickets | Photo ou PDF, joints au document |
| Numéro de certificat (PSA, PCA, CCC) | Champ dédié pour une carte gradée |
| Valeur avec source et date | Sur chaque ligne, méthode expliquée |
| Document transmis à l'assureur avant le sinistre | Conseil affiché dans l'app |
| Estimation d'un professionnel, valeur agréée | Conseil affiché ; l'app ne la remplace pas |

Une liste et des cotes seules ne suffisent pas : le tribunal de Saint-Malo (13 janvier 2026, RG 25/00710) a donné tort à une assurée qui n'avait que d'anciennes photos et des cotations en ligne pour ses pièces d'or.

**Sources lues :** [Service Public, vol et assurance](https://www.service-public.gouv.fr/particuliers/vosdroits/F2028) ; [décision de Saint-Malo](https://www.courdecassation.fr/decision/698a4f11cdc6046d47aca3b1) ; [Leocare, assureur, cartes Pokémon](https://leocare.eu/fr/assurance-habitation-en-ligne/cartes-pokemon/). **Source secondaire :** [article de Me Kohen](https://kohenavocats.com/cartes-a-collectionner-consoles-jeux-video-voles-indemnisation-refusee-assurance-prouver-valeur-etre-paye/), qui cite Cass. 10 mars 2004 n° 03-10.154 et TJ Albi 9 juin 2026 (52 888,67 € accordés pour des cartes) ; ces deux décisions n'ont pas été lues directement.

**Conseillé avant une communication publique :** une relecture par l'avocat du porteur, et la réponse écrite d'un ou deux assureurs sur un PDF d'exemple.

## 2. Ce qui est construit

- Mon profil › « Inventaire pour l'assurance », réservé au DropiPass ; ligne ajoutée à l'offre.
- Informations de l'assuré, du contrat et du rangement ; par objet : 4 photos ou documents, certificat, date d'achat, prix payé, vendeur, remarques.
- PDF : page de garde, synthèse, inventaire détaillé avec visuels, fiches et justificatifs, méthode, déclaration à signer.
- Le prix et la date d'un ajout rapide (cote du jour) ne sont jamais présentés comme un prix payé.
- Tout reste sur le téléphone : ni photo, ni facture, ni adresse envoyées à Dropicards. **Conséquence :** changer de téléphone fait perdre ces photos (pas le PDF déjà enregistré).
- Code : `tools/web/assure.js`, `assure-pdf.mjs`, `assure.css`, test `e2e/t-assure.mjs`. Coût : 0 € (pdf-lib, licence MIT, sur le téléphone).

## 3. Limites et suite

- **Android :** le partage du PDF demande une nouvelle version de l'app (module `FichiersPlugin.java`, pas encore compilé ni essayé). Site et app iPhone : partage du téléphone, **essai sur un vrai iPhone à faire**.
- Site `/decouvrir/` (tarifs) et textes des stores : à compléter au moment de la publication.
- Idées, non construites : rappel annuel de mise à jour, sauvegarde en ligne chiffrée des justificatifs, estimation par un professionnel partenaire.
