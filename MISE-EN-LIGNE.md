# Klutchy en ligne

- **Adresse de l'app :** https://val-clg.github.io
- **Code :** https://github.com/val-clg/val-clg.github.io (chaque modification envoyée sur GitHub met le site à jour en une minute environ)
- **Serveur :** Supabase, projet `pyrnslaiyxkdfbpmdefk`

## Base de données (Supabase → SQL Editor → New query → Run)

1. `supabase/schema.sql` : comptes, clips, likes, Hype, notifications, messages. **Déjà fait.**
2. `supabase/02-qg-lobbies.sql` : QG (serveurs, salons texte et vocaux) et Lobbies. **À lancer**, sinon ces onglets affichent « Mise à jour du serveur nécessaire ».

Les deux fichiers peuvent être relancés sans risque.

## Réglages Supabase à vérifier

- **Authentication → URL Configuration** : Site URL = `https://val-clg.github.io`, et la même adresse dans Redirect URLs.
- **Authentication → Sign In / Providers → Email → Confirm email** : désactivé pour tester vite, activé pour un vrai lancement.

## Protection contre les abus (version 103)

- `supabase/16-protection.sql` : limites par minute et par jour, filtre de textes (table `mots_interdits`), limites d'envoi de fichiers. Ajouter un mot : `insert into mots_interdits (mot, motif) values ('mot', motif_de('mot'));` (minuscules, sans accent).
- `supabase/20-chargement-leger.sql` : fonctions de lecture qui évitent de télécharger tous les profils, abonnements et Hypes à chaque ouverture. À lancer avant de publier la version 114.
- **Anti-robot à la connexion (Turnstile, gratuit)**, dans cet ordre : créer un widget dans Cloudflare › Turnstile avec l'adresse du site ; mettre sa clé « site » dans `turnstileKey` (`js/config.js`) et publier ; attendre que tout le monde ait la nouvelle version ; coller la clé « secrète » dans Supabase › Authentication › Attack Protection. Faire l'inverse bloquerait toutes les connexions.
- **Confirmation des e-mails** : à activer quand le domaine et le service d'e-mails seront prêts (l'envoi compris dans l'offre gratuite est limité à quelques e-mails par heure).
- **Double authentification** à activer sur GitHub, Supabase et Cloudflare, pour chaque membre de l'équipe.

## Bon à savoir

- **Vidéos :** envoyées telles quelles si elles sont déjà en H.264, 1080p au plus et sous 45 Mo ; sinon recompressées sur le téléphone en 1080p jusqu'à 5 Mbit/s (7 minutes maximum, limite de 50 Mo par fichier sur l'offre gratuite de Supabase). Plus de qualité = fichiers plus lourds : le stockage et la bande passante gratuits se remplissent plus vite.
- **Vocal :** le son passe directement entre les appareils (WebRTC), 8 personnes maximum par salon vocal. Pour des salons bien plus grands, ou pour les réseaux très fermés (certains réseaux d'entreprise ou d'école), il faudra un service audio dédié comme LiveKit.
- **Démo :** `demo: true` dans `js/config.js` affiche les comptes et clips de démo (extraits de bandes-annonces officielles Steam). Mets `false` pour le vrai lancement.
- **Offre gratuite de Supabase :** 500 Mo de base de données, 1 Go de fichiers, 5 Go de bande passante par mois.
