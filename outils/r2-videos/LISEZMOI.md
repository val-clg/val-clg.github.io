# Vidéos de Klutchy sur Cloudflare R2

Le 18 décembre 2026, Supabase a coupé tout le projet (connexion comprise) : les visionnages de vidéos avaient dépassé les 5 Go de bande passante par mois de l'offre gratuite. Les vidéos et les couvertures des clips passent donc sur **Cloudflare R2**, où les visionnages sont gratuits et sans limite. Supabase garde tout le reste (comptes, likes, messages, avatars).

- Offre gratuite R2 : 10 Go stockés, puis environ 0,015 $ par Go et par mois. Lecture gratuite.
- Offre gratuite Workers : 100 000 requêtes par jour. Une vue de clip en fait quelques-unes, car la vidéo est lue par morceaux.

## Comment ça marche

- `worker.js` : un petit relais chez Cloudflare. Il reçoit les vidéos envoyées par l'appli, vérifie auprès de Supabase que la personne est bien connectée et qu'elle écrit dans **son** dossier, puis range le fichier dans R2. Il sert ensuite les vidéos à tout le monde, morceau par morceau.
- `wrangler.toml` : ses réglages (nom du seau R2 `klutchy-media`, adresse de Supabase, sites autorisés).
- Dans l'appli, `mediaUrl` dans `js/config.js` : l'adresse du relais. **Vide = les vidéos restent dans Supabase**, comme avant.
- En base, le `video_path` d'un clip sur R2 commence par `r2:`, ce qui permet de savoir où supprimer le fichier.

## Mise en route (une seule fois)

**Ce que le propriétaire fait lui-même** (Claude ne crée pas de compte et n'entre pas de carte) :

1. Créer un compte sur https://dash.cloudflare.com/sign-up.
2. Dans le menu, **R2 Object Storage** : activer R2. Cloudflare demande une carte, même pour l'offre gratuite.

**Puis dans un terminal**, dans ce dossier :

```bash
cd outils/r2-videos
```

```bash
npx --yes wrangler@4 login
```

Le navigateur s'ouvre : accepter l'accès.

```bash
npx --yes wrangler@4 r2 bucket create klutchy-media
```

```bash
npx --yes wrangler@4 deploy
```

La dernière commande affiche l'adresse du relais, du type `https://klutchy-media.<ton-sous-domaine>.workers.dev`. Il reste à la mettre dans `mediaUrl` de `js/config.js`, augmenter la version de `sw.js` et publier.

## Travailler à deux

Le compte Cloudflare appartient au propriétaire. Pour que Tom puisse aussi modifier ou redéployer le relais : le propriétaire l'invite dans **Manage Account › Members › Invite**, avec le rôle **Administrator** (pas « Super Administrator », qui donne aussi la facturation). Tom accepte l'invitation, puis lance `npx --yes wrangler@4 login` sur son ordinateur avec **ses propres** identifiants. `account_id` dans `wrangler.toml` envoie le relais sur le bon compte.

Aucun mot de passe ni jeton dans le dépôt : chacun se connecte avec ses accès, comme pour Supabase et GitHub.

## Alerte de dépense

Dans le tableau de bord Cloudflare : **Billing › Billable Usage › Budget alerts**, créer une alerte à 1 $. C'est un e-mail envoyé quand la dépense du mois (tous produits) dépasse ce montant, le lendemain du dépassement.

## Tester le relais sans compte

`npx --yes wrangler@4 dev --local` lance le relais sur l'ordinateur avec un faux R2. Testé le 18 décembre : refus sans session, refus dans le dossier d'un autre, envoi, lecture entière, lecture par morceaux (réponse 206), suppression.

## Après le déblocage de Supabase

Les anciens clips étaient des tests : le propriétaire a accepté de les supprimer (lignes de la table `clips` et fichiers du seau `clips` de Supabase). Ainsi plus aucune vidéo n'est servie par Supabase.

## Contrôle des envois (23 décembre 2026)

Avant chaque envoi, le relais demande l'accord de la base (`upload_ticket`, dans `supabase/16-protection.sql`) : 80 fichiers et 500 Mo par jour et par joueur, 20 Go par jour pour tout Klutchy, rien pour un compte suspendu. **Appliquer ce fichier SQL avant de déployer le relais**, sinon tous les envois sont refusés.

Formats acceptés : MP4, MOV, WebM et MKV pour les vidéos (60 Mo) ; JPEG, PNG, WebP et GIF pour les images (8 Mo). Les premiers octets du fichier sont relus après l'écriture : un fichier déguisé est effacé. Les fichiers servis portent `nosniff` et une règle qui les empêche de s'exécuter comme une page.
