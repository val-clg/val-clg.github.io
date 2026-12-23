#!/bin/bash
# Refait les écussons de rang et les trois montées, puis les fichiers de l'appli (environ 4 minutes). Voir LISEZMOI.md
set -e
ICI="$(cd "$(dirname "$0")" && pwd)"; SORTIE="$ICI/../../assets/ranks"; TMP="$(mktemp -d)"; cd "$TMP"
ICONE=1 blender -b -P "$ICI/ecussons.py" -- commun,rare,epique,legendaire 512 160 >/dev/null
L=(); for k in commun rare epique legendaire; do ffmpeg -y -loglevel error -i $k.png -vf "crop=330:330:75:98" -frames:v 1 i_$k.png; L+=("$TMP/i_$k.png" "$SORTIE/rang_$k.webp"); done
blender -b -P "$ICI/webp.py" -- 86 "${L[@]}" >/dev/null
L=(); for x in "commun rare" "rare epique" "epique legendaire"; do set -- $x; blender -b -P "$ICI/montee.py" -- $1 $2 480 40 1-48 >/dev/null; ffmpeg -y -loglevel error -i a_$2/f_%02d.png -vf "scale=432:432:flags=lanczos,tile=8x6" -frames:v 1 p_$2.png; L+=("$TMP/p_$2.png" "$SORTIE/montee_$2.webp"); done
blender -b -P "$ICI/webp.py" -- 70 "${L[@]}" >/dev/null
echo "Fait. Images de travail : $TMP"
