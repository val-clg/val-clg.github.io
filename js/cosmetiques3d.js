/* Klutchy — cadres et bannières en 3D (24 décembre 2026).
   Des images rendues dans Blender (outils/objets-3d) : assets/cos/<id>.webp, et une petite version dans assets/cos/p/ pour les vignettes.
   Le cadre se pose autour de la photo (1,6 fois sa taille, le milieu est vide) ; la bannière remplit l'en-tête.
   Tous sont animés (version 105) : assets/cos/a/<id>.mp4 pour les bannières, assets/cos/a/<id>.webp pour les cadres.
   L'image fixe s'affiche d'abord, le mouvement prend sa place quand il est chargé et visible à l'écran.
   Chargé après objets.js, qui garde les tenues uniques. */
"use strict";
(() => {
  const V = "?v=2", BANNER = "b_arcade b_chambre b_ruelle b_scene b_glace b_lave b_mercure b_orliquide b_foret b_epee b_portail b_dragon b_orbite b_neoville b_trounoir b_grid b_points b_diag b_lignes b_scan b_carbon b_circuit b_damier b_topo b_soleil b_glitch b_etoiles b_manche b_continue b_record".split(" "),
    FRAME = "f_glace f_ronces f_reacteur f_lave f_mercure f_anneau f_orliquide f_portail f_dragon f_neon f_pixel f_point f_givre f_prism f_circuit f_orbit f_onde f_legend f_eclipse f_braise f_couronne f_scotch f_cartouche f_pv f_escouade".split(" ");
  Object.assign(ITEMS.b_damier, { name: "Boutons" }); Object.assign(ITEMS.f_couronne, { name: "Couronne" }); Object.assign(ITEMS.f_legend, { name: "Cristal holo" });
  const f0 = window.frameLayers, b0 = window.bannerArt, h0 = window.hasBannerArt;
  window.frameLayers = (id, size) => {
    if (!FRAME.includes(id)) return f0 ? f0(id, size) : "";
    const u = `url(assets/cos/${size >= 56 ? "" : "p/"}${id}.webp${V})`;
    return `<i class="fl face"></i><i class="fl f3"${size >= 64 ? ` data-vif="${id}"` : ""} style="background-image:${u}"></i>`;
  };
  const FIXES = "b_orliquide b_foret b_epee b_orbite b_neoville b_grid b_points b_diag b_lignes b_scan b_carbon b_circuit b_damier b_topo b_soleil b_glitch b_etoiles b_manche b_continue b_record".split(" "); // pas encore animées : image fixe
  window.bannerArt = (id, petit) => BANNER.includes(id)
    ? `<i class="bnr b3"${FIXES.includes(id) ? "" : ` data-vif="${id}"`} aria-hidden="true"><b style="background-image:url(assets/cos/${petit ? "p/" : ""}${id}.webp${V})"></b></i>`
    : b0 ? b0(id) : "";
  window.hasBannerArt = id => BANNER.includes(id) || !!h0?.(id);

  /* le mouvement : seulement ce qui se voit, au plus 6 bannières à la fois ; rien si l'appareil demande moins d'animations ou d'économiser les données */
  const calme = matchMedia("(prefers-reduced-motion: reduce)"), eco = () => calme.matches || navigator.connection?.saveData, vues = new Set(), MAX = 6;
  const arrete = el => { if (el.dataset.fixe) { el.style.backgroundImage = el.dataset.fixe; delete el.dataset.fixe; } const v = el.querySelector("video"); if (v) { v.pause(); v.removeAttribute("src"); v.load(); v.remove(); } };
  const joue = el => {
    if (!el.isConnected || eco()) return;
    const id = el.dataset.vif;
    if (el.classList.contains("f3")) {                       // cadre : l'image animée remplace l'image fixe une fois chargée
      if (el.dataset.fixe) return; el.dataset.fixe = el.style.backgroundImage;
      const i = new Image(); i.onload = () => { if (el.dataset.fixe) el.style.backgroundImage = `url(${i.src})`; }; i.src = `assets/cos/a/${id}.webp${V}`; return;
    }
    let v = el.querySelector("video");
    if (!v) {
      if (document.querySelectorAll(".b3[data-vif] video").length >= MAX) return;
      v = document.createElement("video"); Object.assign(v, { muted: true, loop: true, playsInline: true, preload: "auto", disablePictureInPicture: true }); v.setAttribute("muted", ""); v.setAttribute("playsinline", "");
      v.addEventListener("playing", () => v.classList.add("on"), { once: true }); v.src = `assets/cos/a/${id}.mp4${V}`; el.appendChild(v);
    }
    v.play().catch(() => {});                                // refusé (économie d'énergie) : l'image fixe reste
  };
  const relance = () => vues.forEach(el => el.isConnected ? joue(el) : vues.delete(el));
  const oeil = new IntersectionObserver(es => {
    es.forEach(({ target: el, isIntersecting: ok }) => { if (ok) vues.add(el); else { vues.delete(el); arrete(el); } }); relance();
  }, { threshold: .15 });
  const branche = n => { if (n.nodeType === 1) { if (n.matches("[data-vif]")) suit(n); n.querySelectorAll("[data-vif]").forEach(suit); } };
  const suit = el => { if (!el.closest(".rt-banner")) oeil.observe(el); };
  new MutationObserver(l => l.forEach(m => { m.addedNodes.forEach(branche); m.removedNodes.forEach(n => { if (n.nodeType === 1 && !n.isConnected) { if (n.matches("[data-vif]")) quitte(n); n.querySelectorAll("[data-vif]").forEach(quitte); } }); })).observe(document.body, { childList: true, subtree: true });
  const quitte = el => { oeil.unobserve(el); vues.delete(el); arrete(el); };
  document.addEventListener("visibilitychange", () => document.hidden || relance());
})();
