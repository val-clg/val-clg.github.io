/* Klutchy — ce qui relie un écran au suivant (24 décembre 2026)
   · le trait jaune glisse de l'onglet quitté à l'onglet choisi, même si l'écran est refait entre les deux ;
   · une image qui arrive du réseau apparaît en fondu au lieu de surgir ;
   · les astuces de première visite tiennent en une ligne, au-dessus de la barre, et ne bloquent rien.
   Tout est en transform et opacity. Script classique chargé en dernier. */
"use strict";
(() => {
  const calme = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  const BARRES = [[".topbar>button.on", 0], ["#pad.dock .pb.on", 1], [".inbox>.seg button.on, .seg-lob button.on", 0], ["#profile .ptabs button.on", 0], [".rk-tabs button.on", 0], ["[data-qper].on", 0]];
  const actif = sel => $$(sel).find(b => b.getClientRects().length); // le même trait existe parfois sur deux écrans : on suit celui qu'on voit
  const place = b => { // position au repos : on retire le glissement de l'écran en train d'arriver
    const r = b.getBoundingClientRect(); if (!r.width) return null; let dx = 0, dy = 0;
    for (let e = b; e && e !== document.body; e = e.parentElement) if (e.getAnimations().length) { const m = new DOMMatrixReadOnly(getComputedStyle(e).transform); dx += m.m41; dy += m.m42; }
    return { x: r.left - dx, y: r.top - dy, w: r.width, h: r.height };
  };
  const releve = () => BARRES.map(([sel]) => { const b = actif(sel); return b ? place(b) : null; });
  let prevu = false;
  function glisse() {
    if (prevu || calme()) return; prevu = true; const avant = releve();
    requestAnimationFrame(() => {
      prevu = false;
      BARRES.forEach(([sel, haut], i) => {
        const b = actif(sel), a = avant[i], n = b && a && place(b); if (!n || Math.abs(a.y - n.y) > 6 || Math.abs(a.x - n.x) < 4) return;
        const t = document.createElement("i"); t.className = "trait"; t.style.cssText = `left:${n.x}px;top:${haut ? n.y : n.y + n.h - 3}px;width:${n.w}px`;
        document.body.append(t); b.classList.add("sans-trait");
        t.animate([{ transform: `translateX(${a.x - n.x}px) scaleX(${a.w / n.w})` }, { transform: "none" }], { duration: 300, easing: "cubic-bezier(.22,1,.36,1)" }).finished.catch(() => {}).then(() => { b.classList.remove("sans-trait"); t.remove(); });
      });
    });
  }
  document.addEventListener("click", e => { if (e.target.closest(".topbar>button,#pad .pb,.seg button,.seg-lob button,.ptabs button,.rk-tabs button,[data-qper]")) glisse(); }, true);
  const sv = window.setView; window.setView = function () { glisse(); return sv.apply(this, arguments); };

  // une image déjà en mémoire s'affiche tout de suite ; seule celle qui a fait attendre arrive en fondu
  const vues = new WeakMap();
  new MutationObserver(l => l.forEach(m => m.addedNodes.forEach(n => { if (n.nodeType !== 1) return; (n.tagName === "IMG" ? [n] : n.getElementsByTagName("img")).length && [...(n.tagName === "IMG" ? [n] : n.getElementsByTagName("img"))].forEach(i => { if (!i.complete) vues.set(i, performance.now()); }); }))).observe(document.body, { childList: true, subtree: true });
  document.addEventListener("load", e => { const i = e.target, t = vues.get(i); if (!t) return; vues.delete(i); if (performance.now() - t > 90 && !calme()) i.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 220, easing: "ease-out" }); }, true);

  // astuces de première visite
  const ASTUCES = {
    feed: "Touche deux fois pour aimer. La <b>Hype</b> fait monter un clip en rang : tu en as 3 par jour.",
    explore: "Coche des jeux et des types de clips, puis <b>Voir les clips</b>.",
    lobbies: "Rejoins une partie, ou crée la tienne et attends les autres dans la discussion.",
    hubs: "Un QG, c'est ton serveur : des salons pour écrire, d'autres pour parler.",
    voice: "Tu peux continuer à te balader dans l'appli, l'appel reste ouvert.",
    messages: "Le crayon ouvre une nouvelle conversation ou un groupe.",
    quests: "Un objectif fini attend que tu le récupères. Les objets vont dans ton inventaire.",
  };
  let ast = null, astT = 0;
  const ranger = () => { clearTimeout(astT); if (!ast) return; const a = ast; ast = null; a.classList.remove("la"); setTimeout(() => a.remove(), 260); };
  Intro.maybe = function (k) {
    if (!ASTUCES[k] || !me() || this.seen().includes(k) || $$(".scrim.open").length || !$("#auth").classList.contains("hidden") || !$("#gate").classList.contains("hidden")) return;
    if (k === "feed" && $("#feed .feed-day")) return; // la carte du défi est à l'écran : l'astuce parle des clips, elle attend la prochaine fois
    const all = store.get("intro", {}); all[S.session] = [...this.seen(), k]; store.set("intro", all);
    const v = S.view; ranger(); astT = setTimeout(() => {
      if (S.view !== v) return;
      ast = document.createElement("button"); ast.type = "button"; ast.className = k === "feed" ? "astuce haut" : "astuce"; ast.setAttribute("role", "status"); ast.innerHTML = `<span>${ASTUCES[k]}</span>`; ast.onclick = ranger;
      document.body.append(ast); requestAnimationFrame(() => requestAnimationFrame(() => ast?.classList.add("la"))); astT = setTimeout(ranger, 6500);
    }, 900);
  };
})();
