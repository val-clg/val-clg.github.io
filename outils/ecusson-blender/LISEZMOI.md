# Écusson Klutchy dans Blender

L'écusson du logo fabriqué comme un vrai pin's émaillé : socle et bord en métal doré, émail jaune `#ffd23f` coulé dans la cuvette (vernis épais, légère peau d'orange), K en laque noire sur son liseré brun, billes noires serties. Le dessin (forme, K, liseré, place et taille des billes) est lu dans `hf-ecusson/ecusson-detoure/assets/ecusson3d.js` : c'est le même que celui du logo, il n'y a rien à recopier.

Blender 5.3 (gratuit, sans compte) est installé dans `~/Applications/Blender.app`. Tout se fait en ligne de commande, sans ouvrir Blender :

```bash
B=~/Applications/Blender.app/Contents/MacOS/Blender
```

## Image fixe (fond transparent)

```bash
$B -b -P ecusson.py -- --still ecusson.png --size 1024
```

Options : `--samples 160` (qualité), `--lum .22` (force de la lumière), `--cam 4.6` (distance de la caméra), `--vue Standard` (rendu des couleurs).

## Intro (4,4 s, carré)

1. Le pin's nu, en métal doré, tombe et se pose de face.
2. L'émail jaune est coulé : il monte en biais dans la cuvette, dans le sens de la coupe du bouton Hype.
3. Le K tombe dedans et s'enfonce (petite secousse).
4. Les billes sont serties une à une, du K vers le bord.
5. Le poli : une bande de lumière passe une fois sur le vernis.

```bash
$B -b -P ecusson.py -- --intro images/ --size 720 --samples 96
ffmpeg -y -framerate 30 -i images/f_%04d.png -f lavfi -i color=c=0x0a0b0d:s=720x720:r=30 \
  -filter_complex "[1][0]overlay=shortest=1,format=yuv420p" -c:v libx264 -crf 20 -preset slow -an -movflags +faststart intro.mp4
```

Pour l'appli : le fond de l'écran de lancement est noir pur, remplacer `0x0a0b0d` par `black` et écrire dans `assets/intro-logo.mp4`, puis `ffmpeg -y -sseof -0.1 -i assets/intro-logo.mp4 -frames:v 1 -q:v 3 assets/intro-logo.jpg`, et augmenter le `?v=N` (`index.html`, `sw.js`) et la `VERSION` de `sw.js`.

Compter environ 15 s par image sur un Mac M1 en 720 px (132 images). `--frames 1-30` ne rend qu'une partie : rendre par morceaux de 33 images, un rendu d'un seul tenant s'est déjà arrêté en route sans erreur.

`--blend fichier.blend` enregistre la scène pour l'ouvrir dans Blender et la retoucher à la main.

## Ouverture de l'appli : les trois pièces (`assets/ouverture-*.webp`)

À chaque lancement, le K tombe dans l'écusson et s'encastre, puis l'écusson s'ouvre sur l'appli. Blender ne fait que trois images transparentes au même cadrage ; le mouvement est dans `js/ouverture.js` (style en fin de `css/recadrage.css`).

- `creux` : le pin's sans son K, on voit l'empreinte brune ;
- `k` : le K seul ;
- `complet` : le pin's fini, avec les vraies ombres du K posé.

```bash
$B -b -P ecusson.py -- --pieces pieces/ --size 720 --samples 48
```

Environ 1 min 30 pour les trois. La ligne `CONTOUR` affichée à la fin donne la forme de l'écusson dans l'image : c'est elle qui sert au trou du voile (`.sp-voile`) et aux tracés SVG de `index.html`. Convertir les PNG en WebP (qualité 86 environ, 15 à 35 Ko chacun), puis augmenter le `?v=N` (`index.html`, `sw.js`) et la `VERSION` de `sw.js`.

L'ancienne ouverture (`--court`, `assets/ecusson-ouverture.mp4` et `.jpg`) n'est plus utilisée.

## Écusson seul et logo complet (`assets/brand/`)

Même cadrage que les anciennes images du logo (champ vertical de 30°), pour garder la même taille et la même place.

```bash
# écusson seul : k-chrome.png, carré 400 px
$B -b -P ecusson.py -- --still k1024.png --size 1024 --cam 6.17 --samples 192
ffmpeg -y -i k1024.png -vf "crop=694:694:164:158,scale=400:400:flags=lanczos" assets/brand/k-chrome.png
# logo complet : l'écusson rendu à gauche, puis posé sur le mot LUTCHY du logo (tout ce qui est à gauche de x = 305 est effacé)
$B -b -P ecusson.py -- --still lock3000.png --w 3000 --h 1000 --cam 7.48 --shiftx 1.05 --samples 160
ffmpeg -y -i lock3000.png -vf "crop=2276:496:168:252,scale=1210:-1:flags=lanczos" badge.png
ffmpeg -y -i lockup-blanc.png -i badge.png -filter_complex "[0]format=rgba,geq=r='r(X,Y)':g='g(X,Y)':b='b(X,Y)':a='if(lt(X,305),0,alpha(X,Y))'[t];[t][1]overlay=format=auto,format=rgba" assets/brand/lockup-blanc.png
```

Puis augmenter le `?v=N` de `k-chrome.png` et `lockup-blanc.png` partout où ils sont cités (`index.html`, pages légales, `sw.js`, `css/arene.css`, `js/export.js`, `js/objets.js`) et la `VERSION` de `sw.js`.

## Icônes de l'appli (`assets/icons/`) et aperçu des liens (`assets/brand/apercu.jpg`)

Les icônes : l'écusson de face sur le noir de l'appli avec un halo jaune très léger (le même que l'ancien `fondHalo`).

```bash
$B -b -P ecusson.py -- --still ic1024.png --size 1024 --cam 6.17 --samples 192    # icônes
$B -b -P ecusson.py -- --still icm1024.png --size 1024 --cam 7.78 --samples 192   # maskable (plus de marge)
A="if(lt(hypot(X-512,Y-500)/600,0.45),0.15-0.108*hypot(X-512,Y-500)/600/0.45,if(lt(hypot(X-512,Y-500)/600,1),0.042*(1-(hypot(X-512,Y-500)/600-0.45)/0.55),0))"
ffmpeg -y -f lavfi -i color=c=black:s=1024x1024 -vf "format=rgb24,geq=r='10+245*($A)':g='11+199*($A)':b='13+50*($A)'" -frames:v 1 halo.png
ffmpeg -y -i halo.png -i ic1024.png -filter_complex "[0]format=gbrp[a];[1]format=gbrap[b];[a][b]overlay=format=gbrp,format=rgb24" ic.png
for s in 32 180 192 512 1024; do ffmpeg -y -i ic.png -vf "scale=${s}:${s}:flags=lanczos,format=rgb24" assets/icons/klutchy-${s}.png; done
# même chose avec icm1024.png pour assets/icons/klutchy-maskable-512.png (scale=512:512)
```

L'aperçu : le nouveau logo complet collé à la place de l'ancien (le reste de l'image ne change pas). Toujours passer par `gbrp` : sinon ffmpeg passe en YUV et le blanc devient gris.

```bash
ffmpeg -y -i apercu-ancien.jpg -i assets/brand/lockup-blanc.png -filter_complex "[0]format=gbrp,drawbox=x=170:y=140:w=860:h=210:color=0x0a0b0d:t=fill[f];[1]scale=840:-1:flags=lanczos,format=gbrap[l];[f][l]overlay=180:150:format=gbrp" -q:v 2 assets/brand/apercu.jpg
```

Puis augmenter le `?v=N` des icônes (`index.html`, `manifest.webmanifest`, `sw.js`, `js/app.js`, pages légales) et de `apercu.jpg` (balises `og:image` et `twitter:image` de `index.html`), et la `VERSION` de `sw.js`.

## Boucle de l'écran de connexion (`assets/ecusson-connexion.mp4`)

5 s en 800 × 600, aussi utilisée sur la page « Installe Klutchy ». L'appli la recadre en « cover » : garder l'écusson centré.

```bash
$B -b -P ecusson.py -- --connexion connexion/ --frames 1-50 --samples 96     # puis 51-100 et 101-150
ffmpeg -y -framerate 30 -i connexion/f_%04d.png -f lavfi -i color=c=0x0b0b0c:s=800x600:r=30 \
  -filter_complex "[1]format=gbrp[b];[0]format=gbrap[a];[b][a]overlay=shortest=1:format=gbrp,format=yuv420p" \
  -c:v libx264 -preset slow -crf 22 -movflags +faststart -an assets/ecusson-connexion.mp4
ffmpeg -y -i assets/ecusson-connexion.mp4 -frames:v 1 -q:v 3 assets/ecusson-connexion.jpg
```

Puis augmenter le `?v=N` des deux balises `<video>` de `index.html` et la `VERSION` de `sw.js`.

## Écusson interactif de l'écran de connexion (`assets/brand/ecusson-tour.webp`)

Un tour complet sur l'axe vertical en 72 vues carrées de 400 px, rangées en planche de 12 × 6 (fond transparent). `js/ecusson-tour.js` affiche la vue qui suit le doigt.

```bash
$B -b -P ecusson.py -- --tour tour/ --size 400 --cam 5.6 --samples 96
ffmpeg -y -framerate 1 -i tour/v_%04d.png -vf "tile=12x6" -frames:v 1 -c:v libwebp -pix_fmt yuva420p -quality 82 assets/brand/ecusson-tour.webp
ffmpeg -y -i tour/v_0001.png -c:v libwebp -pix_fmt yuva420p -quality 85 -frames:v 1 assets/brand/ecusson-tour-0.webp   # image d'attente
```

Puis augmenter le `?v=N` dans `index.html` (`data-planche`), `css/recadrage.css` et `sw.js`, et la `VERSION` de `sw.js`.
