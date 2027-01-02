#!/bin/bash
# Installe (ou met à jour) la fonction « push » (notifications envoyées par le serveur, même app fermée) dans le Supabase de
# Coolify (guide docs/46). À lancer dans le terminal du serveur (Coolify › Terminal › le serveur), en une ligne :
#   curl -fsSL https://raw.githubusercontent.com/XxSpeedTouchxX/pokemon-appli/claude/pokemon-app-mockup-1mxt7p/tools/supabase/functions/install-push.sh | bash
# Le script ne touche qu'au dossier des fonctions de Supabase : rien d'autre (ni Axicall Pilot, ni la base, ni les clés).
# Site : aucune variable à régler (clés créées toutes seules et gardées dans la base). Apps iPhone et Android (2027-01-02) :
# APNS_KEY, APNS_KEY_ID et GOOGLE_PLAY_KEY dans Coolify (docs/46) ; le script essaie ces clés à la fin.
set -euo pipefail
SRC="https://raw.githubusercontent.com/XxSpeedTouchxX/pokemon-appli/claude/pokemon-app-mockup-1mxt7p/tools/supabase/functions/push/index.ts"
stop() { echo "ARRÊT : $1"; exit 1; }

# Dossier des fonctions du Supabase installé par Coolify (celui qui contient la fonction « main »).
mapfile -t DIRS < <(ls -d /data/coolify/services/*/volumes/functions 2>/dev/null | while read -r d; do [ -f "$d/main/index.ts" ] && echo "$d"; done)
[ "${#DIRS[@]}" -eq 0 ] && stop "dossier des fonctions de Supabase introuvable (/data/coolify/services/…/volumes/functions)."
[ "${#DIRS[@]}" -gt 1 ] && { printf '  %s\n' "${DIRS[@]}"; stop "plusieurs Supabase trouvés : envoie cette liste à Claude."; }
DIR="${DIRS[0]}"
echo "Dossier des fonctions : $DIR"

mkdir -p "$DIR/push"
TMP="$(mktemp)"
curl -fsSL "$SRC" -o "$TMP" || stop "téléchargement depuis GitHub impossible."
grep -q "makeHandler" "$TMP" && grep -q "push_due" "$TMP" && grep -q "encryptPush" "$TMP" || stop "fichier téléchargé incomplet."
[ -f "$DIR/push/index.ts" ] && cp "$DIR/push/index.ts" "$DIR/push/index.ts.avant-$(date +%Y%m%d-%H%M%S)"
mv "$TMP" "$DIR/push/index.ts"
chmod 644 "$DIR/push/index.ts"
echo "OK : fonction « push » installée ($(wc -l < "$DIR/push/index.ts") lignes)."

# Essai : la clé publique doit répondre (elle est créée au premier appel si 036 est installé).
sleep 2
R="$(curl -s -m 20 https://api.dropicards.fr/functions/v1/push/key || true)"
if echo "$R" | grep -q '"key"'; then echo "OK : la fonction répond et la clé d'envoi est prête."
else echo "À VÉRIFIER : réponse de la fonction : ${R:-aucune}. As-tu installé 036_notifications_push.sql dans Studio ? Sinon, redémarre Supabase dans Coolify puis relance cette commande."; fi

# Clés des apps : essayées chez Apple et Google avec un jeton imaginaire (aucune notification envoyée, clés jamais affichées).
C="$(docker ps --format '{{.Names}}' | grep -m1 'supabase-edge-functions' || true)"
[ -z "$C" ] && exit 0
K="$(docker exec "$C" printenv SUPABASE_SERVICE_ROLE_KEY 2>/dev/null || true)"
R="$(curl -s -m 60 -X POST -H "Authorization: Bearer $K" https://api.dropicards.fr/functions/v1/push/check || true)"
for A in apple google; do
  V="$(echo "$R" | sed -n "s/.*\"$A\":\"\([^\"]*\).*/\1/p")"
  if [ "$V" = "ok" ]; then echo "OK : clé $A acceptée, notifications de l'app prêtes."; else echo "À FAIRE, clé $A : ${V:-pas de réponse} (docs/46)."; fi
done
