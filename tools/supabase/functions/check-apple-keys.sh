#!/usr/bin/env bash
# Vérifie les 3 réglages Apple de la fonction « apple » (2026-12-04, guide docs/50, étape 4), sans jamais afficher la clé
# privée. L'ID de la clé et l'ID de l'émetteur ne sont pas secrets : ils sont affichés pour les comparer à App Store Connect.
set -u
C="$(docker ps --format '{{.Names}}' | grep -m1 'supabase-edge-functions' || true)"
if [ -z "$C" ]; then echo "ARRÊT : je ne trouve pas Supabase (conteneur supabase-edge-functions)."; exit 1; fi
ISS="$(docker exec "$C" printenv APPLE_ISSUER_ID 2>/dev/null || true)"
KID="$(docker exec "$C" printenv APPLE_KEY_ID 2>/dev/null || true)"
PK="$(docker exec "$C" printenv APPLE_PRIVATE_KEY 2>/dev/null || true)"
echo "APPLE_ISSUER_ID = [$ISS]"
if echo "$ISS" | grep -Eq '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'; then echo "OK : forme d'un ID d'émetteur.";
else echo "À VOIR : ce n'est pas la forme d'un ID d'émetteur (xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx, en haut de la page des clés). Espaces en trop ?"; fi
echo "APPLE_KEY_ID = [$KID]"
if echo "$KID" | grep -Eq '^[A-Z0-9]{10}$'; then echo "OK : forme d'un ID de clé (10 caractères).";
else echo "À VOIR : un ID de clé fait 10 lettres majuscules et chiffres (fin du nom du fichier SubscriptionKey_XXXXXXXXXX.p8)."; fi
B="$(printf '%s' "$PK" | sed 's/\\n/\n/g' | sed 's/-----[^-]*-----//g' | tr -d ' \n\r\t')"
T="$(mktemp)"; { echo "-----BEGIN PRIVATE KEY-----"; printf '%s\n' "$B" | fold -w 64; echo "-----END PRIVATE KEY-----"; } > "$T"
if openssl pkey -in "$T" -noout -text 2>/dev/null | grep -Eq 'prime256v1|P-256'; then echo "OK : APPLE_PRIVATE_KEY est une clé Apple lisible (P-256), ${#B} caractères.";
else echo "À VOIR : APPLE_PRIVATE_KEY n'est pas lisible (${#B} caractères ; une clé Apple en fait environ 200). Recolle tout le contenu du fichier .p8."; fi
rm -f "$T"
echo "Rappel : la clé doit venir d'App Store Connect › Utilisateurs et accès › Intégrations › « Achat intégré » (fichier SubscriptionKey_….p8),"
echo "et l'ID de la clé doit être celui de CETTE clé. Une clé « App Store Connect API » (AuthKey_….p8) est refusée par Apple ici."
