/* Klutchy — objets de la version 102 et Atelier d'écusson.
   L'Atelier fabrique sa photo de profil : fond, motif, symbole et bord. Le résultat est une image ordinaire, envoyée comme
   n'importe quelle photo de profil : elle s'affiche donc partout. Les réglages restent sur l'appareil (rsp.ecusson) pour la retoucher.
   Les pièces verrouillées (x_…) se gagnent dans les objectifs (supabase/15-rangs-super-hype-atelier.sql).
   Script classique chargé après rewards.js. */
"use strict";
Object.assign(ITEMS, {
  super_hype: { type: "super", r: "epique", name: "Super Hype", desc: "Une Hype qui compte pour 3. Sur un clip : « ⋯ », puis Super Hype." },
  t_denicheur: { type: "title", r: "epique", name: "Dénicheur" },
  u_texte: { type: "unlock", r: "rare", name: "Texte", ic: "edit", desc: "Écris un texte sur un morceau de ton clip, dans Publier › Montage." },
  u_zoom: { type: "unlock", r: "rare", name: "Zoom", ic: "search", desc: "Zoome sur l'action pendant un morceau, dans Publier › Montage." },
  u_ralenti: { type: "unlock", r: "epique", name: "Ralenti", ic: "slow", desc: "Passe un morceau au ralenti, dans Publier › Montage." },
  x_eclair: { type: "piece", r: "rare", name: "Éclair" }, x_fantome: { type: "piece", r: "rare", name: "Fantôme" }, x_flamme: { type: "piece", r: "rare", name: "Flamme" },
  x_crane: { type: "piece", r: "epique", name: "Crâne" }, x_cible: { type: "piece", r: "epique", name: "Cible" }, x_couronne: { type: "piece", r: "legendaire", name: "Couronne" },
  x_chevrons: { type: "piece", r: "rare", name: "Chevrons" }, x_damier: { type: "piece", r: "rare", name: "Damier" }, x_rayons: { type: "piece", r: "epique", name: "Rayons" },
  x_double: { type: "piece", r: "rare", name: "Double bord" }, x_or: { type: "piece", r: "epique", name: "Fond or" }, x_holo: { type: "piece", r: "legendaire", name: "Fond holo" },
});
COS_TYPES.push(["piece", "Pièces de l'Atelier"]);
Object.assign(TYPE_NAME, { piece: "Pièce d'écusson", super: "Super Hype" });
TYPE_DESC.piece = "Une pièce pour fabriquer ton écusson de profil dans l'Atelier.";
INV_SHORT.piece = "Écusson";
{ const eq = window.canEquip; window.canEquip = t => t !== "piece" && t !== "super" && eq(t); }

const Atelier = (() => {
  const COUL = { noir: "#131417", blanc: "#f4f4f5", jaune: "#ffd23f", orange: "#ff8a3d", rouge: "#ff4d6a", violet: "#b97bff", bleu: "#4da3ff", vert: "#3ddc84" };
  const NOMC = { noir: "Noir", blanc: "Blanc", jaune: "Jaune", orange: "Orange", rouge: "Rouge", violet: "Violet", bleu: "Bleu", vert: "Vert", x_or: "Or", x_holo: "Holo" };
  const MOTIF = [["uni", "Uni"], ["moitie", "Moitié"], ["bandes", "Bandes"], ["x_chevrons", "Chevrons"], ["x_damier", "Damier"], ["x_rayons", "Rayons"]];
  const SYMB = [["lettre", "Ta lettre"], ["manette", "Manette"], ["etoile", "Étoile"], ["x_eclair", "Éclair"], ["x_fantome", "Fantôme"], ["x_flamme", "Flamme"], ["x_crane", "Crâne"], ["x_cible", "Cible"], ["x_couronne", "Couronne"]];
  const BORD = [["aucun", "Sans bord"], ["fin", "Bord"], ["x_double", "Double bord"]];
  // symboles dans un carré de 100 (remplis en règle paire-impaire : les trous restent des trous)
  const TRACE = {
    manette: "M28 28H72C86 28 92 42 95 62C97 76 92 82 85 82C76 82 72 68 64 68H36C28 68 24 82 15 82C8 82 3 76 5 62C8 42 14 28 28 28ZM27 39V45H21V52H27V58H34V52H40V45H34V39ZM68 40A5 5 0 1 0 68 50A5 5 0 1 0 68 40ZM78 49A5 5 0 1 0 78 59A5 5 0 1 0 78 49Z",
    etoile: "M50 6L63 37L96 40L71 62L79 95L50 77L21 95L29 62L4 40L37 37Z",
    x_eclair: "M60 3L16 57H44L36 97L84 40H55Z",
    x_fantome: "M50 6C27 6 15 23 15 46V94L27 84L38 94L50 84L62 94L73 84L85 94V46C85 23 73 6 50 6ZM37 36A8 9 0 1 0 37 54A8 9 0 1 0 37 36ZM63 36A8 9 0 1 0 63 54A8 9 0 1 0 63 36Z",
    x_flamme: "M54 3C58 24 84 36 84 64C84 84 69 97 50 97C31 97 16 84 16 64C16 49 25 40 30 29C35 35 37 40 38 46C48 37 54 22 54 3ZM51 56C44 66 38 70 38 78C38 85 43 90 50 90C57 90 62 85 62 78C62 70 55 66 51 56Z",
    x_crane: "M50 6C24 6 10 23 10 45C10 58 16 66 25 71V92H38V82H44V92H56V82H62V92H75V71C84 66 90 58 90 45C90 23 76 6 50 6ZM33 38A10 11 0 1 0 33 60A10 11 0 1 0 33 38ZM67 38A10 11 0 1 0 67 60A10 11 0 1 0 67 38ZM50 60L44 72H56Z",
    x_cible: "M50 6A44 44 0 1 0 50 94A44 44 0 1 0 50 6ZM50 20A30 30 0 1 1 50 80A30 30 0 1 1 50 20ZM50 34A16 16 0 1 0 50 66A16 16 0 1 0 50 34Z",
    x_couronne: "M6 26L29 46L50 14L71 46L94 26L86 74H14ZM14 81H86V92H14Z",
  };
  const ECU = [[.22, 0], [1, 0], [1, .74], [.78, 1], [0, 1], [0, .26]];
  const FEUILLE = { x_or: ["#ffd23f", "#ffe98a", "#e0a326", "#ffd23f", "#fff1b8", "#e0a326"], x_holo: ["#ffd23f", "#ff7ab8", "#ffe98a", "#6fdcff", "#ff9f2a", "#b8f5c8"] };
  const base = () => ({ fond: "jaune", motif: "moitie", cm: "orange", symb: "lettre", cs: "noir", bord: "fin" });
  let cfg = base();
  const libre = k => !k.startsWith("x_") || owns(k);

  function dessine(cv, c, lettre) {
    const n = cv.width, X = cv.getContext("2d"), s = n / 100; X.setTransform(s, 0, 0, s, 0, 0); X.clearRect(0, 0, 100, 100);
    if (FEUILLE[c.fond]) { X.save(); X.translate(50, 50); X.rotate(-.42); FEUILLE[c.fond].concat(FEUILLE[c.fond]).forEach((k, i) => { X.fillStyle = k; X.fillRect(-90, -84 + i * 14, 180, 14.4); }); X.restore(); }
    else { X.fillStyle = COUL[c.fond]; X.fillRect(0, 0, 100, 100); }
    X.fillStyle = COUL[c.cm]; const poly = p => { X.beginPath(); p.forEach(([x, y], i) => X[i ? "lineTo" : "moveTo"](x, y)); X.closePath(); X.fill(); };
    if (c.motif === "moitie") poly([[100, 0], [100, 100], [0, 100], [0, 82], [82, 0]]);
    if (c.motif === "bandes") for (let i = -2; i < 9; i++) poly([[i * 26, 100], [i * 26 + 13, 100], [i * 26 + 41, 0], [i * 26 + 28, 0]].map(([x, y]) => [x - 28, y]));
    if (c.motif === "x_chevrons") for (let i = -1; i < 5; i++) poly([[0, i * 28 + 26], [50, i * 28], [100, i * 28 + 26], [100, i * 28 + 39], [50, i * 28 + 13], [0, i * 28 + 39]]);
    if (c.motif === "x_damier") for (let y = 0; y < 6; y++) for (let x = 0; x < 6; x++) if ((x + y) % 2) X.fillRect(x * 16.7, y * 16.7, 16.7, 16.7);
    if (c.motif === "x_rayons") for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 - .2, b = a + .39; poly([[50, 50], [50 + 90 * Math.cos(a), 50 + 90 * Math.sin(a)], [50 + 90 * Math.cos(b), 50 + 90 * Math.sin(b)]]); }
    const bord = (e, k) => { X.strokeStyle = COUL[k]; X.lineWidth = e * 2; X.lineJoin = "miter"; X.beginPath(); ECU.forEach(([x, y], i) => X[i ? "lineTo" : "moveTo"](x * 100, y * 100)); X.closePath(); X.stroke(); };
    if (c.bord === "fin") bord(5, c.cs); if (c.bord === "x_double") { bord(9, c.cm); bord(4.5, c.cs); }
    X.fillStyle = COUL[c.cs];
    if (c.symb === "lettre") { X.font = `italic 800 74px ${getComputedStyle(document.documentElement).getPropertyValue("--display")}`; X.textAlign = "center"; X.textBaseline = "alphabetic"; const m = X.measureText(lettre); X.fillText(lettre, 50 - (m.actualBoundingBoxRight - m.actualBoundingBoxLeft) / 2, 50 + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2); }
    else { X.save(); X.translate(50, 50); X.transform(1, 0, -.12, 1, 0, 0); X.scale(.56, .56); X.translate(-50, -50); X.fill(new Path2D(TRACE[c.symb]), "evenodd"); X.restore(); }
  }
  const lettre = () => { const u = me(); return (u.name || u.handle || "K").trim()[0].toUpperCase(); };
  const obj = k => { const q = Q.list.find(x => x.item === k); return q ? q.label : "Bientôt"; };

  function rendu() {
    const ex = (part, k) => ({ ...cfg, [part]: k }), opt = (part, [k, nom]) => `<button type="button" class="at-o${cfg[part] === k ? " on" : ""}${libre(k) ? "" : " lock"}" data-at="${part}:${k}" aria-pressed="${cfg[part] === k}" aria-label="${nom}${libre(k) ? "" : ", à débloquer"}"><canvas width="104" height="104" data-ex='${JSON.stringify(ex(part, k))}'></canvas>${libre(k) ? "" : icon("lock")}</button>`;
    const pastille = (part, k) => `<button type="button" class="at-c${cfg[part] === k ? " on" : ""}" data-at="${part}:${k}" aria-pressed="${cfg[part] === k}" aria-label="${NOMC[k]}" style="background:${COUL[k]}"></button>`, coul = Object.keys(COUL);
    const sec = (t, h, c = "") => `<h4>${t}</h4><div class="at-l ${c}">${h}</div>`;
    $("#atBody").innerHTML = sec("Fond", coul.map(k => pastille("fond", k)).join("") + ["x_or", "x_holo"].map(k => opt("fond", [k, NOMC[k]])).join(""), "cs")
      + sec("Motif", MOTIF.map(m => opt("motif", m)).join("")) + (cfg.motif === "uni" && cfg.bord !== "x_double" ? "" : sec("Couleur du motif", coul.map(k => pastille("cm", k)).join(""), "cs"))
      + sec("Symbole", SYMB.map(m => opt("symb", m)).join("")) + sec("Couleur du symbole", coul.map(k => pastille("cs", k)).join(""), "cs") + sec("Bord", BORD.map(m => opt("bord", m)).join(""));
    const l = lettre(); $$("#atBody canvas").forEach(cv => dessine(cv, JSON.parse(cv.dataset.ex), l)); dessine($("#atVue"), cfg, l);
  }
  async function ouvre() {
    if (!me()) return; cfg = { ...base(), ...(store.get("ecusson", {}) || {})[S.session] };
    for (const [k, v] of Object.entries(base())) if (!libre(cfg[k])) cfg[k] = v;
    if (!Q.loaded) await loadQuests(true);
    close("editprof"); open("atelier"); rendu(); document.fonts?.ready.then(rendu);
  }
  $("#atelier").addEventListener("click", e => {
    const b = e.target.closest("[data-at]"); if (!b) return; const [part, k] = b.dataset.at.split(":");
    if (!libre(k)) return toast(`À débloquer : ${obj(k)}`);
    cfg[part] = k; const y = $("#atBody").scrollTop, lignes = $$("#atBody .at-l").map(l => l.scrollLeft); rendu(); $("#atBody").scrollTop = y; if (lignes.length === $$("#atBody .at-l").length) $$("#atBody .at-l").forEach((l, i) => l.scrollLeft = lignes[i]); $(`#atBody [data-at="${part}:${k}"]`)?.focus({ preventScroll: true });
  });
  $("#atHasard").onclick = () => { const au = l => l[Math.random() * l.length | 0], c = Object.keys(COUL); cfg = { fond: au(c), motif: au(MOTIF.map(x => x[0]).filter(libre)), symb: au(SYMB.map(x => x[0]).filter(libre)), bord: au(BORD.map(x => x[0]).filter(libre)) }; cfg.cm = au(c.filter(x => x !== cfg.fond)); cfg.cs = au(c.filter(x => x !== cfg.fond && x !== cfg.cm)); rendu(); };
  $("#atOk").onclick = async () => {
    const u = me(), b = $("#atOk"), cv = document.createElement("canvas"); cv.width = cv.height = 512; dessine(cv, cfg, lettre());
    const next = { name: u.name, handle: u.handle, bio: u.bio || "", avatar: cv.toDataURL("image/jpeg", .92), tags: u.tags || {} };
    if (cloud) { b.disabled = true; b.textContent = "Enregistrement…"; try { next.avatar = await cloud.updateProfile(u.id, next); } catch (e) { return toast(errMsg(e)); } finally { b.disabled = false; b.textContent = "En faire ma photo"; } }
    const t = store.get("ecusson", {}) || {}; t[u.id] = cfg; store.set("ecusson", t);
    u.avatar = next.avatar; save.users(); close("atelier"); renderMe(); if (S.view === "profile") renderProfile(); toast("Ton écusson est en place");
  };
  document.addEventListener("click", e => { if (e.target.closest("[data-atelier]")) ouvre(); });
  // une pièce seule, pour les objectifs et l'inventaire
  const piece = (id, n = 104) => { const part = MOTIF.some(x => x[0] === id) ? "motif" : SYMB.some(x => x[0] === id) ? "symb" : BORD.some(x => x[0] === id) ? "bord" : "fond", cv = document.createElement("canvas"); cv.width = cv.height = n; dessine(cv, { fond: "noir", motif: "uni", cm: "violet", symb: part === "symb" ? id : "etoile", cs: "jaune", bord: "aucun", [part]: id }, "K"); return `<img class="at-p" src="${cv.toDataURL()}" alt="">`; };
  return { ouvre, dessine, piece, get cfg() { return cfg; } };
})();
{
  const cos = window.extraCos, tile = window.extraTile, prev = window.extraPreview;
  const neuf = (id, n) => { const it = ITEMS[id]; return it.type === "piece" ? Atelier.piece(id, n) : it.type === "super" ? `<span class="sh-ic">${icon("bolt")}<b>×3</b></span>` : it.type === "unlock" && it.ic ? `<span class="cos-snd">${icon(it.ic)}<small>${it.name}</small></span>` : ""; };
  window.extraCos = (id, u) => neuf(id) || cos(id, u);
  window.extraTile = id => neuf(id) || tile?.(id) || "";
  window.extraPreview = id => { const h = neuf(id, 256); return h ? `<div class="at-big">${h}</div>` : prev?.(id) || ""; };
}
