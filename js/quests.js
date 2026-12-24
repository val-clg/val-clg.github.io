/* Klutchy — Objectifs, niveau (XP), inventaire : boosts de clips et cosmétiques de profil.
   Script classique chargé après app.js et social.js : utilise leurs outils ($, esc, S, cloud, setView…).
   Les récompenses sont données par la base (supabase/04-objectifs-boosts-cosmetiques.sql), jamais par l'appli. */
"use strict";

const RAR = { rare: ["Rare", "#5ab0ff"], epique: ["Épique", "#a970ff"], legendaire: ["Légendaire", "#ff8a2a"], unique: ["Unique", "#f4f4f5"] };
const BOOST_H = { rare: 1, epique: 6, legendaire: 24 };
// icône de boost : des bouteilles de nitro en 3D (1, 2 ou 3 selon la rareté), rendues par outils/objets-3d
const boostIc = t => `<span class="bz bz-${t}" aria-hidden="true"><img src="assets/fx/nitro_${RAR[t] ? t : "epique"}.webp?v=1" alt="" draggable="false"></span>`;
window.boostIc = boostIc;
const ITEMS = {
  boost_rare: { type: "boost", r: "rare", name: "Boost rare", desc: "Ton clip remonte dans « Pour toi » pendant 1 h" },
  boost_epique: { type: "boost", r: "epique", name: "Boost épique", desc: "Ton clip remonte dans « Pour toi » pendant 6 h" },
  boost_legendaire: { type: "boost", r: "legendaire", name: "Boost légendaire", desc: "Ton clip remonte dans « Pour toi » pendant 24 h" },
  // cadres d'avatar
  f_neon: { type: "frame", r: "rare", name: "Sauce" },
  f_pixel: { type: "frame", r: "rare", name: "Rayures" },
  f_point: { type: "frame", r: "rare", name: "Décalé" },
  f_givre: { type: "frame", r: "rare", name: "Carreaux" },
  f_prism: { type: "frame", r: "epique", name: "Serpent" },
  f_circuit: { type: "frame", r: "epique", name: "Défilé" },
  f_orbit: { type: "frame", r: "epique", name: "Battement" },
  f_onde: { type: "frame", r: "epique", name: "Guirlande" },
  f_legend: { type: "frame", r: "legendaire", name: "Holo" },
  f_eclipse: { type: "frame", r: "legendaire", name: "Pile" },
  f_braise: { type: "frame", r: "legendaire", name: "Gravé" },
  f_couronne: { type: "frame", r: "legendaire", name: "Prisme" },
  // titres
  t_rookie: { type: "title", r: "rare", name: "Rookie" },
  t_squad: { type: "title", r: "rare", name: "Squad" },
  t_booster: { type: "title", r: "rare", name: "Booster" },
  t_bavard: { type: "title", r: "rare", name: "Grande gueule" },
  t_polyvalent: { type: "title", r: "rare", name: "Touche-à-tout" },
  t_tryhard: { type: "title", r: "rare", name: "Tryhard" },
  t_noctambule: { type: "title", r: "rare", name: "Noctambule" },
  t_sniper: { type: "title", r: "rare", name: "Sniper" },
  t_hype: { type: "title", r: "epique", name: "Hype Machine" },
  t_viral: { type: "title", r: "epique", name: "Viral" },
  t_clutch: { type: "title", r: "epique", name: "Clutch King" },
  t_veteran: { type: "title", r: "epique", name: "Vétéran" },
  t_collection: { type: "title", r: "epique", name: "Collectionneur" },
  t_legende: { type: "title", r: "legendaire", name: "Légende vivante" },
  t_mvp: { type: "title", r: "legendaire", name: "MVP" },
  t_goat: { type: "title", r: "legendaire", name: "GOAT" },
  // bannières de profil
  b_grid: { type: "banner", r: "rare", name: "GG" },
  b_points: { type: "banner", r: "rare", name: "Croix" },
  b_diag: { type: "banner", r: "rare", name: "Pause" },
  b_lignes: { type: "banner", r: "rare", name: "Pièce" },
  b_scan: { type: "banner", r: "epique", name: "Cortège" },
  b_carbon: { type: "banner", r: "epique", name: "Rejouer" },
  b_circuit: { type: "banner", r: "epique", name: "Damier" },
  b_damier: { type: "banner", r: "epique", name: "Bouton A" },
  b_topo: { type: "banner", r: "legendaire", name: "Trophée" },
  b_soleil: { type: "banner", r: "legendaire", name: "Numéro 1" },
  b_glitch: { type: "banner", r: "legendaire", name: "Cœur" },
  b_etoiles: { type: "banner", r: "legendaire", name: "Manette" },
  // couleurs de pseudo
  n_ice: { type: "color", r: "rare", name: "Glacier" },
  n_menthe: { type: "color", r: "rare", name: "Menthe" },
  n_corail: { type: "color", r: "rare", name: "Corail" },
  n_sable: { type: "color", r: "rare", name: "Sable" },
  n_violet: { type: "color", r: "epique", name: "Améthyste" },
  n_rose: { type: "color", r: "epique", name: "Rose néon" },
  n_lagon: { type: "color", r: "epique", name: "Lagon" },
  n_citron: { type: "color", r: "epique", name: "Citron" },
  n_sunset: { type: "color", r: "legendaire", name: "Braise" },
  n_or: { type: "color", r: "legendaire", name: "Or" },
  n_chrome: { type: "color", r: "legendaire", name: "Chrome" },
  n_prisme: { type: "color", r: "legendaire", name: "Prisme" },
  // uniques : jamais à gagner, donnés en SQL (supabase/10-cosmetiques-uniques.sql). Officiel = @klutchy, CEO = les fondateurs
  f_officiel: { type: "frame", r: "unique", name: "Officiel" },
  t_officiel: { type: "title", r: "unique", name: "Officiel" },
  b_officiel: { type: "banner", r: "unique", name: "Officiel" },
  n_officiel: { type: "color", r: "unique", name: "Officiel" },
  f_ceo: { type: "frame", r: "unique", name: "CEO" },
  t_ceo: { type: "title", r: "unique", name: "CEO" },
  b_ceo: { type: "banner", r: "unique", name: "CEO" },
  n_ceo: { type: "color", r: "unique", name: "Diamant" },
};
const COS_TYPES = [["frame", "Cadres d'avatar"], ["title", "Titres"], ["banner", "Bannières de profil"], ["color", "Couleurs de pseudo"]];
const TYPE_NAME = { boost: "Boost", frame: "Cadre", title: "Titre", banner: "Bannière", color: "Couleur de pseudo" };

/* ---- niveau : il faut 100 XP pour le niveau 2, puis 50 de plus à chaque niveau ---- */
function levelOf(xp = 0) { let lv = 1, need = 100, left = xp; while (left >= need) { left -= need; lv++; need += 50; } return { lv, cur: left, need }; }

/* ---- petits rendus réutilisés par le reste de l'appli (profil, fil, commentaires) ---- */
window.cosFrame = u => u?.cos?.frame && ITEMS[u.cos.frame] ? " fr-" + u.cos.frame : "";
window.cosName = u => u?.cos?.color && ITEMS[u.cos.color] ? ` data-nc="${u.cos.color}"` : "";
window.cosTitle = u => { const t = u?.cos?.title && ITEMS[u.cos.title]; return t ? `<span class="ptitle" data-r="${t.r}" data-t="${u.cos.title}" style="--rc:${RAR[t.r][1]}">${esc(t.name)}</span>` : ""; };
window.cosBanner = u => u?.cos?.banner && ITEMS[u.cos.banner] ? " bn-" + u.cos.banner : "";
// la bannière animée : une courte vidéo en boucle (rien si « Réduire les animations » est activé : l'image fixe suffit)
window.cosBannerVid = u => {
  const b = u?.cos?.banner; if (!b || !ITEMS[b]) return "";
  if (window.hasBannerArt?.(b)) return bannerArt(b); // nouvelles bannières dessinées en CSS (js/recompenses.js)
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return "";
  return `<video class="bn-vid" src="assets/rewards/${b}.mp4?v=1" autoplay muted loop playsinline disablepictureinpicture aria-hidden="true" onplaying="this.classList.add('on')"></video>`;
};
window.lvlChip = u => cloud && u && u.id !== "gone" && !u.demo ? `<span class="lvl" title="${u.xp || 0} XP">Niv. ${levelOf(u.xp).lv}</span>` : "";
window.lvlOf = u => levelOf(u?.xp || 0).lv;

/* ---- boosts actifs : utilisés par le classement « Pour toi » ---- */
S.boosts = [];
window.activeBoost = c => { const now = Date.now(); let best = null; for (const b of S.boosts) if (b.clip_id === c.id && Date.parse(b.ends_at) > now && (!best || Date.parse(b.ends_at) > Date.parse(best.ends_at))) best = b; return best; };
window.boostScore = c => { const b = activeBoost(c); return b ? { rare: 5, epique: 7, legendaire: 9 }[b.tier] || 0 : 0; };
const left = ms => { const m = Math.max(0, Math.round(ms / 60000)); if (m >= 2880) { const j = Math.ceil(m / 1440); return `${j} jours`; } return m >= 60 ? `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")}` : `${m} min`; };

const Q = { list: [], inv: {}, loaded: false, per: "pass", pass: null, ready: null, busy: false };
const claimable = () => Q.list.filter(q => !q.claimed && q.progress >= q.goal);

async function loadQuests(silent) {
  if (!cloud || !me()) return;
  try {
    const [d, boosts, pass] = await Promise.all([cloud.quests(), cloud.boosts(), Promise.resolve(cloud.pass?.()).catch(() => null)]); // pass : null tant que la base ne le connaît pas
    Q.pass = pass || null;
    Q.list = d.list; Q.inv = d.inv; S.boosts = boosts;
    const now = new Set(claimable().map(q => q.id));
    if (Q.ready && !silent) for (const id of now) if (!Q.ready.has(id)) { const q = Q.list.find(x => x.id === id); toast(`Objectif terminé : ${q.label}`); try { navigator.vibrate?.([10, 40, 10]); } catch (e) {} break; }
    Q.ready = now; Q.loaded = true;
    qBadges();
    if (S.view === "quests") renderQuests();
    if (S.view === "profile" && S.profileTab === "inv") renderProfile();
  } catch (e) { console.warn(e); if (/quests|my_quests|42P01|PGRST/.test(e?.message || "")) Q.missing = true; if (S.view === "quests") renderQuests(); }
}
const poke = () => { clearTimeout(poke.t); poke.t = setTimeout(() => loadQuests(), 1800); };
// après une vue : au plus une fois toutes les 25 s, on enchaîne vite les clips
const pokeLater = () => { if (pokeLater.t) return; pokeLater.t = setTimeout(() => { pokeLater.t = 0; loadQuests(); }, 25000); };
// en haut à gauche : l'écusson des objectifs (cible chrome) dont le contour se remplit avec l'XP, et le niveau dans une petite étiquette
function topLevel() {
  const b = $(".top-quests"), r = b?.querySelector(".qe-lv"), u = me(); if (!r) return;
  if (!cloud || !u || u.demo) { r.hidden = true; b.style.setProperty("--xp", 0); return; }
  const L = levelOf(u.xp || 0); r.hidden = true; // le niveau n'est plus écrit ici : on le prenait pour un nombre de récompenses à récupérer (le contour garde l'XP)
  b.style.setProperty("--xp", Math.max(2, Math.round(L.cur / L.need * 100))); r.textContent = L.lv;
  b.setAttribute("aria-label", `Objectifs, niveau ${L.lv}, ${L.cur} sur ${L.need} XP`);
}
window.topLevel = topLevel;
function qBadges() { topLevel(); const n = window.Pass0?.() ?? claimable().length; $$('[data-badge="quests"]').forEach(b => b.textContent = n || ""); window.afterQuests?.(); }

/* ================= écran Objectifs ================= */
const resetIn = p => {
  const d = new Date(), paris = new Date(d.toLocaleString("en-US", { timeZone: "Europe/Paris" })), end = new Date(paris);
  if (p === "day") end.setHours(24, 0, 0, 0);
  else if (p === "month") { end.setHours(0, 0, 0, 0); end.setDate(1); end.setMonth(end.getMonth() + 1); }
  else { end.setHours(24, 0, 0, 0); end.setDate(end.getDate() + ((8 - end.getDay()) % 7)); }
  return left(end - paris);
};
// la récompense telle qu'on la verra vraiment : cadre sur son avatar, bannière, pseudo coloré, titre…
function rewardTile(id, size = 46) {
  const it = ITEMS[id]; if (!it) return "";
  return `<button class="rtile" style="--rc:${RAR[it.r][1]};--ts:${size}px" data-preview="${id}" aria-label="Voir ${esc(it.name)}">${tileInner(id)}</button>`;
}
function tileInner(id) {
  const it = ITEMS[id], u = me() || { id: "x", name: "?", handle: "toi" }, x = window.extraTile?.(id);
  if (x) return x;
  if (it.type === "boost") return `<span class="rt-boost">${boostIc(it.r)}<small>${BOOST_H[it.r]} h</small></span>`;
  if (it.type === "frame") return avatar({ ...u, cos: { frame: id } }, 30);
  if (it.type === "banner") return `<i class="rt-banner bn-${id}">${window.bannerArt?.(id, true) || ""}</i>`;
  if (it.type === "color") return `<b class="rt-name" data-nc="${id}">Aa</b>`;
  return `<span class="rt-title">${esc(it.name)}</span>`;
}
function questHTML(q) {
  const done = q.progress >= q.goal, pct = Math.round(Math.min(1, q.progress / q.goal) * 100), it = q.item && ITEMS[q.item];
  // un objectif qui ne donne que de l'XP tient sur moins de place : la récompense passe à côté du nom
  if (!it && !/^c_ref/.test(q.id)) return `<div class="quest xp1${q.claimed ? " claimed" : done ? " done" : ""}"><div class="q-l">
    <div class="q-top"><b>${esc(q.label)}</b></div>
    <div class="q-prog"><div class="q-bar"><i style="width:${pct}%"></i></div><small>${fmt(Math.min(q.progress, q.goal))} / ${fmt(q.goal)}${done && !q.claimed ? ` · <b>+${q.xp} XP</b>` : ""}</small></div></div>
    ${q.claimed ? `<span class="q-ok" aria-label="Récupéré">✓</span>` : done ? `<button class="btn primary sm" data-claim="${q.id}" aria-label="Récupérer ${q.xp} XP">Récupérer</button>` : `<span class="q-gain">+${q.xp} XP</span>`}
  </div>`;
  return `<div class="quest${q.claimed ? " claimed" : done ? " done" : ""}">
    <div class="q-top"><b>${esc(q.label)}</b><span class="q-diff" title="Difficulté">${[1, 2, 3, 4].map(i => `<i class="${i <= q.diff ? "on" : ""}"></i>`).join("")}</span></div>
    <div class="q-prog"><div class="q-bar"><i style="width:${pct}%"></i></div><small>${fmt(Math.min(q.progress, q.goal))} / ${fmt(q.goal)}</small></div>
    <div class="q-rewrow">
      ${it ? rewardTile(q.item) : `<span class="rtile xp"><b>XP</b></span>`}
      <span class="q-rinfo">${it ? `<b style="color:${RAR[it.r][1]}">${esc(it.name)}</b><small>${it.type === "boost" ? `${BOOST_H[it.r]} h dans « Pour toi »` : `${TYPE_NAME[it.type]} ${RAR[it.r][0].toLowerCase()}`}${q.xp ? ` · +${q.xp} XP` : ""}</small>` : `<b>+${q.xp} XP</b><small>Fait monter ton niveau</small>`}</span>
      ${q.claimed ? `<span class="q-ok" aria-label="Récupéré">✓</span>` : !done && /^c_ref/.test(q.id) ? `<button class="btn sec sm" data-qinvite>Inviter</button>` : `<button class="btn ${done ? "primary" : "sec"} sm" data-claim="${q.id}" ${done ? "" : "disabled"}>${done ? "Récupérer" : "En cours"}</button>`}
    </div>
  </div>`;
}
/* ---- inventaire : boosts puis collection de cosmétiques. Affiché dans l'onglet « Inventaire » du profil ---- */
function invBoosts() {
  const mine = S.clips.filter(c => c.uid === S.session), act = mine.map(c => [c, activeBoost(c)]).filter(x => x[1]);
    return `<div class="q-sec"><h4>Boosts<small>Un clip boosté est bien mieux placé dans « Pour toi »</small></h4><div class="boosts">${["rare", "epique", "legendaire"].map(t => {
      const k = "boost_" + t, n = Q.inv[k] || 0;
      return `<div class="bcard" style="--rc:${RAR[t][1]}"><span class="bic">${boostIc(t)}</span><b>${RAR[t][0]}</b><small>${BOOST_H[t]} h de boost</small><span class="bqty">×${n}</span><button class="btn sm ${n ? "primary" : "sec"}" data-useboost="${t}" ${n ? "" : "disabled"}>Utiliser</button></div>`;
    }).join("")}</div>
    <div class="sh-carte"><span class="sh-ic">${icon("bolt")}<b>×3</b></span><span><b>Super Hype ×${Q.inv.super_hype || 0}</b><small>Compte pour 3 Hypes. Sur le clip d'un joueur, reste appuyé sur le bouton Hype.</small></span></div>
    ${act.length ? `<h4 style="margin-top:18px">En cours</h4>${act.map(([c, b]) => `<button class="bact" data-open-clip="${c.id}" style="--rc:${RAR[b.tier][1]}"><span class="bthumb">${thumbMedia(c)}</span><span><b>${esc(c.cap || gameById(c.game).name)}</b><small>Boost ${RAR[b.tier][0].toLowerCase()} · encore ${left(Date.parse(b.ends_at) - Date.now())}</small></span>${boostIc(b.tier)}</button>`).join("")}` : ""}
    <p class="note" style="margin-top:14px">Gagne des boosts en terminant les objectifs du jour, de la semaine et du mois. Le boost s'ajoute au temps restant si le clip est déjà boosté.</p></div>`;
}
const RARS = ["rare", "epique", "legendaire", "unique"];
function invCollection(u, only) {
  return COS_TYPES.filter(([type]) => !only || type === only).map(([type, title]) => {
      const items = Object.entries(ITEMS).filter(([id, it]) => it.type === type && (Q.inv[id] || 0) > 0) // seulement ce qu'on a : ce qui reste à gagner est dans Objectifs › Collection
        .sort((a, b) => RARS.indexOf(b[1].r) - RARS.indexOf(a[1].r)); // les siens d'abord, puis les plus rares
      return `<div class="q-sec"><h4>${title}</h4><div class="cos-grid g-${type}">${items.map(([id, it]) => {
        const own = (Q.inv[id] || 0) > 0, on = u.cos?.[type] === id, q = Q.list.find(x => x.item === id), eq = window.canEquip ? canEquip(type) : true, av = !own && q && q.goal > 1 ? Math.min(1, (q.progress || 0) / q.goal) : 0;
        return `<button class="cos${own ? "" : " locked"}${on ? " on" : ""}" style="--rc:${RAR[it.r][1]}" ${own && eq ? `data-equip="${type}:${id}"` : `data-preview="${id}"`}>
          <span class="cos-prev">${cosPreview(id, u)}</span><b>${esc(it.name)}</b><small>${own ? on ? "Équipé" : eq ? RAR[it.r][0] : "Débloqué" : q ? esc(q.cat === "Niveau" ? `Niveau ${q.goal}` : q.label) : "Bientôt"}</small>${own ? "" : `<i class="cos-av" style="--p:${av}"></i>`}</button>`;
      }).join("")}</div>${items.length ? "" : `<p class="ms-fini">Rien ici pour l'instant.</p>`}<button class="btn sec block inv-plus" data-vercol="${type}">Voir ce que tu peux gagner</button></div>`;
    }).join("");
}
const INV_SHORT = { boost: "Boosts", frame: "Cadres", title: "Titres", banner: "Bannières", color: "Pseudos", join: "Arrivées", card: "Cartes", emote: "Emotes", unlock: "Fonctions" };
window.invHTML = () => {
  const u = me(); if (!u || !cloud) return "";
  if (!Q.loaded) { loadQuests(true); return `<div class="q-load"><span class="loader"></span></div>`; }
  const cats = [["boost"], ...COS_TYPES].map(([t]) => t).filter(t => t !== "pad"), cur = cats.includes(Q.invT) ? Q.invT : "boost";
  const count = t => { const l = Object.entries(ITEMS).filter(([id, it]) => it.type === t && (it.r !== "unique" || (Q.inv[id] || 0) > 0)); return t === "boost" ? l.reduce((n, [id]) => n + (Q.inv[id] || 0), Q.inv.super_hype || 0) : `${l.filter(([id]) => (Q.inv[id] || 0) > 0).length}/${l.length}`; };
  return `<div class="inv"><div class="inv-cats" role="tablist">${cats.map(t => `<button role="tab" data-invt="${t}" aria-selected="${t === cur}" class="${t === cur ? "on" : ""}">${INV_SHORT[t] || t}<small>${count(t)}</small></button>`).join("")}</div>
    <div class="inv-c">${cur === "boost" ? invBoosts() : invCollection(u, cur)}</div></div>`;
};
function cosPreview(id, u) {
  const it = ITEMS[id], x = window.extraCos?.(id, u); if (x) return x;
  if (it.type === "frame") return avatar({ ...u, cos: { frame: id } }, 64);
  if (it.type === "title") return `<span class="ptitle" data-r="${it.r}" data-t="${id}" style="--rc:${RAR[it.r][1]}">${esc(it.name)}</span>`;
  if (it.type === "banner") return `<i class="ic-banner big bn-${id}">${window.bannerArt?.(id, true) || ""}</i>`;
  return `<span class="cname" data-nc="${id}">@${esc(u.handle)}</span>`;
}

/* ---- récupérer une récompense : petite animation de butin ---- */
async function claim(id, btn) {
  if (Q.busy) return; Q.busy = true; btn && (btn.disabled = true);
  try {
    const r = await cloud.claimQuest(id), u = me();
    u.xp = (u.xp || 0) + (r.xp || 0);
    if (r.item) Q.inv[r.item] = /^(boost|super)$/.test(ITEMS[r.item]?.type) ? (Q.inv[r.item] || 0) + (r.qty || 1) : 1;
    const q = Q.list.find(x => x.id === id); if (q) q.claimed = true;
    Q.ready = new Set(claimable().map(x => x.id)); qBadges();
    showLoot(r); renderQuests();
  } catch (e) { toast(questErr(e)); btn && (btn.disabled = false); loadQuests(true); }
  finally { Q.busy = false; }
}
function questErr(e) {
  const m = String(e?.message || e);
  if (m.includes("already_claimed")) return "Déjà récupéré";
  if (m.includes("quest_not_done")) return "Cet objectif n'est pas encore terminé";
  if (m.includes("no_boost")) return "Tu n'as plus ce boost";
  if (m.includes("not_your_clip")) return "Tu ne peux booster que tes propres clips";
  return errMsg(e);
}
function showLoot(r) {
  const it = r.item && ITEMS[r.item], rc = it ? RAR[it.r][1] : "#f4f4f5", before = levelOf((me().xp || 0) - (r.xp || 0)).lv, after = levelOf(me().xp).lv;
  $("#lootBody").innerHTML = `<div class="loot-card" style="--rc:${rc}">
      <span class="loot-rar">${it ? RAR[it.r][0] : "Récompense"}</span>
      ${it && it.type !== "boost" ? profPreview(r.item) : `<span class="loot-ic">${it ? boostIc(it.r) : icon("target")}</span>`}
      <h2>${it ? esc(it.name) : `+${r.xp} XP`}</h2>
      <p class="sub">${it ? (it.desc || (typeof TYPE_DESC !== "undefined" && TYPE_DESC[it.type] ? TYPE_DESC[it.type] + " " : "") + (it.type === "super" ? "" : window.canEquip?.(it.type) === false ? "C'est débloqué !" : "Équipe-le depuis l'inventaire de ton profil.")) : "Continue comme ça !"}</p>
      ${it && r.xp ? `<span class="q-xp">+${r.xp} XP</span>` : ""}
      ${after > before ? `<span class="loot-lvl">Niveau ${after} atteint !</span>` : ""}
    </div><button class="btn primary block" data-close="loot">Super</button>`;
  open("loot"); if (r.item) window.afterPreview?.(r.item); try { navigator.vibrate?.([12, 50, 20]); } catch (e) {}
}

/* ---- aperçu : à quoi ressemble la récompense sur ton profil ---- */
function profPreview(id) {
  const u = me(), it = ITEMS[id], cos = { ...(u.cos || {}), [it.type]: id };
  if (!["frame", "title", "banner", "color"].includes(it.type)) return window.extraPreview?.(id) || "";
  const v = { ...u, cos };
  return `<div class="pv-card${cosBanner(v)}">${cosBannerVid(v)}${avatar(v, 56)}<div class="pv-who"><b${cosName(v)}>${esc(u.name)}</b><small${cosName(v)}>@${esc(u.handle)} ${lvlChip(u)}</small>${cosTitle(v)}</div></div>`;
}
/* ---- utiliser un boost : choisir un de ses clips ---- */
let boostTier = null, boostClip = null;
function openBoostPick(tier, clipId) {
  boostTier = tier; boostClip = clipId || null;
  const mine = S.clips.filter(c => c.uid === S.session).sort((a, b) => b.created - a.created);
  const tiers = ["rare", "epique", "legendaire"];
  $("#boostBody").innerHTML = `<h2>Booster un clip</h2>
    <p class="sub">Ton clip passe devant dans « Pour toi » pendant la durée du boost.</p>
    <div class="bpick">${tiers.map(t => { const n = Q.inv["boost_" + t] || 0; return `<button class="bopt${t === boostTier ? " on" : ""}" data-btier="${t}" style="--rc:${RAR[t][1]}" ${n ? "" : "disabled"}>${boostIc(t)}<b>${RAR[t][0]}</b><small>${BOOST_H[t]} h · ×${n}</small></button>`; }).join("")}</div>
    ${mine.length ? `<div class="bclips">${mine.map(c => { const b = activeBoost(c); return `<button class="bclip${c.id === boostClip ? " on" : ""}" data-bclip="${c.id}">${thumbMedia(c)}${b ? `<span class="bon" style="--rc:${RAR[b.tier][1]}">${icon("boost")}${left(Date.parse(b.ends_at) - Date.now())}</span>` : ""}</button>`; }).join("")}</div>`
      : `<p class="none">Publie d'abord un clip pour pouvoir le booster.</p>`}
    <button class="btn primary block" id="boostGo" disabled>Booster</button>`;
  updBoostGo(); open("boostpick");
}
function updBoostGo() { const b = $("#boostGo"); if (!b) return; b.disabled = !(boostTier && boostClip && (Q.inv["boost_" + boostTier] || 0) > 0); b.textContent = boostTier ? `Booster ${BOOST_H[boostTier]} h` : "Choisis un boost"; }
async function doBoost() {
  const b = $("#boostGo"); b.disabled = true;
  try {
    const ends = await cloud.useBoost(boostClip, boostTier);
    Q.inv["boost_" + boostTier]--; S.boosts.push({ clip_id: boostClip, uid: S.session, tier: boostTier, ends_at: ends });
    close("boostpick"); window.boostFX ? boostFX(boostTier, clipById(boostClip), hhmm(Date.parse(ends))) : toast(`Clip boosté jusqu'à ${hhmm(Date.parse(ends))}`);
    const c = clipById(boostClip); if (c && $(`#feed .clip[data-id="${c.id}"]`)) refreshClip(c);
    loadQuests(true); if (S.view === "quests") renderQuests();
  } catch (e) { toast(questErr(e)); b.disabled = false; }
}

/* ---- équiper / retirer un cosmétique ---- */
async function equip(type, id) {
  const u = me(), cos = { ...(u.cos || {}) };
  if (cos[type] === id) delete cos[type]; else cos[type] = id;
  const prev = u.cos; u.cos = cos; renderQuests(); if (S.view === "profile") renderProfile();
  try { const r = await cloud.equip(u.id, cos); u.cos = r.cosmetics || cos; renderQuests(); renderMe(); if (S.view === "profile") renderProfile(); window.afterEquip?.(type, id); toast(cos[type] ? `${ITEMS[id].name} équipé` : "Retiré"); }
  catch (e) { u.cos = prev; renderQuests(); if (S.view === "profile") renderProfile(); toast(errMsg(e)); }
}

/* ---- clics ---- */
document.addEventListener("click", e => {
  let t;
  if ((t = e.target.closest("[data-invt]"))) { // seul le contenu change : la barre des catégories reste où elle est, l'onglet choisi glisse au milieu
    const de = t.parentElement.querySelector(".on"), sens = de && de.compareDocumentPosition(t) & Node.DOCUMENT_POSITION_FOLLOWING ? 1 : -1, calme = matchMedia("(prefers-reduced-motion:reduce)").matches; if (de === t) return; Q.invT = t.dataset.invt;
    [...t.parentElement.children].forEach(b => { const on = b === t; b.classList.toggle("on", on); b.setAttribute("aria-selected", on); });
    const bar = t.parentElement; bar.scrollTo({ left: t.offsetLeft - bar.offsetLeft - (bar.clientWidth - t.offsetWidth) / 2, behavior: calme ? "auto" : "smooth" });
    const c = $(".inv-c"); c.innerHTML = Q.invT === "boost" ? invBoosts() : invCollection(me(), Q.invT);
    if (!calme) c.animate([{ opacity: 0, transform: `translateX(${sens * 18}px)` }, { opacity: 1, transform: "none" }], { duration: 240, easing: "cubic-bezier(.22,1,.36,1)" });
    return;
  }
  if ((t = e.target.closest("[data-qper]"))) { Q.per = t.dataset.qper; return renderQuests(); }
  if (e.target.closest("[data-qinvite]")) return inviteFriend();
  if ((t = e.target.closest("[data-claim]"))) return claim(t.dataset.claim, t);
  if ((t = e.target.closest("[data-preview]"))) return openPreview(t.dataset.preview);
  if ((t = e.target.closest("[data-useboost]"))) return openBoostPick(t.dataset.useboost);
  if ((t = e.target.closest("[data-btier]"))) { boostTier = t.dataset.btier; $$("#boostBody [data-btier]").forEach(x => x.classList.toggle("on", x === t)); return updBoostGo(); }
  if ((t = e.target.closest("[data-bclip]"))) { boostClip = t.dataset.bclip; $$("#boostBody [data-bclip]").forEach(x => x.classList.toggle("on", x === t)); return updBoostGo(); }
  if (e.target.closest("#boostGo")) return doBoost();
  if ((t = e.target.closest("[data-equip]"))) { const [type, id] = t.dataset.equip.split(":"); return equip(type, id); }
  if ((t = e.target.closest("[data-open-clip]"))) { S.back = "quests"; return openClip(t.dataset.openClip); }
  if ((t = e.target.closest("[data-boost]"))) {
    e.stopPropagation(); const id = t.closest(".clip")?.dataset.id;
    if (!cloud) return toast("Disponible quand Klutchy est relié au serveur");
    const best = ["legendaire", "epique", "rare"].find(x => (Q.inv["boost_" + x] || 0) > 0) || null;
    return openBoostPick(best, id);
  }
});

INTROS.quests = ["target", "Objectifs", "Joue, récupère, personnalise ton profil.", ["<b>Pass</b> : chaque palier donne une récompense, gratuitement.", "<b>Missions</b> : quelques défis par jour et par semaine, qui font avancer le pass.", "<b>Collection</b> : touche une bannière ou un cadre pour voir comment l'avoir."]];
/* ================= branchement sur la navigation de l'app ================= */
window.Quests = {
  render(v) { if (v === "quests") { renderQuests(); loadQuests(true); Intro.maybe("quests"); } },
  load: loadQuests, poke, pokeLater, levelOf, ITEMS, RAR,
};
