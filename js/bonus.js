/* Klutchy — Super Hype, outils de montage, et les cosmétiques en 3D (24 décembre 2026).
   Bannières et cadres sont des images rendues dans Blender (outils/objets-3d) : assets/cos/<id>.webp.
   Chaque objet se gagne dans les objectifs (supabase/15-… et 17-cosmetiques-3d-et-fonctions.sql).
   Script classique chargé après rewards.js. */
"use strict";
Object.assign(ITEMS, {
  super_hype: { type: "super", r: "epique", name: "Super Hype", desc: "Une Hype qui compte pour 3. Reste appuyé sur le bouton Hype d'un clip pour la mettre." },
  t_denicheur: { type: "title", r: "epique", name: "Dénicheur" },
  u_texte: { type: "unlock", r: "rare", name: "Texte", ic: "edit", desc: "Écris un texte sur un morceau de ton clip, dans Publier › Montage." },
  u_zoom: { type: "unlock", r: "rare", name: "Zoom", ic: "search", desc: "Zoome sur l'action pendant un morceau, dans Publier › Montage." },
  u_ralenti: { type: "unlock", r: "epique", name: "Ralenti", ic: "slow", desc: "Passe un morceau au ralenti, dans Publier › Montage." },
  // lieux de joueurs
  b_arcade: { type: "banner", r: "rare", name: "Salle d'arcade" },
  b_chambre: { type: "banner", r: "rare", name: "3 h du matin" },
  b_ruelle: { type: "banner", r: "rare", name: "Ruelle" },
  b_scene: { type: "banner", r: "epique", name: "Grande finale" },
  // matières vivantes
  b_glace: { type: "banner", r: "rare", name: "Glace" },
  b_lave: { type: "banner", r: "epique", name: "Lave" },
  b_mercure: { type: "banner", r: "epique", name: "Mercure" },
  b_orliquide: { type: "banner", r: "legendaire", name: "Or liquide" },
  // fantastique
  b_foret: { type: "banner", r: "rare", name: "Sous-bois" },
  b_epee: { type: "banner", r: "epique", name: "L'épée" },
  b_portail: { type: "banner", r: "legendaire", name: "Portail" },
  b_dragon: { type: "banner", r: "legendaire", name: "Œil du dragon" },
  // espace et futur
  b_orbite: { type: "banner", r: "rare", name: "Orbite" },
  b_neoville: { type: "banner", r: "epique", name: "Néoville" },
  b_trounoir: { type: "banner", r: "legendaire", name: "Trou noir" },
  // cadres
  f_glace: { type: "frame", r: "rare", name: "Glaçon" },
  f_ronces: { type: "frame", r: "rare", name: "Ronces" },
  f_reacteur: { type: "frame", r: "rare", name: "Réacteur" },
  f_lave: { type: "frame", r: "epique", name: "Coulée" },
  f_mercure: { type: "frame", r: "epique", name: "Mercure" },
  f_anneau: { type: "frame", r: "epique", name: "Astéroïdes" },
  f_orliquide: { type: "frame", r: "legendaire", name: "Or liquide" },
  f_portail: { type: "frame", r: "legendaire", name: "Portail" },
  f_dragon: { type: "frame", r: "legendaire", name: "Dragon" },
});
TYPE_NAME.super = "Super Hype";
{ const eq = window.canEquip; window.canEquip = t => t !== "super" && eq(t); }
{
  const cos = window.extraCos, tile = window.extraTile, prev = window.extraPreview;
  const neuf = id => { const it = ITEMS[id]; return it.type === "super" ? `<span class="sh-ic">${icon("bolt")}<b>×3</b></span>` : it.type === "unlock" && it.ic ? `<span class="cos-snd">${icon(it.ic)}<small>${it.name}</small></span>` : ""; };
  window.extraCos = (id, u) => neuf(id) || cos(id, u);
  window.extraTile = id => neuf(id) || tile?.(id) || "";
  window.extraPreview = id => { const h = neuf(id); return h ? `<div class="at-big">${h}</div>` : prev?.(id) || ""; };
}
