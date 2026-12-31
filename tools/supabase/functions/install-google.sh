#!/bin/bash
# Installe (ou met à jour) la fonction « google » dans le Supabase de Coolify (guide docs/60).
# À lancer dans le terminal du serveur (Coolify › Terminal › le serveur), en une ligne :
#   curl -fsSL https://raw.githubusercontent.com/XxSpeedTouchxX/pokemon-appli/claude/pokemon-app-mockup-1mxt7p/tools/supabase/functions/install-google.sh | bash
# Le script ne touche qu'au dossier des fonctions de Supabase : rien d'autre (ni Axicall Pilot, ni la base, ni les clés).
set -euo pipefail
SRC="https://raw.githubusercontent.com/XxSpeedTouchxX/pokemon-appli/claude/pokemon-app-mockup-1mxt7p/tools/supabase/functions/google/index.ts"
stop() { echo "ARRÊT : $1"; exit 1; }

# Dossier des fonctions du Supabase installé par Coolify (celui qui contient la fonction « main »).
mapfile -t DIRS < <(ls -d /data/coolify/services/*/volumes/functions 2>/dev/null | while read -r d; do [ -f "$d/main/index.ts" ] && echo "$d"; done)
[ "${#DIRS[@]}" -eq 0 ] && stop "dossier des fonctions de Supabase introuvable (/data/coolify/services/…/volumes/functions)."
[ "${#DIRS[@]}" -gt 1 ] && { printf '  %s\n' "${DIRS[@]}"; stop "plusieurs Supabase trouvés : envoie cette liste à Claude."; }
DIR="${DIRS[0]}"
echo "Dossier des fonctions : $DIR"

mkdir -p "$DIR/google"
TMP="$(mktemp)"
curl -fsSL "$SRC" -o "$TMP" || stop "téléchargement depuis GitHub impossible."
grep -q "makeHandler" "$TMP" && grep -q "googleJwt" "$TMP" || stop "fichier téléchargé incomplet."
[ -f "$DIR/google/index.ts" ] && cp "$DIR/google/index.ts" "$DIR/google/index.ts.avant-$(date +%Y%m%d-%H%M%S)"
mv "$TMP" "$DIR/google/index.ts"
chmod 644 "$DIR/google/index.ts"
echo "OK : fonction « google » installée ($(wc -l < "$DIR/google/index.ts") lignes)."

# Clé Google vue par le service des fonctions (valeur jamais affichée), puis essai réel chez Google.
C="$(docker ps --format '{{.Names}}' | grep -m1 'supabase-edge-functions' || true)"
[ -z "$C" ] && { echo "Service des fonctions introuvable : vérifie dans Coolify que Supabase tourne."; exit 0; }
if ! docker exec "$C" sh -c 'test -n "$GOOGLE_PLAY_KEY"' 2>/dev/null; then
  echo "À FAIRE : GOOGLE_PLAY_KEY n'est pas encore réglée (guide docs/60)."; exit 0
fi
echo "OK : GOOGLE_PLAY_KEY est réglée. Essai chez Google…"
K="$(docker exec "$C" printenv SUPABASE_SERVICE_ROLE_KEY 2>/dev/null || true)"
R="$(curl -s -m 60 -X POST -H "Authorization: Bearer $K" https://api.dropicards.fr/functions/v1/google/test || true)"
if echo "$R" | grep -q '"ok":true'; then echo "OK : Google répond, et la base est prête (071)."; else echo "À VOIR : $R"; fi
