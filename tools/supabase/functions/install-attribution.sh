#!/bin/bash
# Installe (ou met à jour) la fonction « attribution » (origine Apple Ads des installations de l'app iPhone) dans le
# Supabase de Coolify. À lancer dans le terminal du serveur (Coolify › Terminal › localhost › Connect), en une ligne :
#   curl -fsSL https://raw.githubusercontent.com/XxSpeedTouchxX/pokemon-appli/claude/pokemon-app-mockup-1mxt7p/tools/supabase/functions/install-attribution.sh | bash
# Le script ne touche qu'au dossier des fonctions de Supabase : rien d'autre (ni Axicall Pilot, ni la base, ni les clés).
# Aucune clé à régler : l'API d'attribution d'Apple n'en demande pas. Avant : 054_attribution_apple_ads.sql dans Studio.
set -euo pipefail
SRC="https://raw.githubusercontent.com/XxSpeedTouchxX/pokemon-appli/claude/pokemon-app-mockup-1mxt7p/tools/supabase/functions/attribution/index.ts"
stop() { echo "ARRÊT : $1"; exit 1; }

mapfile -t DIRS < <(ls -d /data/coolify/services/*/volumes/functions 2>/dev/null | while read -r d; do [ -f "$d/main/index.ts" ] && echo "$d"; done)
[ "${#DIRS[@]}" -eq 0 ] && stop "dossier des fonctions de Supabase introuvable (/data/coolify/services/…/volumes/functions)."
[ "${#DIRS[@]}" -gt 1 ] && { printf '  %s\n' "${DIRS[@]}"; stop "plusieurs Supabase trouvés : envoie cette liste à Claude."; }
DIR="${DIRS[0]}"
echo "Dossier des fonctions : $DIR"

mkdir -p "$DIR/attribution"
TMP="$(mktemp)"
curl -fsSL "$SRC" -o "$TMP" || stop "téléchargement depuis GitHub impossible."
grep -q "makeHandler" "$TMP" && grep -q "api-adservices.apple.com" "$TMP" || stop "fichier téléchargé incomplet."
[ -f "$DIR/attribution/index.ts" ] && cp "$DIR/attribution/index.ts" "$DIR/attribution/index.ts.avant-$(date +%Y%m%d-%H%M%S)"
mv "$TMP" "$DIR/attribution/index.ts"
chmod 644 "$DIR/attribution/index.ts"
echo "OK : fonction « attribution » installée ($(wc -l < "$DIR/attribution/index.ts") lignes)."
echo "Étape suivante : ouvre https://api.dropicards.fr/functions/v1/attribution dans ton navigateur : tu dois voir « \"ok\":true »."
