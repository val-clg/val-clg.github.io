// Les deux valeurs de ton projet Supabase (Project Settings > API).
// Si elles sont vides, Klutchy tourne en mode local : tout reste sur l'appareil.
// La clé "publishable" est faite pour être publique : la sécurité vient des règles écrites dans supabase/schema.sql.
window.RESPAWN_CONFIG = {
  supabaseUrl: "https://pyrnslaiyxkdfbpmdefk.supabase.co",
  supabaseAnonKey: "sb_publishable_xPolTtFVXAzA-tiHJMw2iA_FT63aWnH",
  // Comptes et clips de démo (extraits de bandes-annonces officielles Steam). Mets false pour le vrai lancement.
  demo: false,
  // adresse du relais Cloudflare R2 des vidéos (outils/r2-videos/LISEZMOI.md). Vide : les vidéos restent dans Supabase.
  mediaUrl: "https://klutchy-media.r2-videos.workers.dev",
  // anti-robot de la connexion (clé « site » de Cloudflare Turnstile, publique). Vide : pas d'anti-robot. Voir MISE-EN-LIGNE.md.
  turnstileKey: "",
  // achats (pass de saison, packs de boosts). Reste à false tant que le paiement n'est pas branché : l'appli montre les prix avec « Bientôt ».
  vente: false,
};
