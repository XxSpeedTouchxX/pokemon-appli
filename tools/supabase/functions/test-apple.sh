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
  else echo "À VOIR : $E : pas de « SUCCESS » (envoie-moi la ligne « Réponse » ci-dessus)."; fi
done
