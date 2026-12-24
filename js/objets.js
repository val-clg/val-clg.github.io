/* Klutchy — nouveaux objets (décembre 2026, style Killfeed).
   - cadres et bannières en plus de ceux de js/recompenses.js (même format : couches de l'écusson, image de bannière) ;
   - titres en plus, et « Sniper » renommé « Dénicheur » (pas de vocabulaire de tir) ;
   Chaque objet se gagne avec un objectif : supabase/13-objets-et-rangs.sql. Le dessin est dans css/objets.css.
   Script classique chargé après rewards.js. */
"use strict";

Object.assign(ITEMS, {
  f_scotch: { type: "frame", r: "rare", name: "Scotch" },
  f_cartouche: { type: "frame", r: "epique", name: "Cartouche" },
  f_pv: { type: "frame", r: "legendaire", name: "Points de vie" },
  b_manche: { type: "banner", r: "rare", name: "Manche 3" },
  b_continue: { type: "banner", r: "epique", name: "Continue ?" },
  b_record: { type: "banner", r: "legendaire", name: "Nouveau record" },
  t_zerolag: { type: "title", r: "rare", name: "Zéro lag" },
  t_remontada: { type: "title", r: "epique", name: "Remontada" },
  t_inarretable: { type: "title", r: "legendaire", name: "Inarrêtable" },
  t_recruteur: { type: "title", r: "rare", name: "Recruteur" },     // parrainage : 1 ami
  f_escouade: { type: "frame", r: "epique", name: "Escouade" },     // parrainage : 3 amis (introuvable autrement)
});
ITEMS.t_sniper && (ITEMS.t_sniper.name = "Dénicheur");

(() => {
  const S_ = k => `calc(var(--s) * ${k})`;
  // couches des cadres, de la plus grande à la plus petite (la photo vient par-dessus)
  const L = {
    f_officiel: [["", `inset:${S_(-.1)};background:#fff`], ["g", `inset:${S_(-.035)}`]],
  };
  const A = {
    b_officiel: ["b-officiel", '<img class="kbig" src="assets/brand/k-chrome.png?v=4" alt="">'],
  };
  const fl = window.frameLayers, ba = window.bannerArt, hb = window.hasBannerArt;
  window.frameLayers = (id, size) => {
    const l = L[id]; if (!l) return fl ? fl(id, size) : "";
    return l.filter(([c]) => !/hp-plate|cart-lbl|esc-slots/.test(c) || size >= 64).map(([c, s]) => `<i class="fl ${c}"${s ? ` style="${s}"` : ""}>${c.includes("hp-plate") ? "100 PV" : c.includes("cart-lbl") ? "Klutchy" : c.includes("esc-slots") ? "<b></b><b></b><b></b><b></b>" : ""}</i>`).join("") + '<i class="fl face"></i>';
  };
  window.bannerArt = id => { const a = A[id]; return a ? `<i class="bnr ${a[0]}" aria-hidden="true"><span class="in">${a[1]}</span></i>` : ba ? ba(id) : ""; };
  window.hasBannerArt = id => !!A[id] || !!hb?.(id);
})();

/* ---- boost : l'écran qui suit « Booster ». Les bouteilles de nitro tremblent puis emportent la couverture du clip,
   et la plaque dit jusqu'à quand il passe en avant. Toucher pour fermer. ---- */
window.boostFX = (tier, c, until) => {
  const rc = RAR[tier]?.[1] || "#ffd23f", name = RAR[tier]?.[0] || "", reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const el = document.createElement("div");
  el.className = `bfx bfx-${tier}`; el.style.setProperty("--rc", rc); el.setAttribute("role", "status");
  el.innerHTML = `<div class="bfx-lane" aria-hidden="true">${Array.from({ length: 10 }, (_, i) => `<i style="--i:${i}"></i>`).join("")}</div>
    <div class="bfx-card">${c?.poster ? `<img src="${esc(c.poster)}" alt="">` : c?.src ? `<video src="${esc(c.src)}#t=0.3" muted autoplay loop playsinline></video>` : `<span class="bfx-ph"></span>`}<span class="bfx-ic">${window.boostIc?.(tier) || ""}</span></div>
    <div class="bfx-txt"><b>Clip boosté</b><span class="bfx-tier">Boost ${esc(name)}</span><small>En avant dans « Pour toi » jusqu'à ${esc(until || "")}</small></div>`;
  document.body.append(el);
  try { navigator.vibrate?.([12, 50, 12, 50, 30]); } catch (e) {}
  const bye = () => { if (el.classList.contains("out")) return; el.classList.add("out"); setTimeout(() => el.remove(), 320); };
  el.addEventListener("click", bye); setTimeout(bye, reduce ? 2200 : 2800);
};
