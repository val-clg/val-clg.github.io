# Logo Klutchy : l'écusson 3D

Couleurs Killfeed (16 décembre 2026) : écusson en émail jaune `#ffd23f`, K et billes en noir laqué, « LUTCHY » blanc en Barlow Semi Condensed ExtraBold penchée, fond `#0a0b0d`, plus de violet ni de lueur.

Sources HyperFrames du logo (décembre 2026). L'écusson est commun à tous les dossiers : `assets/ecusson3d.js` (forme, K, billes, matières chrome). Si tu le modifies, recopie-le dans chaque dossier.

| Dossier | Ce qu'il produit | Fichier de l'appli |
| --- | --- | --- |
| `icone/` | icône 1024 px, écusson de face sur fond `#0a0b0d` | `assets/icons/klutchy-{32,180,192,512,1024}.png` (plus utilisé : rendu dans Blender depuis le 20 décembre 2026, voir `outils/ecusson-blender/`) |
| `icone-maskable/` | même icône avec plus de marge (Android découpe en cercle) | `assets/icons/klutchy-maskable-512.png` (plus utilisé : rendu dans Blender depuis le 20 décembre 2026, voir `outils/ecusson-blender/`) |
| `ecusson-detoure/` | écusson seul sur fond transparent | plus utilisé : depuis le 20 décembre 2026, `assets/brand/k-chrome.png` est rendu dans Blender (`outils/ecusson-blender/`) |
| `logo/` | logo complet écusson + LUTCHY blanc, sur fond sombre | présentations |
| `logo-detoure/` | logo complet sur fond transparent | `assets/brand/lockup-blanc.png` (1210 px de large) : seul le mot LUTCHY en vient encore, l'écusson y est remplacé par celui de Blender (`outils/ecusson-blender/`) |
| `apercu/` | aperçu des liens partagés, 1200×630 (logo complet, phrase, traits jaunes) | `assets/brand/apercu.jpg` (augmenter le `?v=N` dans les balises `og:image` et `twitter:image` de `index.html`) (son `assets/lockup.png` est le logo complet avec l'écusson Blender ; l'image a été refaite en collant ce logo sur l'ancienne, voir `outils/ecusson-blender/`) |
| `lancement/` | ancienne intro 3D, 1080×1920, 4,4 s (remplacée le 20 décembre 2026 par celle de `outils/ecusson-blender/`) | plus utilisée |

## Refaire les images

Dans un dossier, `npx --yes hyperframes@0.10.23 snapshot --at 0.5` donne l'image (dans `.hyperframes/artifacts/snapshots/`), puis :

```bash
# aperçu de partage (image de apercu/, 1200×630)
ffmpeg -y -i apercu.png -q:v 2 assets/brand/apercu.jpg
# icônes (depuis l'image de icone/)
for s in 32 180 192 512 1024; do ffmpeg -y -i icone.png -vf "scale=${s}:${s}:flags=lanczos" assets/icons/klutchy-${s}.png; done
# logo détouré (image de logo-detoure/, 3000×1000)
ffmpeg -y -i logo.png -vf "crop=2276:496:168:252,scale=1210:-1:flags=lanczos" assets/brand/lockup-blanc.png
# écusson détouré (image de ecusson-detoure/, 1024×1024)
ffmpeg -y -i ecusson.png -vf "crop=694:694:164:158,scale=400:400:flags=lanczos" assets/brand/k-chrome.png
```

## Refaire l'intro

`npx --yes hyperframes@0.10.23 render -o lancement.mp4` dans `lancement/`, puis la recadrer en carré (l'appli l'affiche dans un carré sur fond noir) avec les bords fondus au noir :

```bash
M="clip(min(min(X,W-X),min(Y,H-Y))/(0.12*W),0,1)*clip((1-hypot((X-W/2)/(W*0.62),(Y-H/2)/(H*0.40)))/0.3,0,1)"
ffmpeg -y -i lancement.mp4 -vf "crop=1080:1080:0:420,scale=720:720:flags=lanczos,format=rgb24,geq=r='r(X,Y)*$M':g='g(X,Y)*$M':b='b(X,Y)*$M',format=yuv420p" -c:v libx264 -crf 22 -preset slow -an -movflags +faststart assets/intro-logo.mp4
ffmpeg -y -sseof -0.1 -i assets/intro-logo.mp4 -frames:v 1 -q:v 3 assets/intro-logo.jpg
```

Après un changement : augmenter le `?v=N` du fichier touché partout où il est cité, et la `VERSION` de `sw.js`.
