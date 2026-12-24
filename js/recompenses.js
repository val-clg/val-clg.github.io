/* Cadre et bannière de la tenue CEO, dessinés en HTML et CSS (css/recompenses.css).
   Tous les autres cadres et bannières sont des images 3D : js/cosmetiques3d.js. */
(() => {
  const L = {"f_ceo": [["ceo-y", "inset:calc(var(--s) * -.09) calc(var(--s) * -.11)"], ["ceo-k", "inset:calc(var(--s) * -.04) calc(var(--s) * -.06)"], ["up ceo-dots", ""], ["up ceo-shine", "inset:calc(var(--s) * -.09) calc(var(--s) * -.11)"], ["up ceo-plate", ""]]};
  const A = {"b_ceo": ["b-ceo", "<img class=\"lg\" src=\"assets/brand/k-chrome.png?v=4\" alt=\"\"><div class=\"win\"><div class=\"roll\"><div><small>UNE IDÉE DE</small><b>@val et @dugg</b></div><div><small>DIRECTION</small><b>@val · @dugg</b></div><div><small>CODE ET DESIGN</small><b>@dugg · @val</b></div><div><small>PREMIER CLIP</small><b>16 décembre 2026</b></div><div><small>LE QG OFFICIEL</small><b>Klutchy</b></div><div><b>Merci d'avoir joué</b></div></div></div>"]};
  // les couches du cadre, posées sous la photo (et le reflet par-dessus)
  window.frameLayers = (id, size) => {
    const l = L[id]; if (!l) return "";
    return l.filter(([c]) => c !== "up ceo-plate" || size >= 64).map(([c, s]) => `<i class="fl ${c}"${s ? ` style="${s}"` : ""}>${c === "up ceo-plate" ? "Fondateur" : ""}</i>`).join("") + (id in L ? '<i class="fl face"></i>' : "");
  };
  // l'image de la bannière, derrière la photo et le pseudo
  window.bannerArt = id => { const a = A[id]; return a ? `<i class="bnr ${a[0]}" aria-hidden="true"><span class="in">${a[1]}</span></i>` : ""; };
  window.hasBannerArt = id => !!A[id];
})();
