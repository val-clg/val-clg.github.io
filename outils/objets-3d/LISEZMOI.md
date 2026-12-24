# Objets en 3D de l'appli

Bannières de profil, cadres d'avatar, bouteilles de nitro (boosts), cœur et écusson des animations. Tout est rendu dans Blender en ligne de commande.

- `studio.py` : matières, lumières et ciel communs. `degrade()` fait le ciel en dégradé que reflètent les métaux.
- `bannieres.py` : les 30 bannières (rapport 15:8, le sujet à droite, car le pseudo est à gauche).
- `cadres.py` : les 25 cadres. Image carrée transparente, la photo occupe le milieu sur 1/1,6 de la largeur.
- `nitro_coeur.py` : les trois boosts, le cœur du j'aime et l'écusson de la Hype, en planches de vues (`assets/fx/`).

Essai rapide puis rendu final (un ou deux rendus à la fois au plus, sinon la carte graphique manque de mémoire) :

```bash
blender -b -P bannieres.py -- /tmp/essai 480 24 b_lave,b_glace
blender -b -P bannieres.py -- /tmp/final 1200 160 b_lave
blender -b -P cadres.py -- /tmp/final 384 128 f_dragon
blender -b -P ../rangs-3d/webp.py -- 82 /tmp/final/b_lave.png ../../assets/cos/b_lave.webp
```

Chaque objet a deux images : `assets/cos/<id>.webp` et une petite dans `assets/cos/p/` (bannières 300 px, cadres 128 px).

Pour un nouvel objet : la scène ici, l'identifiant dans `BANNER` ou `FRAME` de `js/cosmetiques3d.js`, son nom et sa rareté dans `ITEMS`, et un objectif qui le donne dans un fichier SQL. Après un changement d'image, augmenter `V` dans `js/cosmetiques3d.js`.
