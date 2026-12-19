#!/bin/bash
# Sauvegarde complète des données de Klutchy (toutes les tables + les comptes) sur cet ordinateur.
# L'offre gratuite de Supabase ne garde aucune sauvegarde : c'est la nôtre. Lecture seule, rien n'est modifié.
# Lancée chaque dimanche par le Mac (voir outils/sauvegarde-installer.sh), ou à la main : bash outils/sauvegarde.sh
# Les fichiers vont dans ~/Klutchy-sauvegarde-supabase/AAAA-MM-JJ/, JAMAIS dans le dépôt (il est public
# et les comptes contiennent les mots de passe chiffrés). Les 8 dernières sauvegardes sont gardées.
set -uo pipefail
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
REF=pyrnslaiyxkdfbpmdefk
ROOT="$HOME/Klutchy-sauvegarde-supabase"   # hors de Documents : macOS y interdit l'accès aux tâches automatiques
DIR="$ROOT/$(date +%Y-%m-%d)"
mkdir -p "$DIR" && chmod 700 "$ROOT" "$DIR"

Q() { supabase db query --remote=$REF --read-only -o json "$1" 2>/dev/null; }
TABLES=$(Q "select string_agg(table_name, ' ' order by table_name) t from information_schema.tables where table_schema='public' and table_type='BASE TABLE'" \
  | python3 -c "import sys,json;d=json.load(sys.stdin);print((d['rows'] if isinstance(d,dict) else d)[0]['t'])") \
  || { echo "$(date) : base injoignable (supabase login ?)" >> "$ROOT/journal.txt"; exit 1; }

ok=0; ko=""
for t in $TABLES auth.users auth.identities; do
  case $t in *.*) s=${t%%.*} n=${t#*.};; *) s=public n=$t;; esac
  if Q "select coalesce(json_agg(x),'[]') j from $s.\"$n\" x" | python3 -c "
import sys,json
d=json.load(sys.stdin);j=(d['rows'] if isinstance(d,dict) else d)[0]['j']
j=json.loads(j) if isinstance(j,str) else j
json.dump(j,open(sys.argv[1],'w'))" "$DIR/$s.$n.json"; then ok=$((ok+1)); else ko="$ko $t"; fi
done

# ne garder que les 8 dernières sauvegardes datées
ls -1d "$ROOT"/20??-??-?? 2>/dev/null | sort -r | tail -n +9 | while read -r old; do rm -rf "$old"; done
echo "$(date) : $ok tables sauvegardées dans $DIR${ko:+ ; ÉCHEC :$ko}" | tee -a "$ROOT/journal.txt"
[ -z "$ko" ]
