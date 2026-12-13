#!/bin/bash
# Installe (ou met à jour) la fonction « ebay » (annonces eBay de la fiche, API officielle Browse) dans le Supabase de
# Coolify. À lancer dans le terminal du serveur (Coolify › Terminal › le serveur), en une ligne :
#   curl -fsSL https://raw.githubusercontent.com/XxSpeedTouchxX/pokemon-appli/claude/pokemon-app-mockup-1mxt7p/tools/supabase/functions/install-ebay.sh | bash
# Le script ne touche qu'au dossier des fonctions de Supabase : rien d'autre (ni Axicall Pilot, ni la base, ni les clés).
# Variables à régler dans Coolify (service Supabase › supabase-edge-functions) : EBAY_CLIENT_ID et EBAY_CLIENT_SECRET
# (déjà là depuis le 2026-12-13) et, une fois la campagne eBay Partner Network créée, EBAY_CAMPAIGN_ID (facultatif).
set -euo pipefail
SRC="https://raw.githubusercontent.com/XxSpeedTouchxX/pokemon-appli/claude/pokemon-app-mockup-1mxt7p/tools/supabase/functions/ebay/index.ts"
stop() { echo "ARRÊT : $1"; exit 1; }

mapfile -t DIRS < <(ls -d /data/coolify/services/*/volumes/functions 2>/dev/null | while read -r d; do [ -f "$d/main/index.ts" ] && echo "$d"; done)
[ "${#DIRS[@]}" -eq 0 ] && stop "dossier des fonctions de Supabase introuvable (/data/coolify/services/…/volumes/functions)."
[ "${#DIRS[@]}" -gt 1 ] && { printf '  %s\n' "${DIRS[@]}"; stop "plusieurs Supabase trouvés : envoie cette liste à Claude."; }
DIR="${DIRS[0]}"
echo "Dossier des fonctions : $DIR"

mkdir -p "$DIR/ebay"
TMP="$(mktemp)"
curl -fsSL "$SRC" -o "$TMP" || stop "téléchargement depuis GitHub impossible."
grep -q "makeHandler" "$TMP" && grep -q "item_summary/search" "$TMP" || stop "fichier téléchargé incomplet."
[ -f "$DIR/ebay/index.ts" ] && cp "$DIR/ebay/index.ts" "$DIR/ebay/index.ts.avant-$(date +%Y%m%d-%H%M%S)"
mv "$TMP" "$DIR/ebay/index.ts"
chmod 644 "$DIR/ebay/index.ts"
echo "OK : fonction « ebay » installée ($(wc -l < "$DIR/ebay/index.ts") lignes)."

# Les clés sont-elles passées au service des fonctions ? (on regarde seulement si elles existent, sans les afficher)
CT="$(docker ps --format '{{.Names}}' | grep -E 'supabase-edge-functions' | head -n1 || true)"
if [ -n "$CT" ]; then
  for V in EBAY_CLIENT_ID EBAY_CLIENT_SECRET EBAY_CAMPAIGN_ID; do
    if docker exec "$CT" sh -c "[ -n \"\${$V:-}\" ]" 2>/dev/null; then echo "OK : $V présente."; else
      [ "$V" = EBAY_CAMPAIGN_ID ] && echo "INFO : $V absente (liens eBay normaux, sans affiliation, tant que la campagne n'est pas créée)." || echo "ATTENTION : $V absente du service des fonctions."; fi
  done
else
  echo "INFO : conteneur supabase-edge-functions introuvable, vérification des clés sautée."
fi
echo "Étape suivante : ouvre https://api.dropicards.fr/functions/v1/ebay?test=1 dans ton navigateur : « jeton » doit dire « OK »."
