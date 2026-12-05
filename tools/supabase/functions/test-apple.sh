#!/usr/bin/env bash
# Demande à Apple une notification de test (2026-12-04, guide docs/50, étape 5) : App Store Connect n'a pas de bouton
# pour ça. À coller dans le terminal de Coolify (localhost). N'affiche aucune clé.
# Apple envoie une notification « TEST » à l'adresse réglée pour la production et pour la Sandbox ; la fonction « apple »
# relit l'état de l'envoi quelques secondes plus tard. « SUCCESS » = le serveur Dropicards l'a bien reçue.
set -u
C="$(docker ps --format '{{.Names}}' | grep -m1 'supabase-edge-functions' || true)"
if [ -z "$C" ]; then echo "ARRÊT : je ne trouve pas Supabase (conteneur supabase-edge-functions)."; exit 1; fi
K="$(docker exec "$C" printenv SUPABASE_SERVICE_ROLE_KEY 2>/dev/null || true)"
if [ -z "$K" ]; then echo "ARRÊT : clé du serveur introuvable dans Supabase."; exit 1; fi
echo "Demande envoyée à Apple, réponse dans une dizaine de secondes…"
R="$(curl -s -m 60 -X POST -H "Authorization: Bearer $K" https://api.dropicards.fr/functions/v1/apple/test)"
echo "Réponse : $R"
for E in Production Sandbox; do
  if echo "$R" | grep -q "\"$E\":{[^}]*\"envoi\":\"SUCCESS\""; then echo "OK : $E : notification de test reçue par le serveur Dropicards.";
  elif [ "$E" = Production ] && echo "$R" | grep -q '401 (normal'; then echo "NORMAL : Production : Apple refuse tant qu'aucune version de l'app n'est en ligne (à refaire après la publication).";
  else echo "À VOIR : $E : pas de « SUCCESS » (envoie-moi la ligne « Réponse » ci-dessus)."; fi
done
# Heure du serveur comparée à celle d'Apple (un décalage de plus d'une minute fait refuser la clé).
D="$(curl -sI -m 15 https://api.storekit-sandbox.itunes.apple.com | tr -d '\r' | sed -n 's/^[Dd]ate: //p')"
if [ -n "$D" ]; then
  GAP=$(( $(date -u +%s) - $(date -u -d "$D" +%s) )); GAP=${GAP#-}
  if [ "$GAP" -le 60 ]; then echo "OK : heure du serveur juste (écart de ${GAP} s avec Apple)."; else echo "À VOIR : l'heure du serveur est décalée de ${GAP} s par rapport à Apple."; fi
fi
