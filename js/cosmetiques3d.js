/* Klutchy — cadres et bannières en 3D (24 décembre 2026).
   Des images rendues dans Blender (outils/objets-3d) : assets/cos/<id>.webp, et une petite version dans assets/cos/p/ pour les vignettes.
   Le cadre se pose autour de la photo (1,6 fois sa taille, le milieu est vide) ; la bannière remplit l'en-tête.
   Les épiques et légendaires vivent un peu : dérive lente de la bannière, reflet qui passe sur le cadre.
   Chargé après objets.js, qui garde les tenues uniques. */
"use strict";
(() => {
  const V = "?v=1", BANNER = "b_arcade b_chambre b_ruelle b_scene b_glace b_lave b_mercure b_orliquide b_foret b_epee b_portail b_dragon b_orbite b_neoville b_trounoir b_grid b_points b_diag b_lignes b_scan b_carbon b_circuit b_damier b_topo b_soleil b_glitch b_etoiles b_manche b_continue b_record".split(" "),
    FRAME = "f_glace f_ronces f_reacteur f_lave f_mercure f_anneau f_orliquide f_portail f_dragon f_neon f_pixel f_point f_givre f_prism f_circuit f_orbit f_onde f_legend f_eclipse f_braise f_couronne f_scotch f_cartouche f_pv f_escouade".split(" ");
  Object.assign(ITEMS.b_damier, { name: "Boutons" }); Object.assign(ITEMS.f_couronne, { name: "Couronne" }); Object.assign(ITEMS.f_legend, { name: "Cristal holo" });
  const f0 = window.frameLayers, b0 = window.bannerArt, h0 = window.hasBannerArt;
  window.frameLayers = (id, size) => {
    if (!FRAME.includes(id)) return f0 ? f0(id, size) : "";
    const u = `url(assets/cos/${size >= 56 ? "" : "p/"}${id}.webp${V})`, vif = size >= 64 && ITEMS[id].r === "legendaire";
    return `<i class="fl face"></i><i class="fl f3" style="background-image:${u}"></i>${vif ? `<i class="fl f3 f3-r" style="-webkit-mask-image:${u};mask-image:${u}"><b></b></i>` : ""}`;
  };
  window.bannerArt = (id, petit) => BANNER.includes(id)
    ? `<i class="bnr b3" data-r="${ITEMS[id].r}" aria-hidden="true"><b style="background-image:url(assets/cos/${petit ? "p/" : ""}${id}.webp${V})"></b></i>`
    : b0 ? b0(id) : "";
  window.hasBannerArt = id => BANNER.includes(id) || !!h0?.(id);
})();
