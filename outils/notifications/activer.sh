#!/bin/bash
# Active les notifications push de Klutchy (à lancer une seule fois, depuis n'importe où) :
#   1. crée la paire de clés VAPID et la range dans les secrets Supabase (jamais dans le dépôt) ;
#   2. déploie la fonction d'envoi supabase/functions/push.
# Prérequis : `supabase login` et Node.js. Relancer le script ne recrée pas les clés si elles existent déjà.
set -euo pipefail
cd "$(dirname "$0")/../.."
REF=pyrnslaiyxkdfbpmdefk

if supabase secrets list --project-ref "$REF" 2>/dev/null | grep -q VAPID_PUBLIC; then
  echo "Les clés existent déjà : on ne les change pas (sinon les téléphones abonnés ne recevraient plus rien)."
else
  TMP=$(mktemp -d); trap 'rm -rf "$TMP"' EXIT
  npx --yes web-push@3.6.7 generate-vapid-keys --json > "$TMP/k.json"
  python3 -c "import json,sys; k=json.load(open(sys.argv[1])); open(sys.argv[2],'w').write('VAPID_PUBLIC=%s\nVAPID_PRIVATE=%s\n' % (k['publicKey'], k['privateKey']))" "$TMP/k.json" "$TMP/s.env"
  supabase secrets set --project-ref "$REF" --env-file "$TMP/s.env"
  echo "Clés rangées dans les secrets Supabase."
fi

supabase functions deploy push --project-ref "$REF" --no-verify-jwt --use-api
echo
echo "Vérification (doit afficher une clé) :"
curl -s "https://$REF.supabase.co/functions/v1/push"; echo
