/* Klutchy — récompenses en plus des cadres, titres, bannières et couleurs :
   - packs d'emotes (QG, lobbies, messages) : « :gg: » devient une emote si l'auteur possède le pack ;
   - sons de Hype (joués quand tu mets une Hype) et effets d'arrivée en salon vocal (vus et entendus par tous) ;
   - couleurs de la manette du bas : plus proposées dans Style depuis le style Killfeed (la barre du bas reste noire),
     les objets restent dans les inventaires et applyPad pose toujours data-pad ;
   - carte de joueur à partager (image), avec des finitions à débloquer ;
   - vitrine : 3 clips épinglés en haut du profil.
   Tous les sons sont fabriqués par le navigateur (Web Audio) : aucun fichier à télécharger.
   La base vérifie qu'on possède ce qu'on porte (supabase/06-emotes-sons-manettes-vitrine.sql).
   Script classique chargé après quests.js. */
"use strict";

Object.assign(ITEMS, {
  // packs d'emotes
  e_gg: { type: "emote", r: "rare", name: "Pack GG", emotes: ["gg", "wp", "gl", "ez"] },
  e_rage: { type: "emote", r: "rare", name: "Pack Rage", emotes: ["rip", "tilt", "lag", "nt"] },
  e_clutch: { type: "emote", r: "epique", name: "Pack Clutch", emotes: ["clutch", "ace", "1v5", "hs"] },
  e_legend: { type: "emote", r: "legendaire", name: "Pack Légende", emotes: ["goat", "mvp", "w", "king"] },
  // sons de Hype
  s_coin: { type: "hype", r: "rare", name: "Pièce" },
  s_laser: { type: "hype", r: "rare", name: "Laser" },
  s_levelup: { type: "hype", r: "epique", name: "Level up" },
  s_arcade: { type: "hype", r: "epique", name: "Arcade" },
  s_boss: { type: "hype", r: "legendaire", name: "Boss vaincu" },
  s_corne: { type: "hype", r: "legendaire", name: "Corne de stade" },
  // couleurs de manette
  p_glacier: { type: "pad", r: "rare", name: "Glacier" },
  p_rouge: { type: "pad", r: "rare", name: "Rouge" },
  p_camo: { type: "pad", r: "epique", name: "Camo" },
  p_carbone: { type: "pad", r: "epique", name: "Carbone" },
  p_or: { type: "pad", r: "legendaire", name: "Or" },
  p_prisme: { type: "pad", r: "legendaire", name: "Prisme" },
  // effets d'arrivée en vocal
  j_eclair: { type: "join", r: "rare", name: "Éclair" },
  j_glitch: { type: "join", r: "epique", name: "Glitch" },
  j_teleport: { type: "join", r: "epique", name: "Téléportation" },
  j_onde: { type: "join", r: "legendaire", name: "Onde de choc" },
  // finitions de carte de joueur
  k_givre: { type: "card", r: "rare", name: "Givre" },
  k_holo: { type: "card", r: "epique", name: "Holo" },
  k_glitch: { type: "card", r: "epique", name: "Glitch" },
  k_or: { type: "card", r: "legendaire", name: "Or" },
  // fonctions
  u_vitrine: { type: "unlock", r: "rare", name: "Vitrine", desc: "Épingle tes 3 meilleurs clips en haut de ton profil." },
});
COS_TYPES.push(["hype", "Sons de Hype"], ["join", "Effets d'arrivée en vocal"], ["card", "Finitions de carte de joueur"], ["emote", "Packs d'emotes"], ["unlock", "Fonctions"]);
Object.assign(TYPE_NAME, { emote: "Pack d'emotes", hype: "Son de Hype", pad: "Couleur de la barre du bas", join: "Effet d'arrivée", card: "Finition de carte", unlock: "Fonction" });
const TYPE_DESC = {
  emote: "Des emotes à glisser dans les QG, les lobbies et les messages.",
  hype: "Le son que tu entends quand tu mets une Hype.",
  pad: "La couleur de ta barre d'onglets, en bas de l'écran sur téléphone.",
  join: "L'effet et le son quand tu arrives dans un salon vocal : tout le salon le voit.",
  card: "La finition de ta carte de joueur à partager.",
};
const PROFILE_TYPES = new Set(["frame", "title", "banner", "color"]);
window.canEquip = type => type !== "emote" && type !== "unlock" && type !== "boost";
const owns = id => (Q.inv[id] || 0) > 0;

/* ================= sons (Web Audio) ================= */
let SAC = null;
function tone(t, f, d, type = "square", vol = .1, f2) {
  const o = SAC.createOscillator(), g = SAC.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + d);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .01); g.gain.exponentialRampToValueAtTime(.001, t + d);
  o.connect(g).connect(SAC.destination); o.start(t); o.stop(t + d + .05);
}
function noise(t, d, vol = .12, freq = 1800) {
  const b = SAC.createBuffer(1, Math.ceil(SAC.sampleRate * d), SAC.sampleRate), ch = b.getChannelData(0);
  for (let i = 0; i < ch.length; i++) ch[i] = Math.random() * 2 - 1;
  const s = SAC.createBufferSource(), f = SAC.createBiquadFilter(), g = SAC.createGain();
  s.buffer = b; f.type = "bandpass"; f.frequency.value = freq; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + d);
  s.connect(f).connect(g).connect(SAC.destination); s.start(t);
}
const SFX = {
  s_coin: t => { tone(t, 988, .09); tone(t + .08, 1319, .3); },
  s_laser: t => tone(t, 1600, .32, "sawtooth", .07, 180),
  s_levelup: t => [523, 659, 784, 1047].forEach((f, i) => tone(t + i * .075, f, .16, "triangle", .14)),
  s_arcade: t => [784, 659, 784, 1175].forEach((f, i) => tone(t + i * .06, f, .1, "square", .08)),
  s_boss: t => { [131, 196, 262].forEach(f => tone(t, f, .9, "sawtooth", .05)); tone(t + .35, 523, .6, "triangle", .1, 1047); noise(t, .5, .08, 400); },
  s_corne: t => [233, 235.5, 466].forEach(f => { tone(t, f, .25, "sawtooth", .06); tone(t + .3, f, .7, "sawtooth", .06); }),
  j_eclair: t => { noise(t, .25, .2, 3000); tone(t, 2200, .25, "square", .05, 300); },
  j_glitch: t => { for (let i = 0; i < 6; i++) tone(t + i * .045, 200 + Math.random() * 1600, .04, "square", .07); },
  j_teleport: t => { tone(t, 220, .5, "sine", .14, 1760); tone(t + .05, 330, .45, "triangle", .06, 2640); },
  j_onde: t => { tone(t, 110, .8, "sine", .3, 38); noise(t, .6, .1, 250); },
};
window.playSfx = id => {
  const f = SFX[id]; if (!f) return;
  try { SAC ||= new (window.AudioContext || window.webkitAudioContext)(); SAC.resume?.(); f(SAC.currentTime + .02); } catch (e) {}
};
/* Bruitages de l'appli (assets/sons, faits avec earshot) : la Hype et la montée de rang, rien d'autre.
   Un son de Hype gagné et équipé remplace celui d'origine. Réglage « Sons de l'appli » dans Paramètres (rsp.sons).
   « pic » : l'instant fort du fichier ; il est calé sur l'instant fort de l'animation. */
const SONS = { hype: [.29, .7], rare: [0, .8], epique: [.18, .75], legendaire: [.16, .8] }, sonBuf = {};
window.sonsOn = () => store.get("sons", true) !== false;
const sonLoad = k => sonBuf[k] ||= fetch(`assets/sons/${k === "hype" ? k : "rang-" + k}.m4a`).then(r => r.arrayBuffer()).then(b => new Promise((ok, no) => SAC.decodeAudioData(b, ok, no))).catch(() => { delete sonBuf[k]; return null; });
// le navigateur n'autorise le son qu'après un geste : au premier toucher, on ouvre l'audio et on prépare les fichiers
function sonPrep() { if (!sonsOn()) return; try { SAC ||= new (window.AudioContext || window.webkitAudioContext)(); SAC.resume?.(); Object.keys(SONS).forEach(sonLoad); } catch (e) {} }
addEventListener("pointerup", sonPrep, { once: true, passive: true });
async function son(k, a) { // a : secondes avant l'instant fort de l'animation
  if (!SONS[k] || !sonsOn()) return; const t0 = performance.now();
  try {
    SAC ||= new (window.AudioContext || window.webkitAudioContext)(); SAC.resume?.();
    const b = await sonLoad(k); if (!b || performance.now() - t0 > 500) return; // trop tard : mieux vaut le silence qu'un son décalé
    const s = SAC.createBufferSource(), g = SAC.createGain(); s.buffer = b; g.gain.value = SONS[k][1]; s.connect(g).connect(SAC.destination);
    s.start(SAC.currentTime + Math.max(0, a - SONS[k][0] - (performance.now() - t0) / 1000));
  } catch (e) {}
}
window.hypeSound = () => { if (!sonsOn()) return; const c = me()?.cos?.hype; SFX[c] ? playSfx(c) : son("hype", .4); };
window.rankSound = rk => son(rk, .42);

/* ================= emotes ================= */
const EMO = { gg: "GG", wp: "WP", gl: "GL", ez: "EZ", rip: "RIP", tilt: "TILT", lag: "LAG", nt: "NT", clutch: "CLUTCH", ace: "ACE", "1v5": "1V5", hs: "HS", goat: "GOAT", mvp: "MVP", w: "W", king: "KING" };
const EMO_PACK = {}; Object.entries(ITEMS).forEach(([id, it]) => it.type === "emote" && it.emotes.forEach(k => EMO_PACK[k] = id));
const emoSpan = k => `<span class="emo" style="--rc:${RAR[ITEMS[EMO_PACK[k]].r][1]}" title=":${k}:">${EMO[k]}</span>`;
// html déjà échappé ; seules les emotes des packs que l'auteur possède s'affichent
window.emotify = (html, u) => html.replace(/:([a-z0-9]{1,6}):/g, (m, k) => EMO_PACK[k] && (u?.cos?.emotes || []).includes(EMO_PACK[k]) ? emoSpan(k) : m);
window.emoteBtn = () => cloud ? `<button type="button" class="iconbtn ghost emo-btn" data-emopick aria-label="Emotes"><span>GG</span></button>` : "";
// la base garde la liste des packs possédés dans le profil : c'est elle qui permet d'afficher les emotes de chacun
async function syncEmotes() {
  const u = me(); if (!cloud || !u || !Q.loaded) return;
  const mine = Object.keys(Q.inv).filter(id => ITEMS[id]?.type === "emote" && owns(id)).sort();
  if (mine.join() === (u.cos?.emotes || []).slice().sort().join()) return;
  await saveCos({ emotes: mine }, true);
}
function emoPop(btn) {
  let pop = $("#emoPop");
  if (!pop) { pop = document.createElement("div"); pop.id = "emoPop"; pop.className = "emo-pop"; document.body.appendChild(pop); }
  if (pop.classList.contains("open") && pop.btn === btn) return closeEmo();
  pop.btn = btn;
  const packs = Object.entries(ITEMS).filter(([, it]) => it.type === "emote");
  pop.innerHTML = packs.map(([id, it]) => {
    const has = owns(id), q = Q.list.find(x => x.item === id);
    return `<div class="ep-pack${has ? "" : " locked"}"><small>${esc(it.name)}${has ? "" : ` · ${q ? esc(q.cat === "Niveau" ? `niveau ${q.goal}` : q.label) : "bientôt"}`}</small>
      <div class="ep-row">${it.emotes.map(k => has ? `<button type="button" data-emo="${k}">${emoSpan(k)}</button>` : `<button type="button" data-preview="${id}">${emoSpan(k)}</button>`).join("")}</div></div>`;
  }).join("");
  const r = btn.getBoundingClientRect(); pop.classList.add("open");
  const w = pop.offsetWidth, h = pop.offsetHeight;
  pop.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.right - w)) + "px";
  pop.style.top = Math.max(8, r.top - h - 8) + "px";
}
function closeEmo() { $("#emoPop")?.classList.remove("open"); }

/* ================= manette ================= */
const PADS = {
  "": ["#17171b", "#0f0f12", "#0b0b0d", "#1d1d22"],
  p_glacier: ["#f4f4f7", "#dedee4", "#c8c8cf", "#e6e6ec"],
  p_rouge: ["#7a1d24", "#561319", "#360b0f", "#8a252d"],
  p_camo: ["#4d5535", "#383f27", "#272c1b", "#5a6340"],
  p_carbone: ["#2c2c33", "#1d1d22", "#131317", "#34343c"],
  p_or: ["#e2bb62", "#b08834", "#73561b", "#ecc871"],
  p_prisme: ["#26262c", "#1a1a1f", "#111114", "#2e2e35"],
};
const PAD_D = "M0 130 V40 C0 18 12 8 34 8 H120 C138 8 146 22 166 22 H234 C254 22 262 8 280 8 H366 C388 8 400 18 400 40 V130 Z";
window.applyPad = () => {
  const pad = $("#pad"); if (!pad) return; const id = me()?.cos?.pad || "", c = PADS[id] || PADS[""];
  $$("#padFill stop").forEach((s, i) => s.setAttribute("stop-color", c[i]));
  // Arène : la couleur choisie teinte la barre d'onglets du bas
  pad.style.setProperty("--dock-a", c[0]); pad.style.setProperty("--dock-b", c[2]); pad.style.setProperty("--dock-hi", c[3]);
  pad.dataset.pad = id;
  // la même couleur habille les onglets du haut (Suivis · Explorer · Pour toi), voir css/finitions.css
  const R = document.documentElement; R.dataset.pad = id;
  R.style.setProperty("--pad-a", c[0]); R.style.setProperty("--pad-b", c[2]); R.style.setProperty("--pad-hi", c[3]);
};
function padSVG(id) {
  const c = PADS[id] || PADS[""], g = "pv" + Math.random().toString(36).slice(2, 7);
  return `<span class="pv-pad" data-pad="${id}"><svg viewBox="0 0 400 130" preserveAspectRatio="none" aria-hidden="true">
    <defs><linearGradient id="${g}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c[0]}"/><stop offset=".5" stop-color="${c[1]}"/><stop offset="1" stop-color="${c[2]}"/></linearGradient></defs>
    <rect x="38" y="1" width="76" height="16" rx="8" fill="${c[3]}"/><rect x="286" y="1" width="76" height="16" rx="8" fill="${c[3]}"/>
    <path d="${PAD_D}" fill="url(#${g})"/><path class="pp pp-camo" d="${PAD_D}" fill="url(#padCamo)"/><path class="pp pp-carbon" d="${PAD_D}" fill="url(#padCarbon)"/><path class="pp pp-prisme" d="${PAD_D}" fill="url(#padRainbow)"/>
    <path d="M0 40 C0 18 12 8 34 8 H120 C138 8 146 22 166 22 H234 C254 22 262 8 280 8 H366 C388 8 400 18 400 40" fill="none" stroke="rgba(255,255,255,.12)" stroke-width="1.5"/></svg>
    <i class="pv-dots"><b></b><b></b><b></b><b></b></i><i class="pv-plus">+</i></span>`;
}

/* ================= effets d'arrivée en vocal ================= */
window.joinFx = id => { const t = Voice.arrived?.[id], fx = userById(id)?.cos?.join; return t && Date.now() - t < 1500 && ITEMS[fx] ? ` jf jf-${fx}` : ""; };

/* ================= tuiles et aperçus des nouveaux objets ================= */
window.extraTile = id => {
  const it = ITEMS[id], u = me() || { id: "x", name: "?" };
  switch (it.type) {
    case "emote": return `<span class="rt-emo">${emoSpan(it.emotes[0])}</span>`;
    case "hype": return `<span class="rt-boost">${icon("bolt")}<small>son</small></span>`;
    case "pad": return `<i class="rt-pad pd-${id}"></i>`;
    case "join": return `<span class="jfx-demo jf-${id}">${avatar(u, 26)}</span>`;
    case "card": return `<i class="rt-card ck-${id}"><b></b></i>`;
    case "unlock": return `<span class="rt-boost">${icon("save")}<small>3 clips</small></span>`;
  }
  return "";
};
window.extraCos = (id, u) => {
  const it = ITEMS[id];
  switch (it.type) {
    case "emote": return `<span class="cos-emos">${it.emotes.map(emoSpan).join("")}</span>`;
    case "hype": return `<span class="cos-snd">${icon("bolt")}<small>Écouter</small></span>`;
    case "pad": return padSVG(id);
    case "join": return `<span class="jfx-demo jf-${id}">${avatar(u, 40)}</span>`;
    case "card": return `<i class="rt-card big ck-${id}"><b></b></i>`;
    case "unlock": return `<span class="cos-snd">${icon("save")}<small>Vitrine</small></span>`;
  }
  return "";
};
// grand aperçu (fenêtre de récompense)
window.extraPreview = id => {
  const it = ITEMS[id], u = me();
  switch (it.type) {
    case "emote": return `<div class="pv-chat"><div class="hmsg">${avatar(u, 32)}<div><b${cosName(u)}>${esc(u.name)}</b><p>${it.emotes.map(k => `:${k}:`).join(" ").replace(/:([a-z0-9]+):/g, (m, k) => emoSpan(k))}</p></div></div></div>`;
    case "hype": return `<button class="pv-snd" data-sfx="${id}">${icon("bolt")}<span>Écouter</span></button>`;
    case "pad": return `<div class="pv-padbox">${padSVG(id)}</div>`;
    case "join": return `<div class="pv-join"><div class="vtile jfx-demo jf-${id}" data-sfx-auto="${id}">${avatar(u, 64)}<b>${esc(u.name)}</b></div></div>`;
    case "card": return `<img class="pv-cardimg" data-cardprev="${id}" alt="Carte de joueur">`;
    case "unlock": return `<div class="vit vit-demo">${[0, 1, 2].map(i => `<span class="vit-tile"><i>${i + 1}</i></span>`).join("")}</div>`;
  }
  return "";
};
// après l'ouverture d'un aperçu : jouer le son, dessiner la carte
window.afterPreview = id => {
  const it = ITEMS[id]; if (!it) return;
  if (it.type === "hype" || it.type === "join") playSfx(id);
  if (it.type === "card") drawCard(me(), id).then(cv => { const img = $(`[data-cardprev="${id}"]`); if (img) img.src = cv.toDataURL("image/png"); });
};
window.afterEquip = (type, id) => { if (type === "pad") applyPad(); if ((type === "hype" || type === "join") && me()?.cos?.[type] === id) playSfx(id); };
window.afterQuests = () => { applyPad(); syncEmotes(); };

/* ================= enregistrer des cosmétiques (la base nettoie ce qu'on ne possède pas) ================= */
async function saveCos(patch, quiet) {
  const u = me(); if (!cloud || !u) return;
  const prev = u.cos, cos = { ...(u.cos || {}), ...patch };
  Object.keys(cos).forEach(k => (cos[k] == null || (Array.isArray(cos[k]) && !cos[k].length)) && delete cos[k]);
  u.cos = cos;
  try { const r = await cloud.equip(u.id, cos); u.cos = r.cosmetics || cos; }
  catch (e) { u.cos = prev; if (!quiet) toast(errMsg(e)); }
  if (S.view === "profile" && S.profileUid === u.id) renderProfile();
}

/* ================= vitrine : 3 clips épinglés sur le profil ================= */
window.vitrineHTML = (u, mine) => {
  if (!cloud || !u || u.demo) return "";
  const pins = (u.cos?.pins || []).map(clipById).filter(Boolean), can = mine && owns("u_vitrine");
  if (!pins.length && !can) return "";
  const slots = can ? [0, 1, 2] : pins.map((_, i) => i);
  return `<div class="vit-sec"><h4 class="label">Vitrine</h4><div class="vit">${slots.map(i => {
    const c = pins[i];
    if (!c) return `<button class="vit-tile empty" data-vpick aria-label="Épingler un clip">${icon("plus")}</button>`;
    return `<span class="vit-tile"><button class="vit-open" data-open="${c.id}">${thumbMedia(c)}<span class="gstat">${icon("play")}${fmt(c.views || 0)}</span></button>${can ? `<button class="vit-x" data-vunpin="${c.id}" aria-label="Retirer de la vitrine">${icon("x")}</button>` : ""}</span>`;
  }).join("")}</div></div>`;
};
function openVitrinePick() {
  const pins = me().cos?.pins || [], mine = S.clips.filter(c => c.uid === S.session && !pins.includes(c.id)).sort((a, b) => b.created - a.created);
  $("#lootBody").innerHTML = `<h2 style="margin:0 0 4px">Épingler un clip</h2><p class="sub">Il s'affichera en haut de ton profil.</p>
    ${mine.length ? `<div class="grid vit-pick">${mine.map(c => `<button data-vpin="${c.id}">${thumbMedia(c)}<span class="gstat">${icon("play")}${fmt(c.views || 0)}</span></button>`).join("")}</div>` : `<p class="none">Publie un clip pour l'épingler.</p>`}
    <button class="btn sec block" data-close="loot" style="margin-top:12px">Fermer</button>`;
  open("loot");
}

/* ================= carte de joueur ================= */
const FONT = () => getComputedStyle(document.body).fontFamily || "system-ui, sans-serif";
const CARD_FIN = {
  "": { border: ["#2e2e35", "#2e2e35"], accent: "#f4f4f5" },
  k_givre: { border: ["#e8f6ff", "#8fd0ff", "#5ab0ff"], accent: "#bfe6ff" },
  k_holo: { border: ["#ff6b6b", "#ffb020", "#5bd68a", "#5ab0ff", "#ff6fcf"], accent: "#ffffff", sheen: true },
  k_glitch: { border: ["#ff3b5c", "#00e5ff"], accent: "#ffffff", glitch: true },
  k_or: { border: ["#fff1b8", "#ffc94a", "#a8771c"], accent: "#ffc94a", sheen: true },
};
function rr(x, X, Y, W, H, R) { x.beginPath(); x.moveTo(X + R, Y); x.arcTo(X + W, Y, X + W, Y + H, R); x.arcTo(X + W, Y + H, X, Y + H, R); x.arcTo(X, Y + H, X, Y, R); x.arcTo(X, Y, X + W, Y, R); x.closePath(); }
// la carte a la forme de l'écusson : coins haut gauche et bas droit coupés, les autres droits
function coupe(x, X, Y, W, H, C) { x.beginPath(); x.moveTo(X + C, Y); x.lineTo(X + W, Y); x.lineTo(X + W, Y + H - C); x.lineTo(X + W - C, Y + H); x.lineTo(X, Y + H); x.lineTo(X, Y + C); x.closePath(); }
function loadImg(src) { return new Promise(r => { if (!src) return r(null); const i = new Image(); i.crossOrigin = "anonymous"; i.onload = () => r(i); i.onerror = () => r(null); i.src = src; setTimeout(() => r(null), 5000); }); }
function nameFill(x, u, X0, X1) {
  const c = u.cos?.color;
  if (c === "n_chrome") { const g = x.createLinearGradient(X0, 0, X1, 0); g.addColorStop(0, "#8a8a94"); g.addColorStop(.45, "#ffffff"); g.addColorStop(1, "#8a8a94"); return g; }
  if (c === "n_prisme") { const g = x.createLinearGradient(X0, 0, X1, 0); ["#ff6b6b", "#ffb020", "#f5f55a", "#5bd68a", "#5ab0ff", "#ff6fcf"].forEach((k, i, a) => g.addColorStop(i / (a.length - 1), k)); return g; }
  if (c && ITEMS[c]) {
    // les couleurs de pseudo sont des dégradés posés sur le texte (couleur du texte transparente) : on reprend les teintes du dégradé,
    // sinon le nom était invisible sur la carte
    const s = document.createElement("b"); s.dataset.nc = c; s.textContent = "x"; document.body.appendChild(s);
    const cs = getComputedStyle(s), col = cs.color, stops = cs.backgroundImage.split(/,\s*(?=(?:repeating-)?(?:linear|radial|conic)-gradient|url\()/)[0].match(/rgba?\([^)]*\)/g) || []; s.remove();
    if (!/^rgba\(0, 0, 0, 0\)$|^transparent$/.test(col) && cs.webkitTextFillColor !== "rgba(0, 0, 0, 0)") return col;
    if (stops.length > 1) { const g = x.createLinearGradient(X0, 0, X1, 0); stops.forEach((k, i, a) => g.addColorStop(i / (a.length - 1), k)); return g; }
    if (stops.length) return stops[0];
  }
  return "#f4f4f5";
}
async function drawCard(u, finId) {
  const W = 1080, H = 1350, cv = document.createElement("canvas"); cv.width = W; cv.height = H;
  // Barlow Semi Condensed penchée pour le nom et les chiffres, comme dans l'appli
  const D = '"Barlow Semi Condensed", ' + FONT(); try { await Promise.all([document.fonts.load(`italic 800 96px ${D}`), document.fonts.load(`800 46px ${D}`)]); } catch (e) {}
  const x = cv.getContext("2d"), F = FONT(), fin = CARD_FIN[finId ?? u.cos?.card ?? ""] || CARD_FIN[""];
  const hue = u.hue ?? hash(u.id) % 360, P = 44, R = 96;
  x.fillStyle = "#0b0b0d"; x.fillRect(0, 0, W, H);
  // corps de la carte
  coupe(x, P, P, W - P * 2, H - P * 2, R); x.fillStyle = "#121215"; x.fill();
  x.save(); coupe(x, P, P, W - P * 2, H - P * 2, R); x.clip();
  const bg = x.createLinearGradient(0, P, 0, 620); bg.addColorStop(0, `hsl(${hue} 32% 20%)`); bg.addColorStop(1, "#121215"); x.fillStyle = bg; x.fillRect(P, P, W - P * 2, 620);
  x.globalAlpha = .07; x.fillStyle = "#fff"; for (let i = 0; i < 28; i++) for (let j = 0; j < 12; j++) { x.beginPath(); x.arc(P + 30 + i * 36, P + 30 + j * 44, 2.4, 0, 7); x.fill(); }
  x.globalAlpha = 1;
  if (fin.sheen) { const s = x.createLinearGradient(0, 0, W, H); s.addColorStop(.3, "rgba(255,255,255,0)"); s.addColorStop(.5, finId === "k_or" || u.cos?.card === "k_or" ? "rgba(255,210,120,.16)" : "rgba(255,255,255,.13)"); s.addColorStop(.7, "rgba(255,255,255,0)"); x.fillStyle = s; x.fillRect(0, 0, W, H); }
  x.restore();
  // bord
  const bd = x.createLinearGradient(0, 0, W, H); fin.border.forEach((c, i, a) => bd.addColorStop(a.length > 1 ? i / (a.length - 1) : 0, c));
  coupe(x, P, P, W - P * 2, H - P * 2, R); x.lineWidth = 10; x.strokeStyle = bd; x.stroke();
  // avatar
  const cx = W / 2, cy = 430, ar = 170, ring = u.cos?.frame && ITEMS[u.cos.frame] ? RAR[ITEMS[u.cos.frame].r][1] : "#3a3a42";
  // la photo en écusson, comme dans l'appli (mêmes coins coupés que .av dans css/recompenses.css)
  const ecu = r => { const a = r * 2, l = cx - r, t = cy - r; x.beginPath(); x.moveTo(l + a * .22, t); x.lineTo(l + a, t); x.lineTo(l + a, t + a * .74); x.lineTo(l + a * .78, t + a); x.lineTo(l, t + a); x.lineTo(l, t + a * .26); x.closePath(); };
  ecu(ar + 14); x.fillStyle = ring; x.fill();
  ecu(ar + 4); x.fillStyle = "#121215"; x.fill();
  x.save(); ecu(ar); x.clip();
  const img = await loadImg(u.avatar);
  if (img) { const s = Math.max(ar * 2 / img.width, ar * 2 / img.height); x.drawImage(img, cx - img.width * s / 2, cy - img.height * s / 2, img.width * s, img.height * s); }
  else { x.fillStyle = `hsl(${hue} 55% 45%)`; x.fillRect(cx - ar, cy - ar, ar * 2, ar * 2); x.fillStyle = "#fff"; x.font = `700 150px ${F}`; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText((u.name || u.handle || "?")[0].toUpperCase(), cx, cy + 6); }
  x.restore();
  // niveau
  const lv = lvlOf(u); x.font = `800 46px ${F}`; const lw = Math.max(96, x.measureText(String(lv)).width + 50);
  { const bx = cx + ar * .62 - lw / 2, by = cy + ar * .62 - 38; x.beginPath(); x.moveTo(bx + 14, by); x.lineTo(bx + lw, by); x.lineTo(bx + lw - 14, by + 76); x.lineTo(bx, by + 76); x.closePath(); x.fillStyle = fin.accent; x.fill(); x.lineWidth = 8; x.strokeStyle = "#121215"; x.stroke(); }
  x.fillStyle = "#0b0b0d"; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(lv, cx + ar * .62, cy + ar * .62 + 2);
  // nom
  x.textBaseline = "alphabetic"; let fs = 120; const nom = u.name.toUpperCase(); x.font = `italic 800 ${fs}px ${D}`;
  while (x.measureText(nom).width > W - 200 && fs > 50) { fs -= 4; x.font = `italic 800 ${fs}px ${D}`; }
  const nw = x.measureText(nom).width;
  if (fin.glitch) { x.globalAlpha = .75; x.fillStyle = "#ff3b5c"; x.fillText(nom, cx - 6, 742); x.fillStyle = "#00e5ff"; x.fillText(nom, cx + 6, 746); x.globalAlpha = 1; }
  x.fillStyle = nameFill(x, u, cx - nw / 2, cx + nw / 2); x.fillText(nom, cx, 744);
  x.font = `500 42px ${F}`; x.fillStyle = "#8b8b94"; x.fillText("@" + u.handle, cx, 806);
  // titre
  const t = u.cos?.title && ITEMS[u.cos.title];
  if (t) { x.font = `800 34px ${D}`; const tw = x.measureText(t.name.toUpperCase()).width + 48, tc = RAR[t.r][1];
    x.beginPath(); x.rect(cx - tw / 2, 838, tw, 58); x.lineWidth = 3; x.strokeStyle = tc; x.stroke(); x.fillStyle = tc; x.textBaseline = "middle"; x.fillText(t.name.toUpperCase(), cx, 868); x.textBaseline = "alphabetic"; }
  // chiffres
  const clips = S.clips.filter(c => c.uid === u.id), hy = clips.reduce((s, c) => s + (c.hypes || []).length, 0), lk = clips.reduce((s, c) => s + likeCount(c), 0);
  const stats = [[fmt(clips.length), "clips"], [fmt(followers(u.id)), "abonnés"], [fmt(lk), "j'aime"], [fmt(hy), "hypes"]];
  const sy = 1010, sw = (W - P * 2 - 80) / 4;
  x.strokeStyle = "#26262c"; x.lineWidth = 2; x.beginPath(); x.moveTo(P + 60, sy - 80); x.lineTo(W - P - 60, sy - 80); x.stroke();
  stats.forEach(([v, l], i) => { const sx = P + 40 + sw * i + sw / 2; x.fillStyle = l === "hypes" ? "#ffd23f" : "#f4f4f5"; x.font = `italic 800 78px ${D}`; x.fillText(v, sx, sy); x.fillStyle = "#a0a0aa"; x.font = `700 30px ${D}`; x.fillText(l.toUpperCase(), sx, sy + 50); });
  // pied : le vrai logo
  const logo = await loadImg("assets/brand/lockup-blanc.png?v=4");
  x.textAlign = "left"; if (logo) { const lh = 70, lw2 = logo.width * lh / logo.height; x.drawImage(logo, P + 56, H - P - 128, lw2, lh); } else { x.fillStyle = "#f4f4f5"; x.font = `italic 800 60px ${D}`; x.fillText("KLUTCHY", P + 70, H - P - 80); }
  x.textAlign = "right"; x.fillStyle = "#a0a0aa"; x.font = `600 30px ${D}`; x.fillText("Le réseau des clips de jeux vidéo", W - P - 110, H - P - 84);
  return cv;
}
async function openCard(uid) {
  const u = userById(uid); if (!u) return;
  $("#lootBody").innerHTML = `<div class="card-wrap"><span class="loader"></span></div>
    <div class="row card-acts"><button class="btn primary" data-cardshare>Partager</button><button class="btn sec" data-cardsave>Enregistrer</button></div>
    ${uid === S.session && !Object.keys(Q.inv).some(k => ITEMS[k]?.type === "card" && owns(k)) ? `<p class="note">Débloque des finitions (Givre, Holo, Glitch, Or) avec les objectifs.</p>` : ""}
    <button class="btn sec block" data-close="loot" style="margin-top:10px">Fermer</button>`;
  open("loot");
  const cv = await drawCard(u), img = new Image(); img.className = "card-img"; img.alt = "Carte de joueur de " + u.name; img.src = cv.toDataURL("image/png");
  $(".card-wrap").innerHTML = ""; $(".card-wrap").appendChild(img);
  openCard.file = await new Promise(r => cv.toBlob(b => r(new File([b], `klutchy-${u.handle}.png`, { type: "image/png" })), "image/png"));
}
async function shareCard(save) {
  const f = openCard.file; if (!f) return;
  if (!save && navigator.canShare?.({ files: [f] })) { try { await navigator.share({ files: [f], title: "Ma carte Klutchy" }); } catch (e) {} return; }
  const a = document.createElement("a"); a.href = URL.createObjectURL(f); a.download = f.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  toast("Carte enregistrée");
}

/* ================= clics ================= */
document.addEventListener("click", e => {
  let t;
  if ((t = e.target.closest("[data-emopick]"))) { e.preventDefault(); return emoPop(t); }
  if ((t = e.target.closest("[data-emo]"))) {
    const pop = $("#emoPop"), inp = pop?.btn?.closest("form")?.querySelector("input"); if (!inp) return closeEmo();
    const code = `:${t.dataset.emo}: `, s = inp.selectionStart ?? inp.value.length, en = inp.selectionEnd ?? s;
    inp.value = (inp.value.slice(0, s) + (s && inp.value[s - 1] !== " " ? " " : "") + code + inp.value.slice(en)).slice(0, inp.maxLength > 0 ? inp.maxLength : 2000);
    inp.focus(); return;
  }
  if (!e.target.closest("#emoPop")) closeEmo();
  if ((t = e.target.closest("[data-sfx]"))) return playSfx(t.dataset.sfx);
  if (e.target.closest("[data-vpick]")) return openVitrinePick();
  if ((t = e.target.closest("[data-vpin]"))) { close("loot"); return saveCos({ pins: [...(me().cos?.pins || []), t.dataset.vpin].slice(0, 3) }); }
  if ((t = e.target.closest("[data-vunpin]"))) { e.stopPropagation(); return saveCos({ pins: (me().cos?.pins || []).filter(x => x !== t.dataset.vunpin) }); }
  if ((t = e.target.closest("[data-card]"))) return openCard(t.dataset.card);
  if (e.target.closest("[data-cardshare]")) return shareCard(false);
  if (e.target.closest("[data-cardsave]")) return shareCard(true);
}, true);
document.addEventListener("keydown", e => { if (e.key === "Escape") closeEmo(); });
