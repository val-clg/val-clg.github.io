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
- `css/app.css` : le style de base. `css/arene.css` (chargée après) : le style **Arène**, qui remplace les couleurs, polices et composants (variables dans son `:root` : `--bg`, `--accent` violet, `--display` pour les titres…). Modifier le look dans `arene.css` plutôt que dans `app.css`.
- `js/config.js` : adresse et clé publique Supabase, `demo: false`.
- `js/app.js` : cœur de l'appli (fil, « Pour toi », lecteur, upload, profil, Classement, barre d'onglets du bas). Script classique, partage la portée globale avec `social.js`.
- `js/social.js` : messages, groupes, QG, salons, lobbies, invitations.
- `js/cloud.js` (module) : tout l'accès à Supabase (auth, clips, upload avec progression, vues, temps réel).
- `js/compress.js` (module) : compression vidéo sur le téléphone avant l'envoi (WebCodecs via mediabunny).
- `js/fx3d.js` (module) : effets en 2D (like, double toucher, Hype, montée de rang). Plus de Three.js dans l'appli.
- `js/smooth.js` (module) : défilement doux **sur ordinateur seulement** avec Lenis (pages `.page` et `.activity`). Jamais sur le fil « Pour toi » (scroll-snap) ni sur téléphone (défilement natif).
- `css/finitions.css` : chargée après `arene.css` : écusson des objectifs en haut à gauche (contour qui se remplit avec l'XP), couleur de manette de la boutique reprise par les onglets du haut (`applyPad` dans `js/rewards.js` pose `data-pad` sur `<html>`), statistiques du profil, icônes J'aime / Commentaires / Hype (dégradés `#gLike`, `#gHype` du sprite).
- `css/social.css` : chargée après `finitions.css` : style du Social (QG, Messages, Activité, Lobbies). Onglets en capsule comme en haut du fil, icônes de QG en forme d'écusson (parallélogramme penché), titres de section en Archivo avec un petit trait violet penché, places des lobbies en barres penchées. Une seule action violette par écran : « Rejoindre » (lobbies) et « Suivre en retour » (Activité) sont blancs.
- `css/killfeed.css` : chargée en dernier : le style **Killfeed** (branche `da-killfeed`, décembre 2026), qui remplace l'habillage Arène : jaune `#ffd23f` pour l'action, Barlow / Barlow Semi Condensed, bords droits, pas de verre, barre du bas noire en mots, plus de compteur de Hype dans le bouton (retiré le 17 décembre). Maquettes : toile « Klutchy — nouvelles maquettes », pages Killfeed et Bannières et cadres.
- `js/ecran.js` : appli installée sur iPhone, hauteur calée sur l'écran physique (`--app-h`, classe `ios-pwa`) et recalée à chaque retour : iOS se trompe parfois de hauteur au relancement et la barre du bas remontait.
- `sw.js` : service worker (cache hors ligne).
- `assets/icons/klutchy-*.png` : icônes de l'appli (l'écusson de face). `assets/brand/` : `lockup-blanc.png` (logo complet écusson + LUTCHY blanc, fond transparent) et `k-chrome.png` (l'écusson seul, fond transparent, carré). `assets/intro-logo.mp4` (+ `.jpg`) : intro 3D jouée au tout premier lancement sur l'appareil seulement (`rsp.splashSeen`). À chaque ouverture (une fois par session), l'écusson `k-chrome.png` apparaît seul sur fond noir pendant 1,5 s, avec ses ombres et un reflet (`#splashLogo`). `assets/manette-3d.mp4` : manette 3D de l'écran de connexion et de la page d'installation.
- `assets/i3d/i3d-*.webp` : anciennes icônes 3D de la manette (plus utilisées depuis Arène) (bandes de 20 images : graphite → tour en 3D → chrome). Calculées avec Three.js par `outils/icones-3d/anim3d.html` : lancer `python3 serve.py` dans ce dossier, ouvrir http://127.0.0.1:5188/anim3d.html, les bandes arrivent dans `out/` (à renommer en `.webp`). Si une icône change, augmenter le `?v=N` dans `js/app.js` et `sw.js`.
- Cadres d'avatar et bannières de profil (décembre 2026) : dessinés en HTML et CSS, plus de fichiers 3D. `js/recompenses.js` donne les couches de chaque cadre (`frameLayers`, posées par `avatar()` dans `app.js`) et l'image de chaque bannière (`bannerArt`, posée derrière la photo et le pseudo du profil, de la carte et des objectifs) ; le style est dans `css/recompenses.css` (chargée après `killfeed.css`). Les deux fichiers sont fabriqués depuis les maquettes de la toile : les retoucher à la main pour un petit changement. Les identifiants des objets (`f_neon`, `b_grid`…) n'ont pas changé, seuls leurs noms et leur dessin. Seule la tenue Officiel garde ses fichiers 3D (`assets/rewards/*_officiel.*`, faits par `outils/recompenses-3d/`).
- `css/objets.css` et `js/objets.js` (chargés en dernier, 17 décembre 2026) : photo de profil **en écusson partout** (`--ecu`, plus aucun rond : contours, effets d'arrivée en vocal, passage de compte, carte de joueur), icône pause façon écran de pause de jeu, menu « ⋯ » des clips, **icônes de boost** (écusson à la couleur de la rareté avec 1, 2 ou 3 chevrons penchés qui montent, `boostIc` dans `js/quests.js`, symboles `#i-boost1` à `#i-boost3`), **titres en plaques de killfeed** (traits de couleur à gauche : 1 rare, 2 épique, 3 légendaire ; CEO = plaque jaune du logo avec un K noir), nouveaux cadres, bannières, titres et le **tampon de clip** (nouveau cosmétique, clé `sign` : posé sur tes clips dans le fil). Chaque nouvel objet se gagne par un objectif de `supabase/13-objets-et-rangs.sql`.
- `supabase/*.sql` : schéma de la base (tables, règles RLS, fonctions). Peuvent être relancés sans risque.
- `hf-*/` : projets vidéo HyperFrames (HTML rendu en vidéo). `hf-ecusson` = le logo actuel (jaune Killfeed) (icônes, logos détourés et intro au lancement, voir `hf-ecusson/LISEZMOI.md`), `hf-lancement` = l'ancienne intro (K chrome, plus utilisée), `hf-icon` = l'ancien logo en verre (plus utilisé), `hf-pad` = la manette 3D, `hf-promo` = la vidéo promo. Rendu : `npx --yes hyperframes@0.10.23 render` dans le dossier (Node.js requis).
- `MISE-EN-LIGNE.md` : réglages Supabase et limites de l'offre gratuite.

Fichiers longs (`app.js` ~1700 lignes, `app.css` ~1600) : lire la partie utile plutôt que tout le fichier, et faire des modifications ciblées.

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
- **Inventaire** : dans le profil (onglet « Inventaire » de son propre profil, `invHTML` dans `js/quests.js`), rangé par catégories (Boosts, Cadres, Titres, Bannières, Pseudos, Tampons…). La page Objectifs n'a plus que les objectifs et un lien vers l'inventaire.
- **Objectifs** (`js/quests.js`, `supabase/04`, `05`, `06`, `11-objectifs-mensuels.sql`, `13-objets-et-rangs.sql`) : rangés en Quotidien (`day`), Hebdo (`week`), Mensuel (`month`) et Permanents (`once`, avec les paliers de niveau). Périodes à l'heure de Paris (`quest_since`, `quest_key`). Un nouvel objectif s'ajoute en SQL dans la table `quests`.
- **Vues** : comptées par la fonction `add_view(clip)` (après 2 s de visionnage, une fois par session, pas pour ses propres clips).
- Compte officiel : `@klutchy` (certifié). QG officiel : « Klutchy », code d'invitation `klutchy`. Jeu officiel : `c_klutchy`.
- Stockage : seaux `clips` (vidéos) et `images` (avatars, couvertures). Limite de 50 Mo par fichier (offre gratuite).

## Tester en local

- Lancer un serveur : `python3 -m http.server 5179`, puis ouvrir http://localhost:5179/?web=1 (`?web=1` évite la proposition « Installe Klutchy »).
- Vider le cache du service worker si l'appli ne change pas : dans la console, désinscrire le service worker et vider `caches`.
- Tester en taille téléphone (375×812) : la barre d'onglets du bas n'apparaît que sur mobile.
- Vérifier : pas d'erreur dans la console, et les écrans touchés (fil, profil, upload, QG…).

## Choix déjà faits (à respecter)

- Identité : nom **Klutchy**, logo = **écusson 3D** (décembre 2026, couleurs Killfeed depuis le 16 décembre) : badge penché en émail jaune `#ffd23f`, K noir laqué avec un liseré brun, trame de billes noires, toujours vu **de face**. Dans le logo complet, l'écusson remplace la première lettre : écusson + « LUTCHY » en **blanc uni** (Barlow Semi Condensed ExtraBold penchée). Style de l'appli : **Killfeed** (16 décembre 2026, `css/killfeed.css` chargée après `arene.css`), choisi après trois tours de maquettes : l'appli reprend la langue des interfaces de jeu, **pour tous les jeux** (aucun vocabulaire de tir dans les textes). Fond `#0a0b0d`, surfaces `#131417` / `#1b1d21`, titres et chiffres en **Barlow Semi Condensed** penchée en capitales (`--display`), texte en **Barlow**. Le jaune `#ffd23f` est la couleur de l'action : **un seul bouton jaune par écran** (Hype, Publier, Créer…), coupé en biais (`--kf-cut`), texte noir. Les autres boutons sont en contour blanc. **Bords droits** partout, pas de verre, pas d'ombre. Photos de profil **en forme d'écusson**, comme le logo (`css/recompenses.css`). Autres couleurs : rouge des likes `#ff4d6a`, couleurs des rangs (rare `#4da3ff`, épique `#b97bff`, légendaire `#ffc53d`). Onglets actifs : soulignés d'un trait jaune. Le logo, l'intro et l'écusson des objectifs (en haut à gauche) sont aux mêmes couleurs : jaune, noir, blanc. Cadres et bannières : un objet de jeu énorme coupé par les bords, couleurs d'en-cas (ketchup, moutarde, cornichon, café, menthe, fraise), rares en deux encres fixes, épiques animées, légendaires en feuille holographique ; sur une bannière, le pseudo et les boutons gardent un fond noir. Tenue CEO : cadre = l'écusson jaune du logo avec la plaque « Fondateur », bannière = générique de fin.
- Menu du bas sur mobile = **barre noire pleine largeur** (`#pad.dock`) : Accueil, Classement, + (carré à contour blanc, publier), Social, Profil. Icône et libellé toujours visibles ; l'onglet actif est marqué d'un trait jaune en haut. Social regroupe QG, Messages, Activité et Lobbies (onglets en haut de l'écran). Les « couleurs de manette » de la boutique ne teintent plus cette barre (elle reste noire) ; `applyPad` dans `js/rewards.js` pose toujours `data-pad`.
- Fil « Pour toi » en **cartes Plein cadre** : la vidéo remplit la carte, un liseré fin prend la couleur du rang du clip (aucun pour un clip commun). La Hype fait monter le rang : commun (0), rare (3), épique (15), légendaire (50 Hypes : doit rester exceptionnel), voir `TIERS` dans `app.js` et les mêmes seuils en base (`supabase/13-objets-et-rangs.sql`). En bas du clip : le rang (emblème, nom, jauge de Hype et ce qu'il manque pour le rang suivant), le joueur, le jeu, la légende, puis une rangée d'actions comptées (j'aime, commentaires, **Hype = grand bouton jaune coupé en biais**, sans compteur ni message « Hypes restantes » qui gâchait l'animation, puis « ⋯ » qui ouvre un **menu déroulant** : Garder, Partager, Booster, Signaler, Supprimer). Sur grand écran d'ordinateur, ces infos passent à droite de la vidéo. Pas de colonne de boutons à droite façon TikTok.
- « Pour toi » : nouveau mélange à chaque lancement et à chaque toucher sur « Pour toi », les vidéos déjà vues passent derrière pendant ~2 jours, et le fil apprend les jeux, catégories et genres aimés.
- Gestes façon TikTok : glisser à gauche ou à droite change d'onglet (Abonnements ⇄ Explorer ⇄ Pour toi, QG ⇄ Messages ⇄ Activité ⇄ Lobbies, onglets du profil et des objectifs). Depuis Pour toi, glisser vers la gauche sur un clip ouvre le profil du créateur, et glisser vers la droite revient en arrière (`swipeTabs` et `swipeBack` dans `app.js`).
- Fil fluide : seuls le clip affiché, les deux suivants (préchargés) et le précédent ont leur vidéo chargée (`warm` dans `app.js`). Les autres libèrent la mémoire.
- Qualité vidéo : la vidéo d'origine part telle quelle si elle est en H.264, 1080p au plus et sous 45 Mo. Sinon `js/compress.js` la recompresse en 1080p jusqu'à 5 Mbit/s (jamais plus de 45 Mo).
- « Pour toi » : tirer vers le bas tout en haut du fil remélange et va chercher les nouveaux clips (`pullRefresh` dans `app.js`).
- **Interface v2** : ce qui distingue Klutchy de TikTok, c'est le jeu (rangs, Hype, niveau, Classement).
  - En haut : « Suivis · Explorer · Pour toi » en mots capitales, l'actif souligné de jaune, et ton niveau dans un anneau d'XP à gauche (`topLevel` dans `js/quests.js`).
  - Sur chaque clip : emblème de rang en 3D qui tourne (`assets/ranks/rk_*.webp`, calculés par `outils/recompenses-3d/rangs.html`) et jauge de Hype vers le rang suivant. Le même emblème surgit à la montée de rang.
  - **Classement** (`renderRanking` dans `app.js`) : les clips les plus hypés sur la période (Aujourd'hui, Semaine, Saison, Mes jeux), podium pour les trois premiers puis une liste. Il est calculé sur les clips chargés dans l'appli.
  - Profil sur téléphone : boutons sur toute la largeur sous l'avatar.
- Plusieurs comptes sur le même téléphone (comme Instagram) : toucher son @ sur son profil, ou appui long sur Profil dans la barre du bas, ouvre la fenêtre « Comptes ». Les sessions Supabase des comptes ajoutés sont gardées sur l'appareil (`rsp.accounts`), comme la session active. La déconnexion ne touche que cet appareil (`scope: "local"`).
- **Mode invité** (décembre 2026) : sans compte, on regarde Pour toi, Explorer, le Classement, les profils et les commentaires (`enterGuest` dans `app.js`, `cloud.loadPublic`, règles `supabase/11-visiteurs.sql` : lecture seule, profils limités aux colonnes publiques). Le compte n'est demandé qu'au moment d'agir (aimer, hyper, commenter, suivre, publier, Social, Profil, Objectifs), avec la raison, et l'action est faite juste après la connexion. Si la lecture publique n'est pas ouverte côté base, l'appli retombe sur l'écran de connexion.
- **Installation proposée, jamais imposée** : sur téléphone, Klutchy marche dans le navigateur. Après 3 clips regardés, une carte « Installe Klutchy » apparaît (au plus tous les 3 jours) et ouvre le guide `#gate`, qu'on peut fermer.
- Liens de clip partagés (`#clip-…`) : ouvrent directement le clip, avec ou sans compte. « Partager dans une autre appli » utilise le partage du téléphone (`navigator.share`) ; un invité partage sans compte.
- **Inscription** : email et mot de passe, puis profil (nom, @, âge), puis 3 jeux à choisir (facultatif) qui donnent le goût de départ du fil (`seedTaste`). Les pseudos de jeu se règlent plus tard dans le profil. Boutons « Continuer avec Apple / Google » prêts : ils n'apparaissent que si le fournisseur est activé dans Supabase (Authentication › Providers, avec l'adresse du site dans les Redirect URLs).
- Notifications proposées une fois, juste après la première publication (`Perm.afterPublish`, fenêtre `#pushask`).
- Publier : fermer la fenêtre en cours de route garde le brouillon (vidéo, couverture, légende, jeu, type) jusqu'à la publication ou « Recommencer ».
- Fin du fil (Pour toi, Suivis) : carte « Tu as tout vu » avec Publier, Inviter un ami (partage du lien du site) et Revoir depuis le début (`endHTML` dans `app.js`).
- Aperçu des liens partagés : balises Open Graph dans `index.html` et image `assets/brand/apercu.jpg` (1200×630). Un aperçu propre à chaque clip demanderait un serveur sur le domaine du site (les fonctions Supabase ne servent pas de pages HTML).
- **Hors connexion** : après chaque chargement réussi, les 40 derniers clips et leurs auteurs sont gardés sur l'appareil (`rsp.snap`). Sans réseau au démarrage, l'appli s'ouvre avec eux et un bandeau le dit (`#offBar`) ; elle se recharge seule au retour du réseau. Le service worker garde les couvertures et avatars (cache `klutchy-images`, 150 au plus, conservé d'une version à l'autre).
- **Classement** calculé par la base (`supabase/12-classement.sql`, fonction `classement`, appelée par `cloud.ranking`) ; sans réponse, il est calculé sur les clips chargés.
- Accessibilité : petits textes gris (`--dim`) à 4,5:1 de contraste au moins, contour visible au clavier (`:focus-visible`), lignes de joueurs ouvrables au clavier, réglage « Augmenter le contraste » du téléphone pris en compte.
- Chargement : une carte de clip en squelette (`#boot`) au lieu d'une roue. Petites vibrations sur le j'aime et la Hype (Android seulement).
- Toucher l'emblème de rang d'un clip ouvre sa fiche (Hypes, jauge, échelle des rangs) : `rankPop` dans `app.js`.
- Upload en arrière-plan (pastille de progression en haut), couverture au choix (image de la vidéo ou image importée), barre de progression déplaçable, fenêtres qui se ferment en glissant vers le bas.
- Plus aucun faux contenu de démo : `demo: false`.
- Noms internes hérités de Respawn (`RESPAWN_CONFIG`, clés de stockage `rsp.`, base locale `respawn-v2`) : les laisser tels quels, les changer ferait perdre les données des utilisateurs.
