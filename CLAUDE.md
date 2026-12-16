# Klutchy : règles pour Claude

Klutchy est le réseau social des clips de jeux vidéo (ancien nom : Respawn). C'est une appli web installable (PWA) façon TikTok : fil « Pour toi », likes, commentaires, Hype, messages, QG (serveurs façon Discord avec salons texte et vocaux), Lobbies.

Deux personnes travaillent sur ce projet, chacune avec son propre Claude. Ce fichier est la référence commune : mettez-le à jour quand une règle change.

## Règles à toujours suivre

- **Tout écrire en français** : réponses, messages de suivi, messages de commit, textes de l'appli.
- **Ne jamais supprimer les vidéos, comptes ou contenus des vrais utilisateurs** dans Supabase. En cas de nettoyage, ne toucher qu'à ce qu'on a créé soi-même, et demander avant.
- **Aucun secret dans le code ni dans le chat** : pas de mot de passe, pas de jeton Supabase, pas de clé « service_role ». Chacun se connecte avec ses propres accès (`gh auth login`, `supabase login`). La clé « publishable » de `js/config.js` est faite pour être publique.
- **Pas d'achat, pas de création de compte à la place de quelqu'un.** Le domaine (klutchy.fr semblait libre) sera acheté par le propriétaire lui-même.
- Le dépôt est **public** (c'est lui qui sert le site) : rien de privé dans les fichiers.

## Publier une modification

1. `git pull` avant de commencer (deux personnes poussent sur `main`).
2. Faire la modification.
3. **Augmenter la version du service worker** dans `sw.js` (`const VERSION = "klutchy-vNN"`, +1). Sans ça, les téléphones qui ont installé l'appli gardent l'ancienne version en cache.
4. Si une icône change : garder les mêmes noms de fichiers mais augmenter le `?v=N` dans `index.html`, `manifest.webmanifest`, `sw.js` et `js/app.js`.
5. Commit en français, puis `git push` sur `main` : GitHub Pages met https://val-clg.github.io à jour en une à deux minutes.
6. Pour un gros changement, travailler sur une branche et ouvrir une pull request.

## Structure

- `index.html` : toute l'interface (une seule page), sprite d'icônes SVG (`#i-home`, `#i-bolt`…).
- `css/app.css` : tout le style. Variables dans `:root` (`--bg`, `--accent` blanc, `--accent-ink` pour le texte posé dessus…).
- `js/config.js` : adresse et clé publique Supabase, `demo: false`.
- `js/app.js` : cœur de l'appli (fil, « Pour toi », lecteur, upload, profil, menu manette du bas). Script classique, partage la portée globale avec `social.js`.
- `js/social.js` : messages, groupes, QG, salons, lobbies, invitations.
- `js/cloud.js` (module) : tout l'accès à Supabase (auth, clips, upload avec progression, vues, temps réel).
- `js/compress.js` (module) : compression vidéo sur le téléphone avant l'envoi (WebCodecs via mediabunny).
- `js/fx3d.js` (module) : effets de lumière « Éclipse » en 2D (like, double toucher, Hype, montée de rang). Plus de Three.js dans l'appli.
- `sw.js` : service worker (cache hors ligne).
- `assets/icons/klutchy-*.png` : icônes de l'appli (l'écusson de face). `assets/brand/` : `lockup-blanc.png` (logo complet écusson + LUTCHY blanc, fond transparent) et `k-chrome.png` (l'écusson seul, fond transparent, carré). `assets/intro-logo.mp4` (+ `.jpg`) : intro 3D jouée au lancement, une fois par session. `assets/manette-3d.mp4` : manette 3D de l'écran de connexion et de la page d'installation.
- `assets/i3d/i3d-*.webp` : icônes 3D de la manette (bandes de 20 images : graphite → tour en 3D → chrome). Calculées avec Three.js par `outils/icones-3d/anim3d.html` : lancer `python3 serve.py` dans ce dossier, ouvrir http://127.0.0.1:5188/anim3d.html, les bandes arrivent dans `out/` (à renommer en `.webp`). Si une icône change, augmenter le `?v=N` dans `js/app.js` et `sw.js`.
- `assets/rewards/` : récompenses en 3D. Cadres = bandes WebP de 36 images (`f_*.webp`) posées autour de l'avatar (`.av[class*=" fr-"]::after`, animées seulement si l'avatar fait 40 px ou plus). Bannières = vidéo en boucle (`b_*.mp4`) derrière le profil et image fixe (`b_*.jpg`) ailleurs. Calculées avec Three.js par `outils/recompenses-3d/` (`cadres.html`, `bannieres.html`) : lancer `python3 serve.py` dans ce dossier (port 5189), ouvrir `cadres.html?export=1&size=240&frames=36` ou `bannieres.html?export=1&frames=96&k=1.5&frames_png=1`, les fichiers arrivent dans `out/`. Si une récompense change, augmenter le `?v=N` dans `css/app.css` (et `js/quests.js` pour les vidéos).
- `supabase/*.sql` : schéma de la base (tables, règles RLS, fonctions). Peuvent être relancés sans risque.
- `hf-*/` : projets vidéo HyperFrames (HTML rendu en vidéo). `hf-ecusson` = le logo actuel (icônes, logos détourés et intro au lancement, voir `hf-ecusson/LISEZMOI.md`), `hf-lancement` = l'ancienne intro (K chrome, plus utilisée), `hf-icon` = l'ancien logo en verre (plus utilisé), `hf-pad` = la manette 3D, `hf-promo` = la vidéo promo. Rendu : `npx --yes hyperframes@0.10.23 render` dans le dossier (Node.js requis).
- `MISE-EN-LIGNE.md` : réglages Supabase et limites de l'offre gratuite.

Fichiers longs (`app.js` ~1300 lignes, `app.css` ~660) : lire la partie utile plutôt que tout le fichier, et faire des modifications ciblées.

## Supabase

- Projet : `zlvogqqhmseedrnoemrg` (https://zlvogqqhmseedrnoemrg.supabase.co).
- Lancer du SQL depuis le terminal (après `supabase login`) :
  - lecture : `supabase db query --remote=zlvogqqhmseedrnoemrg --read-only "select …"`
  - écriture : `supabase db query --remote=zlvogqqhmseedrnoemrg --yes "update …"`
  - un fichier : `supabase db query --remote=zlvogqqhmseedrnoemrg --yes -f supabase/xx.sql`
- Sécurité par RLS : chaque table a ses règles. Les nouvelles colonnes sensibles sont protégées par des triggers (ex. `profiles.verified`, `clips.views`).
- **Badge certifié** : ne se donne qu'en SQL (`update profiles set verified = true where handle = '…'`). Personne ne peut se l'attribuer depuis l'appli.
- **Modération** (`supabase/08-moderation.sql`, `js/moderation.js`) : signaler (clip, commentaire, profil, message par appui long), bloquer, masquage automatique après 3 signalements, comptes suspendus (`profiles.banned`), formulaire « Nous contacter » (table `contact_messages`, aussi sans compte via `?web=1&contact=1`). Le rôle de modérateur ne se donne qu'en SQL (`update profiles set is_mod = true where handle = '…'`) ; un modérateur voit « Modération » dans Profil › Paramètres. Les stores exigent de traiter les signalements sous 24 h.
- **Âge et conditions** : 13 ans minimum, accord parental avant 15 ans. Date de naissance demandée à l'inscription, seule l'année est gardée dans `profile_private` (jamais publique). Si les conditions changent, augmenter `TERMS_V` dans `js/moderation.js` : tout le monde devra les accepter à nouveau.
- **Pages légales** : `cgu.html`, `confidentialite.html`, `mentions-legales.html`, `supprimer-compte.html` (style `css/legal.css`). L'éditeur est anonyme pour l'instant : y mettre le nom et le SIRET une fois la micro-entreprise créée.
- **Notifications push** (`supabase/09-notifications-push.sql`, `supabase/functions/push`, `js/permissions.js`) : chaque notification et chaque message privé appelle la fonction `push`, qui prévient les appareils inscrits (table `push_subscriptions`). Les clés VAPID sont rangées dans les secrets Supabase, jamais dans le dépôt. Première mise en service, ou après un changement de la fonction : `outils/notifications/activer.sh`. Sur iPhone, il faut d'abord installer l'appli sur l'écran d'accueil. Les textes d'autorisation pour les applis natives sont dans `natif/autorisations.md`.
- **Cosmétiques uniques** (`supabase/10-cosmetiques-uniques.sql`) : tenue « Officiel » (cadre, titre, bannière, pseudo) pour @klutchy seulement, tenue « CEO » pour @val et @dugg seulement. Rareté `unique` dans `js/quests.js` : ces objets n'apparaissent dans la collection que chez ceux qui les ont, et la base refuse de les ajouter à un autre inventaire. Les trois comptes de l'équipe ont aussi tous les autres objets. Pour un nouvel objet de la boutique, relancer ce fichier pour le leur donner.
- **Vues** : comptées par la fonction `add_view(clip)` (après 2 s de visionnage, une fois par session, pas pour ses propres clips).
- Compte officiel : `@klutchy` (certifié). QG officiel : « Klutchy », code d'invitation `klutchy`. Jeu officiel : `c_klutchy`.
- Stockage : seaux `clips` (vidéos) et `images` (avatars, couvertures). Limite de 50 Mo par fichier (offre gratuite).

## Tester en local

- Lancer un serveur : `python3 -m http.server 5179`, puis ouvrir http://localhost:5179/?web=1 (`?web=1` évite la page « Installe Klutchy » sur ordinateur).
- Vider le cache du service worker si l'appli ne change pas : dans la console, désinscrire le service worker et vider `caches`.
- Tester en taille téléphone (375×812) : le menu manette du bas n'apparaît que sur mobile.
- Vérifier : pas d'erreur dans la console, et les écrans touchés (fil, profil, upload, QG…).

## Choix déjà faits (à respecter)

- Identité : nom **Klutchy**, logo = **écusson 3D** (décembre 2026) : badge penché en chrome violet `#9146ff`, K blanc chromé avec un liseré sombre, trame de billes irisées, toujours vu **de face**. Dans le logo complet, l'écusson remplace la première lettre : écusson + « LUTCHY » en **blanc uni** (Archivo Black penchée). Le violet reste réservé au logo : l'interface ne change pas. Style de l'appli : **Éclipse** = noir profond, minimaliste, sans violet (fond `#0b0b0d`, accent blanc `#f4f4f5`), où la lumière dessine l'interface par petites touches : onglet actif souligné d'une traînée de lumière orange-blanc-bleu (`--trail`), cadre du clip qui brille dans la couleur de son rang, Hype = étincelle à 4 branches qui s'allume, avatar du profil pris dans un anneau d'éclipse, petits libellés en mono capitales. Pas de grands dégradés de fond ni de lueurs ailleurs. Les seules couleurs : rouge des likes, or de la Hype, couleurs des rangs.
- Menu du bas sur mobile = **manette interactive noire mate et discrète** (sans autocollant) : toucher la manette ou la glisser vers le haut la fait remonter, les boutons ressortent et un tiroir de raccourcis (Explorer, Chercher, Messages, Activité) s'ouvre. Elle penche un peu du côté du bouton touché.
- Fil « Pour toi » en **cartes Plein cadre** : la vidéo remplit la carte, le cadre prend la couleur du rang du clip. La Hype fait monter le rang : commun (0), rare (1), épique (5), légendaire (15 Hypes), voir `TIERS` dans `app.js`. Actions dans une pilule en bas à droite (j'aime, bulle avec le nombre de commentaires, Hype, « ⋯ »). Pas de colonne de boutons à droite façon TikTok.
- « Pour toi » : nouveau mélange à chaque lancement et à chaque toucher sur « Pour toi », les vidéos déjà vues passent derrière pendant ~2 jours, et le fil apprend les jeux, catégories et genres aimés.
- Gestes façon TikTok : glisser à gauche ou à droite change d'onglet (Abonnements ⇄ Explorer ⇄ Pour toi, QG ⇄ Messages ⇄ Notifs, onglets du profil et des objectifs). Depuis Pour toi, glisser vers la gauche sur un clip ouvre le profil du créateur, et glisser vers la droite revient en arrière (`swipeTabs` et `swipeBack` dans `app.js`).
- Fil fluide : seuls le clip affiché, les deux suivants (préchargés) et le précédent ont leur vidéo chargée (`warm` dans `app.js`). Les autres libèrent la mémoire.
- Qualité vidéo : la vidéo d'origine part telle quelle si elle est en H.264, 1080p au plus et sous 45 Mo. Sinon `js/compress.js` la recompresse en 1080p jusqu'à 5 Mbit/s (jamais plus de 45 Mo).
- « Pour toi » : tirer vers le bas tout en haut du fil remélange et va chercher les nouveaux clips (`pullRefresh` dans `app.js`).
- **Interface v2** : ce qui distingue Klutchy de TikTok, c'est le jeu (rangs, Hype, niveau, manette).
  - En haut : sélecteur en capsule « Suivis · Explorer · Pour toi » (et non une rangée de mots), et ton niveau dans un anneau d'XP à gauche (`topLevel` dans `js/quests.js`).
  - Sur chaque clip : emblème de rang en 3D qui tourne (`assets/ranks/rk_*.webp`, calculés par `outils/recompenses-3d/rangs.html`) et jauge de Hype vers le rang suivant. Le même emblème surgit à la montée de rang.
  - Manette : libellés toujours visibles, et un trait de lumière glisse sous l'onglet actif (`padSel` dans `app.js`). Le bouton + est en chrome, cerclé de la traînée de lumière.
  - Profil sur téléphone : boutons sur toute la largeur sous l'avatar.
- Plusieurs comptes sur le même téléphone (comme Instagram) : toucher son @ sur son profil, ou appui long sur Profil dans la manette, ouvre la fenêtre « Comptes ». Les sessions Supabase des comptes ajoutés sont gardées sur l'appareil (`rsp.accounts`), comme la session active. La déconnexion ne touche que cet appareil (`scope: "local"`).
- Upload en arrière-plan (pastille de progression en haut), couverture au choix (image de la vidéo ou image importée), barre de progression déplaçable, fenêtres qui se ferment en glissant vers le bas.
- Plus aucun faux contenu de démo : `demo: false`.
- Noms internes hérités de Respawn (`RESPAWN_CONFIG`, clés de stockage `rsp.`, base locale `respawn-v2`) : les laisser tels quels, les changer ferait perdre les données des utilisateurs.
