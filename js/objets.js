/* Klutchy — nouveaux objets (décembre 2026, style Killfeed) et tampons de clip.
   - cadres et bannières en plus de ceux de js/recompenses.js (même format : couches de l'écusson, image de bannière) ;
   - titres en plus, et « Sniper » renommé « Dénicheur » (pas de vocabulaire de tir) ;
   - nouveau cosmétique : le tampon de clip (clé « sign »), posé sur tes clips dans le fil, vu par tout le monde.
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
  sg_oklm: { type: "sign", r: "rare", name: "Oklm" },
  sg_tkt: { type: "sign", r: "rare", name: "Tkt" },
  sg_carre: { type: "sign", r: "epique", name: "C'est carré" },
  sg_zeroping: { type: "sign", r: "epique", name: "Zéro ping" },
  sg_premier: { type: "sign", r: "legendaire", name: "1er essai" },
  sg_impossible: { type: "sign", r: "legendaire", name: "Impossible" },
});
ITEMS.t_sniper && (ITEMS.t_sniper.name = "Dénicheur");
COS_TYPES.splice(COS_TYPES.findIndex(([t]) => t === "color") + 1, 0, ["sign", "Tampons de clip"]);
TYPE_NAME.sign = "Tampon de clip";
if (typeof TYPE_DESC !== "undefined") TYPE_DESC.sign = "Un tampon posé sur chacun de tes clips dans le fil : tout le monde le voit.";

(() => {
  const S_ = k => `calc(var(--s) * ${k})`;
  // couches des cadres, de la plus grande à la plus petite (la photo vient par-dessus)
  const L = {
    f_scotch: [["", `inset:${S_(-.1)};background:#f2efe6`], ["g", `inset:${S_(-.035)}`], ["up tape t1", ""], ["up tape t2", ""]],
    f_cartouche: [["", `inset:${S_(-.13)};background:repeating-linear-gradient(0deg,#4a4d55 0 3px,#30333a 3px 6px)`], ["", `inset:${S_(-.075)};background:#6b6f78`], ["g", `inset:${S_(-.035)}`], ["up cart-pins", ""], ["up cart-lbl", ""]],
    f_pv: [["", `inset:${S_(-.13)};background:repeating-conic-gradient(from var(--a),#4fd18b 0 10deg,#0a0b0d 10deg 13deg);animation:spin 14s linear infinite`],
      ["hp-hit", `inset:${S_(-.13)}`], ["g", `inset:${S_(-.04)}`], ["up hp-plate", ""]],
    f_officiel: [["", `inset:${S_(-.1)};background:#fff`], ["g", `inset:${S_(-.035)}`]],
    // Escouade : bande de chantier jaune et noire qui défile, et 4 places d'escouade allumées en bas
    f_escouade: [["", `inset:${S_(-.12)};background:repeating-linear-gradient(-45deg,#ffd23f 0 6px,#0a0b0d 6px 12px);background-size:17px 17px;animation:escRoll 1.6s linear infinite`], ["g", `inset:${S_(-.035)}`], ["up esc-slots", ""]],
  };
  const A = {
    b_manche: ["b-manche", '<span class="cd n">3</span><span class="cd m">Manche</span>'],
    b_continue: ["b-continue", '<span class="cd w">Continue ?</span><div class="cnt"><div class="strip">' + [9, 8, 7, 6, 5, 4, 3, 2, 1, 0].map(n => `<span class="cd">${n}</span>`).join("") + "</div></div>"],
    b_record: ["b-record", '<span class="cd l1">Nouveau</span><span class="cd l2">Record</span><span class="cd l3">Nouveau record · nouveau record ·</span>'],
    b_officiel: ["b-officiel", '<img class="kbig" src="assets/brand/k-chrome.png?v=3" alt="">'],
  };
  const fl = window.frameLayers, ba = window.bannerArt, hb = window.hasBannerArt;
  window.frameLayers = (id, size) => {
    const l = L[id]; if (!l) return fl ? fl(id, size) : "";
    return l.filter(([c]) => !/hp-plate|cart-lbl|esc-slots/.test(c) || size >= 64).map(([c, s]) => `<i class="fl ${c}"${s ? ` style="${s}"` : ""}>${c.includes("hp-plate") ? "100 PV" : c.includes("cart-lbl") ? "Klutchy" : c.includes("esc-slots") ? "<b></b><b></b><b></b><b></b>" : ""}</i>`).join("") + '<i class="fl face"></i>';
  };
  window.bannerArt = id => { const a = A[id]; return a ? `<i class="bnr ${a[0]}" aria-hidden="true"><span class="in">${a[1]}</span></i>` : ba ? ba(id) : ""; };
  window.hasBannerArt = id => !!A[id] || !!hb?.(id);

  // le tampon d'un joueur, posé sur ses clips
  const stamp = id => ITEMS[id]?.type === "sign" ? `<span class="stamp st-${id}" data-r="${ITEMS[id].r}" style="--rc:${RAR[ITEMS[id].r][1]}">${esc(ITEMS[id].name)}</span>` : "";
  window.clipStamp = u => stamp(u?.cos?.sign);
  const et = window.extraTile, ec = window.extraCos;
  window.extraTile = id => ITEMS[id]?.type === "sign" ? `<span class="rt-stamp">${stamp(id)}</span>` : et ? et(id) : "";
  const ep = window.extraPreview;
  window.extraPreview = id => ITEMS[id]?.type === "sign" ? `<div class="pv-clip"><span class="pv-clip-v">${icon("play")}</span>${stamp(id)}</div>` : ep ? ep(id) : "";
  window.extraCos = (id, u) => ITEMS[id]?.type === "sign" ? `<span class="cos-stamp">${stamp(id)}</span>` : ec ? ec(id, u) : "";
})();

/* ---- boost : l'écran qui suit « Booster ». Les chevrons de l'icône défilent vers le haut comme une voie d'accélération,
   la couverture du clip monte avec eux, et la plaque dit jusqu'à quand il passe en avant. Toucher pour fermer. ---- */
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
