#!/bin/bash
# Où en est Klutchy par rapport aux limites gratuites (Supabase et Cloudflare R2).
# Lancer depuis n'importe où : bash outils/consommation.sh
# Prérequis : `supabase login` et `npx wrangler@4 login` avec ses propres accès. Rien n'est modifié.
set -uo pipefail
cd "$(dirname "$0")/.."
REF=pyrnslaiyxkdfbpmdefk ORG=tdymumqkdstsoicpdybv

# jeton de la CLI Supabase (déjà sur le Mac après `supabase login`, jamais affiché ni écrit ailleurs)
TK=$(cat ~/.supabase/access-token 2>/dev/null || security find-generic-password -s "Supabase CLI" -w 2>/dev/null || true)
TK=${TK#go-keyring-base64:}; echo "$TK" | grep -q '^sbp_' || TK=$(echo "$TK" | base64 -d 2>/dev/null || true)

echo "=== Supabase (offre gratuite : 5 Go de bande passante par mois, base 500 Mo, fichiers 1 Go)"
supabase db query --remote=$REF --read-only -o json "select pg_size_pretty(pg_database_size(current_database())) base, coalesce(pg_size_pretty(sum((metadata->>'size')::bigint)), '0 octet') fichiers, count(*) nb_fichiers, (select count(*) from profiles) comptes, (select count(*) from clips) clips from storage.objects" 2>/dev/null \
  | python3 -c "import sys,json;d=json.load(sys.stdin);r=(d['rows'] if isinstance(d,dict) else d)[0];print(f\"Base : {r['base']}   Fichiers encore dans Supabase : {r['fichiers']} ({r['nb_fichiers']})   Comptes : {r['comptes']}   Clips : {r['clips']}\")" \
  || echo "(base illisible : refaire supabase login ?)"
if [ -n "$TK" ]; then
  curl -s -m 20 -H "Authorization: Bearer $TK" "https://api.supabase.com/v1/projects/$REF/analytics/endpoints/usage.api-counts?interval=7day" \
    | python3 -c "
import sys,json
r=json.load(sys.stdin).get('result',[])
print('Requêtes par jour (7 derniers jours) :')
for d in r: print('  %s  données %5d   connexion %4d   direct %4d   fichiers %4d' % (d['timestamp'][:10], d['total_rest_requests'], d['total_auth_requests'], d['total_realtime_requests'], d['total_storage_requests']))
" 2>/dev/null || echo "(compteur de requêtes indisponible)"
fi
echo "Bande passante exacte du mois : https://supabase.com/dashboard/org/$ORG/usage"

echo
echo "=== Cloudflare R2 (gratuit jusqu'à 10 Go stockés ; bande passante gratuite et illimitée)"
(cd outils/r2-videos && npx --yes wrangler@4 r2 bucket info klutchy-media 2>/dev/null | grep -E 'object_count|bucket_size') || echo "(R2 illisible : refaire npx wrangler@4 login ?)"
echo "Relais : 100 000 requêtes par jour gratuites. Détail : tableau de bord Cloudflare › Workers › klutchy-media › Metrics"
