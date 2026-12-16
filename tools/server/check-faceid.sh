#!/bin/bash
# Vérifie que Face ID / Touch ID / empreinte (clés d'accès) peut marcher sur le serveur de Dropicards (guide docs/26).
# LECTURE SEULE : ne change rien (ni Supabase, ni Axicall Pilot, ni la base). À lancer dans le terminal du serveur
# (Coolify › Terminal › localhost › Connect), en une ligne :
#   curl -fsSL https://raw.githubusercontent.com/XxSpeedTouchxX/pokemon-appli/claude/pokemon-app-mockup-1mxt7p/tools/server/check-faceid.sh | bash
# Il affiche des lignes « OK » ou « À CORRIGER ». Les clés secrètes ne sont jamais affichées.
set -uo pipefail
# Clé publique « anon » de l'app (déjà visible par tous dans dropicards.fr, ce n'est pas un secret).
ANON="$(curl -fsSL -m 20 https://raw.githubusercontent.com/XxSpeedTouchxX/pokemon-appli/claude/pokemon-app-mockup-1mxt7p/tools/web/cloud.js 2>/dev/null | grep -o "CLOUD_KEY = '[^']*'" | head -1 | cut -d"'" -f2 || true)"
PB=0
[ -z "$ANON" ] && echo "(clé publique de l'app non lue depuis GitHub : l'essai réel de l'étape 5 sera refusé)"
ok() { echo "OK : $1"; }
ko() { echo "À CORRIGER : $1"; PB=$((PB + 1)); }
echo "=== Face ID sur le serveur de Dropicards ==="

# 1. Le conteneur de Supabase Auth et sa version.
C="$(docker ps --format '{{.Names}}' | grep -iE 'supabase-auth|gotrue' | head -1)"
if [ -z "$C" ]; then ko "conteneur Supabase Auth introuvable (docker ps). Supabase est-il démarré dans Coolify ?"; else
  IMG="$(docker inspect -f '{{.Config.Image}}' "$C")"
  echo "Conteneur : $C · image : $IMG"
  V="$(echo "$IMG" | grep -oE '[0-9]+\.[0-9]+\.[0-9]+' | head -1)"
  MIN="$(echo "$V" | cut -d. -f2)"
  if [ -n "$V" ] && [ "$(echo "$V" | cut -d. -f1)" -ge 2 ] && [ "${MIN:-0}" -ge 188 ]; then ok "version $V (2.188 ou plus : Face ID possible)"
  else ko "version ${V:-inconnue} : Face ID demande 2.188 ou plus. Mettre image: supabase/gotrue:v2.197.0 (étape A)."; fi

  # 2. Les 4 réglages (aucun secret parmi eux).
  ENV="$(docker inspect -f '{{range .Config.Env}}{{println .}}{{end}}' "$C")"
  get() { echo "$ENV" | grep -E "^$1=" | head -1 | cut -d= -f2-; }
  [ "$(get GOTRUE_PASSKEY_ENABLED)" = "true" ] && ok "GOTRUE_PASSKEY_ENABLED=true" || ko "GOTRUE_PASSKEY_ENABLED vaut « $(get GOTRUE_PASSKEY_ENABLED) » au lieu de true (étape A)."
  [ "$(get GOTRUE_WEBAUTHN_RP_ID)" = "dropicards.fr" ] && ok "GOTRUE_WEBAUTHN_RP_ID=dropicards.fr" || ko "GOTRUE_WEBAUTHN_RP_ID vaut « $(get GOTRUE_WEBAUTHN_RP_ID) » au lieu de dropicards.fr (étape A)."
  [ -n "$(get GOTRUE_WEBAUTHN_RP_DISPLAY_NAME)" ] && ok "GOTRUE_WEBAUTHN_RP_DISPLAY_NAME=$(get GOTRUE_WEBAUTHN_RP_DISPLAY_NAME)" || ko "GOTRUE_WEBAUTHN_RP_DISPLAY_NAME absent (étape A)."
  O="$(get GOTRUE_WEBAUTHN_RP_ORIGINS)"
  echo "$O" | grep -q 'https://dropicards.fr' && ok "GOTRUE_WEBAUTHN_RP_ORIGINS=$O" || ko "GOTRUE_WEBAUTHN_RP_ORIGINS vaut « $O » : il faut https://dropicards.fr,https://www.dropicards.fr (étape A)."
  echo "$O" | grep -q 'www.dropicards.fr' || echo "  (conseil : ajouter aussi https://www.dropicards.fr, pour qui ouvre le site avec www)"

  # 3. Erreurs récentes de Supabase Auth sur Face ID.
  L="$(docker logs --since 48h "$C" 2>&1 | grep -iE 'webauthn|passkey' | grep -iE 'error|invalid|fail' | tail -5)"
  [ -z "$L" ] && ok "aucune erreur Face ID dans les journaux des 48 dernières heures" || { ko "erreurs Face ID dans les journaux (envoie ces lignes à Claude) :"; echo "$L" | cut -c1-300; }
fi

# 4. Le fichier de Coolify (ce qu'il remettra au prochain redémarrage).
F="$(grep -lE 'supabase/gotrue' /data/coolify/services/*/docker-compose.y*ml 2>/dev/null | head -1)"
if [ -n "$F" ]; then
  echo "Fichier de Coolify : $F"
  grep -oE 'supabase/gotrue:[^ "]*' "$F" | head -1 | sed 's/^/  image prévue : /'
  grep -cE 'GOTRUE_PASSKEY_ENABLED|GOTRUE_WEBAUTHN_RP_(ID|DISPLAY_NAME|ORIGINS)' "$F" | sed 's/^/  réglages Face ID présents : /;s/$/ sur 4/'
fi

# 5. Essai réel : le serveur prépare-t-il une connexion Face ID ?
R="$(curl -s -m 20 -o /tmp/faceid.$$ -w '%{http_code}' -X POST https://api.dropicards.fr/auth/v1/passkeys/authentication/options \
  -H "apikey: $ANON" -H "Authorization: Bearer $ANON" -H 'Content-Type: application/json' -d '{}' || true)"; R="${R:-000}"
B="$(head -c 300 /tmp/faceid.$$ 2>/dev/null)"; rm -f /tmp/faceid.$$
case "$R" in
  200) echo "$B" | grep -q 'challenge' && ok "api.dropicards.fr prépare bien une connexion Face ID (réponse 200)" || ko "réponse 200 inattendue : $B" ;;
  404) ko "api.dropicards.fr répond 404 : la connexion Face ID n'existe pas sur ce serveur (version trop ancienne ou PASSKEY_ENABLED absent)." ;;
  000) ko "api.dropicards.fr ne répond pas (réseau, ou Supabase arrêté)." ;;
  *)   ko "api.dropicards.fr répond $R : $B" ;;
esac

# 6. Fichier lu par Apple pour Face ID dans l'app iPhone (docs/26 §3 ter).
# Apple lit d'abord /.well-known/…, sinon le même fichier à la racine du site.
H="$(curl -s -m 20 -D - -o /tmp/aasa.$$ https://dropicards.fr/.well-known/apple-app-site-association || true)"
grep -q 'X2DVDTFV47' /tmp/aasa.$$ 2>/dev/null || { echo "  /.well-known/ : $(echo "$H" | head -1 | tr -d '\r') ; essai à la racine du site"; H="$(curl -s -m 20 -D - -o /tmp/aasa.$$ https://dropicards.fr/apple-app-site-association || true)"; }
if grep -q 'X2DVDTFV47.fr.dropicards.app' /tmp/aasa.$$ 2>/dev/null; then ok "dropicards.fr publie apple-app-site-association pour l'app iPhone"
  echo "$H" | grep -qi '^content-type: *application/json' && ok "le fichier est servi en JSON" || echo "  (conseil : servir ce fichier en application/json, bloc « apple-app-site-association » de tools/server/coolify-nginx.conf)"
else ko "dropicards.fr ne publie pas encore apple-app-site-association ($(echo "$H" | head -1 | tr -d '\r'))."
  V="$(curl -s -m 20 https://dropicards.fr/sw.js | grep -o 'pkm-demo-v[0-9]*' | head -1)"
  echo "  version du site en ligne : ${V:-inconnue} (le fichier est arrivé avec la v395 : si c'est moins, le site n'est pas encore à jour)"; fi
rm -f /tmp/aasa.$$

echo "=== Bilan ==="
if [ "$PB" -eq 0 ]; then echo "TOUT EST BON côté serveur. Si Face ID échoue encore : essaie sur https://dropicards.fr dans Safari (pas dans l'app) et envoie la capture du message."
else echo "$PB point(s) à corriger : suis l'étape A du guide docs/26 (Coolify › Supabase › Edit Compose File), puis relance cette commande."; fi
