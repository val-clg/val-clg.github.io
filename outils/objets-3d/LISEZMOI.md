# Objets en 3D de l'appli

Bannières de profil, cadres d'avatar, bouteilles de nitro (boosts), cœur et écusson des animations. Tout est rendu dans Blender en ligne de commande.

- `plaque.py` : le bouton Objectifs, en haut à gauche du fil (triangle d'émail jaune et coffre noir), 5 s de rendu : `blender --background --python plaque.py -- plaque.png`, puis `cwebp -q 92 -resize 288 288 plaque.png -o ../../assets/fx/objectifs.webp` et `?v=N` +1 dans `index.html` et `sw.js`.
- `studio.py` : matières, lumières et ciel communs. `degrade()` fait le ciel en dégradé que reflètent les métaux.
- `bannieres.py` : les 30 bannières (rapport 15:8, le sujet à droite, car le pseudo est à gauche).
- `cadres.py` : les 25 cadres. Image carrée transparente, la photo occupe le milieu sur 1/1,6 de la largeur.
- `anim_bannieres.py` et `anim_cadres.py` : le mouvement de chaque objet, dans une fonction `m_<id>`. Elle reçoit les variables de la scène et inscrit ce qui bouge avec `anime(f(t))`, t allant de 0 à 1 sur une boucle qui se referme sans saut.
- `assemble.py` : transforme les images calculées en fichiers de l'appli (vidéo muette pour une bannière, WebP animé transparent pour un cadre).
- `nitro_coeur.py` : les trois boosts, le cœur du j'aime et l'écusson de la Hype, en planches de vues (`assets/fx/`).

Essai rapide puis rendu final (un ou deux rendus à la fois au plus, sinon la carte graphique manque de mémoire) :

```bash
blender -b -P bannieres.py -- /tmp/essai 480 24 b_lave,b_glace
blender -b -P bannieres.py -- /tmp/final 1200 160 b_lave
blender -b -P cadres.py -- /tmp/final 384 128 f_dragon
blender -b -P ../rangs-3d/webp.py -- 82 /tmp/final/b_lave.png ../../assets/cos/b_lave.webp
```

Version animée : un 5e réglage donne le nombre d'images (`0` : la durée prévue, `6` : essai rapide). Un rendu interrompu reprend où il s'était arrêté. Compter environ 2 à 3 minutes par bannière et 1 minute par cadre.

```bash
blender -b -P bannieres.py -- /tmp/anim 832 24 b_dragon 0
python3 assemble.py bannieres /tmp/anim b_dragon
blender -b -P cadres.py -- /tmp/anim 288 20 f_dragon 0
python3 assemble.py cadres /tmp/anim f_dragon
```

Les versions animées sont dans `assets/cos/a/`. L'image fixe est la première image de la boucle : après un changement de mouvement, refaire aussi l'image fixe.

Chaque objet a deux images fixes : `assets/cos/<id>.webp` et une petite dans `assets/cos/p/` (bannières 300 px, cadres 128 px).

Pour un nouvel objet : la scène ici et son mouvement `m_<id>`, l'identifiant dans `BANNER` ou `FRAME` de `js/cosmetiques3d.js`, son nom et sa rareté dans `ITEMS`, et un objectif qui le donne dans un fichier SQL. Après un changement d'image, augmenter `V` dans `js/cosmetiques3d.js`.
