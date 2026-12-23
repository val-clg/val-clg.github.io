# Écussons de rang en 3D

L'écusson Klutchy, avec son K, dans une matière différente à chaque rang : béton brut (Commun), métal bleu brossé (Rare), verre violet chargé d'énergie (Épique), or holographique avec un K noir (Légendaire). Rendu dans Blender, avec la forme lue dans `outils/ecusson-blender/ecusson.py`.

- `ecussons.py` : les quatre écussons, de trois quarts, sur fond transparent. `ICONE=1` retire les pièces flottantes du Légendaire, illisibles en petit.
- `montee.py` : le passage d'un rang au suivant, 48 images à 30 par seconde. L'écusson se fissure, éclate à la 15e image, et le nouveau sort en tournant.
- `webp.py` : conversion en WebP transparent.
- `fabriquer.sh` : fait tout et range les fichiers dans `assets/ranks/` (`rang_*.webp`, `montee_*.webp`).

Test rapide d'une image : `blender -b -P montee.py -- rare epique 360 24 18` (sortie dans le dossier courant).

Après un changement : augmenter le `?v=N` de `rang_*` dans `js/app.js`, `js/export.js` et `sw.js`, et celui de `montee_*` dans `js/rangs.js`. Si l'instant du choc ou le nombre d'images change, mettre à jour `PL` dans `js/rangs.js`.
