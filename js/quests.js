/* Klutchy — Objectifs, niveau (XP), inventaire : boosts de clips et cosmétiques de profil.
   Script classique chargé après app.js et social.js : utilise leurs outils ($, esc, S, cloud, setView…).
   Les récompenses sont données par la base (supabase/04-objectifs-boosts-cosmetiques.sql), jamais par l'appli. */
"use strict";

const RAR = { rare: ["Rare", "#5ab0ff"], epique: ["Épique", "#a970ff"], legendaire: ["Légendaire", "#ff8a2a"] };
const BOOST_H = { rare: 1, epique: 6, legendaire: 24 };
const ITEMS = {
  boost_rare: { type: "boost", r: "rare", name: "Boost rare", desc: "Ton clip remonte dans « Pour toi » pendant 1 h" },
  boost_epique: { type: "boost", r: "epique", name: "Boost épique", desc: "Ton clip remonte dans « Pour toi » pendant 6 h" },
  boost_legendaire: { type: "boost", r: "legendaire", name: "Boost légendaire", desc: "Ton clip remonte dans « Pour toi » pendant 24 h" },
  f_neon: { type: "frame", r: "rare", name: "Cadre Néon" },
  f_pixel: { type: "frame", r: "rare", name: "Cadre Pixel" },
  f_prism: { type: "frame", r: "epique", name: "Cadre Prisme" },
  f_legend: { type: "frame", r: "legendaire", name: "Cadre Légende" },
  t_rookie: { type: "title", r: "rare", name: "Rookie" },
  t_squad: { type: "title", r: "rare", name: "Squad" },
  t_booster: { type: "title", r: "rare", name: "Booster" },
  t_bavard: { type: "title", r: "rare", name: "Grande gueule" },
  t_polyvalent: { type: "title", r: "rare", name: "Touche-à-tout" },
  t_hype: { type: "title", r: "epique", name: "Hype Machine" },
  t_viral: { type: "title", r: "epique", name: "Viral" },
  t_legende: { type: "title", r: "legendaire", name: "Légende vivante" },
  b_grid: { type: "banner", r: "rare", name: "Bannière Grille" },
  b_scan: { type: "banner", r: "epique", name: "Bannière Scanlines" },
  b_carbon: { type: "banner", r: "epique", name: "Bannière Carbone" },
  b_topo: { type: "banner", r: "legendaire", name: "Bannière Topo" },
  n_ice: { type: "color", r: "rare", name: "Pseudo Glacier" },
  n_violet: { type: "color", r: "epique", name: "Pseudo Améthyste" },
  n_sunset: { type: "color", r: "legendaire", name: "Pseudo Braise" },
};
const COS_TYPES = [["frame", "Cadres d'avatar"], ["title", "Titres"], ["banner", "Bannières de profil"], ["color", "Couleurs de pseudo"]];
const NAME_COLORS = { n_ice: "#8fd0ff", n_violet: "#b48cff", n_sunset: "#ff9a4a" };

/* ---- niveau : il faut 100 XP pour le niveau 2, puis 50 de plus à chaque niveau ---- */
function levelOf(xp = 0) { let lv = 1, need = 100, left = xp; while (left >= need) { left -= need; lv++; need += 50; } return { lv, cur: left, need }; }

/* ---- petits rendus réutilisés par le reste de l'appli (profil, fil, commentaires) ---- */
window.cosFrame = u => u?.cos?.frame && ITEMS[u.cos.frame] ? " fr-" + u.cos.frame : "";
window.cosName = u => u?.cos?.color && NAME_COLORS[u.cos.color] ? ` style="color:${NAME_COLORS[u.cos.color]}"` : "";
window.cosTitle = u => { const t = u?.cos?.title && ITEMS[u.cos.title]; return t ? `<span class="ptitle" style="--rc:${RAR[t.r][1]}">${esc(t.name)}</span>` : ""; };
window.cosBanner = u => u?.cos?.banner && ITEMS[u.cos.banner] ? " bn-" + u.cos.banner : "";
window.lvlChip = u => cloud && u && u.id !== "gone" && !u.demo ? `<span class="lvl" title="${u.xp || 0} XP">Niv. ${levelOf(u.xp).lv}</span>` : "";

/* ---- boosts actifs : utilisés par le classement « Pour toi » ---- */
S.boosts = [];
window.activeBoost = c => { const now = Date.now(); let best = null; for (const b of S.boosts) if (b.clip_id === c.id && Date.parse(b.ends_at) > now && (!best || Date.parse(b.ends_at) > Date.parse(best.ends_at))) best = b; return best; };
window.boostScore = c => { const b = activeBoost(c); return b ? { rare: 5, epique: 7, legendaire: 9 }[b.tier] || 0 : 0; };
const left = ms => { const m = Math.max(0, Math.round(ms / 60000)); return m >= 60 ? `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")}` : `${m} min`; };

const Q = { list: [], inv: {}, loaded: false, tab: "quests", ready: null, busy: false };
const claimable = () => Q.list.filter(q => !q.claimed && q.progress >= q.goal);

async function loadQuests(silent) {
  if (!cloud || !me()) return;
  try {
    const [d, boosts] = await Promise.all([cloud.quests(), cloud.boosts()]);
    Q.list = d.list; Q.inv = d.inv; S.boosts = boosts;
    const now = new Set(claimable().map(q => q.id));
    if (Q.ready && !silent) for (const id of now) if (!Q.ready.has(id)) { const q = Q.list.find(x => x.id === id); toast(`Objectif terminé : ${q.label}`); try { navigator.vibrate?.([10, 40, 10]); } catch (e) {} break; }
    Q.ready = now; Q.loaded = true;
    qBadges();
    if (S.view === "quests") renderQuests();
  } catch (e) { console.warn(e); if (/quests|my_quests|42P01|PGRST/.test(e?.message || "")) Q.missing = true; if (S.view === "quests") renderQuests(); }
}
const poke = () => { clearTimeout(poke.t); poke.t = setTimeout(() => loadQuests(), 1800); };
function qBadges() { const n = claimable().length; $$('[data-badge="quests"]').forEach(b => b.textContent = n || ""); }

/* ================= écran Objectifs ================= */
const resetIn = p => {
  const d = new Date(), paris = new Date(d.toLocaleString("en-US", { timeZone: "Europe/Paris" })), end = new Date(paris);
  if (p === "day") end.setHours(24, 0, 0, 0); else { end.setHours(24, 0, 0, 0); end.setDate(end.getDate() + ((8 - end.getDay()) % 7)); }
  return left(end - paris);
};
const rewardHTML = q => `<span class="q-xp">+${q.xp} XP</span>${q.item && ITEMS[q.item] ? `<span class="q-item" style="--rc:${RAR[ITEMS[q.item].r][1]}">${itemIcon(q.item)}${esc(ITEMS[q.item].name)}</span>` : ""}`;
function itemIcon(id) {
  const it = ITEMS[id]; if (!it) return "";
  if (it.type === "boost") return icon("rocket");
  if (it.type === "frame") return `<i class="ic-frame fr-${id}"></i>`;
  if (it.type === "title") return icon("tag");
  if (it.type === "banner") return `<i class="ic-banner bn-${id}"></i>`;
  return `<i class="ic-color" style="background:${NAME_COLORS[id]}"></i>`;
}
function questHTML(q) {
  const done = q.progress >= q.goal, pct = Math.round(Math.min(1, q.progress / q.goal) * 100);
  return `<div class="quest${q.claimed ? " claimed" : done ? " done" : ""}">
    <div class="q-main"><div class="q-top"><b>${esc(q.label)}</b><span class="q-diff" title="Difficulté">${[1, 2, 3, 4].map(i => `<i class="${i <= q.diff ? "on" : ""}"></i>`).join("")}</span></div>
      <div class="q-bar"><i style="width:${pct}%"></i></div>
      <div class="q-foot"><small>${fmt(Math.min(q.progress, q.goal))} / ${fmt(q.goal)}</small><span class="q-rew">${rewardHTML(q)}</span></div></div>
    ${q.claimed ? `<span class="q-ok" aria-label="Récupéré">✓</span>` : `<button class="btn ${done ? "primary" : "sec"} sm" data-claim="${q.id}" ${done ? "" : "disabled"}>${done ? "Récupérer" : "En cours"}</button>`}
  </div>`;
}
function renderQuests() {
  const el = $("#p-quests"), u = me(); if (!el || !u) return;
  if (!cloud) { el.innerHTML = `<div class="empty"><h2>Connexion requise</h2><p>Les objectifs fonctionnent quand Klutchy est relié au serveur.</p></div>`; return; }
  if (Q.missing) { el.innerHTML = `<div class="empty"><h2>Mise à jour du serveur nécessaire</h2><p>Lance le fichier <b>supabase/04-objectifs-boosts-cosmetiques.sql</b> sur la base Supabase.</p></div>`; return; }
  const L = levelOf(u.xp), n = claimable().length;
  const tabs = [["quests", "Objectifs" + (n ? ` · ${n}` : "")], ["inv", "Inventaire"], ["style", "Style"]];
  let body = "";
  if (!Q.loaded) body = `<div class="q-load"><span class="loader"></span></div>`;
  else if (Q.tab === "quests") {
    const sec = (title, sub, list) => list.length ? `<div class="q-sec"><h4>${title}<small>${sub}</small></h4>${list.map(questHTML).join("")}</div>` : "";
    const order = l => l.slice().sort((a, b) => (a.claimed - b.claimed) || ((b.progress >= b.goal) - (a.progress >= a.goal)) || a.sort - b.sort);
    const day = Q.list.filter(q => q.period === "day"), week = Q.list.filter(q => q.period === "week"), once = Q.list.filter(q => q.period === "once");
    const cats = [...new Set(once.map(q => q.cat))];
    body = sec("Du jour", `Nouveaux dans ${resetIn("day")}`, order(day)) + sec("De la semaine", `Nouveaux dans ${resetIn("week")}`, order(week))
      + cats.map(c => { const l = once.filter(q => q.cat === c); return sec(`Carrière · ${esc(c)}`, `${l.filter(q => q.claimed).length} / ${l.length}`, order(l)); }).join("");
  } else if (Q.tab === "inv") {
    const mine = S.clips.filter(c => c.uid === S.session), act = mine.map(c => [c, activeBoost(c)]).filter(x => x[1]);
    body = `<div class="q-sec"><h4>Boosts<small>Un clip boosté est bien mieux placé dans « Pour toi »</small></h4><div class="boosts">${["rare", "epique", "legendaire"].map(t => {
      const k = "boost_" + t, n = Q.inv[k] || 0;
      return `<div class="bcard" style="--rc:${RAR[t][1]}"><span class="bic">${icon("rocket")}</span><b>${RAR[t][0]}</b><small>${BOOST_H[t]} h de boost</small><span class="bqty">×${n}</span><button class="btn sm ${n ? "primary" : "sec"}" data-useboost="${t}" ${n ? "" : "disabled"}>Utiliser</button></div>`;
    }).join("")}</div>
    ${act.length ? `<h4 style="margin-top:18px">En cours</h4>${act.map(([c, b]) => `<button class="bact" data-open-clip="${c.id}" style="--rc:${RAR[b.tier][1]}"><span class="bthumb">${thumbMedia(c)}</span><span><b>${esc(c.cap || gameById(c.game).name)}</b><small>Boost ${RAR[b.tier][0].toLowerCase()} · encore ${left(Date.parse(b.ends_at) - Date.now())}</small></span>${icon("rocket")}</button>`).join("")}` : ""}
    <p class="note" style="margin-top:14px">Gagne des boosts en terminant les objectifs du jour et de la semaine. Le boost s'ajoute au temps restant si le clip est déjà boosté.</p></div>`;
  } else {
    body = COS_TYPES.map(([type, title]) => {
      const items = Object.entries(ITEMS).filter(([, it]) => it.type === type);
      return `<div class="q-sec"><h4>${title}</h4><div class="cos-grid">${items.map(([id, it]) => {
        const own = (Q.inv[id] || 0) > 0, on = u.cos?.[type] === id, q = Q.list.find(x => x.item === id);
        return `<button class="cos${own ? "" : " locked"}${on ? " on" : ""}" style="--rc:${RAR[it.r][1]}" ${own ? `data-equip="${type}:${id}"` : ""}>
          <span class="cos-prev">${cosPreview(id, u)}</span><b>${esc(it.name)}</b><small>${own ? on ? "Équipé" : RAR[it.r][0] : q ? esc(q.label) : "Bientôt"}</small></button>`;
      }).join("")}</div></div>`;
    }).join("") + `<p class="note">Les cosmétiques se débloquent avec les objectifs de carrière. Touche un objet débloqué pour l'équiper ou le retirer.</p>`;
  }
  el.innerHTML = `
    <div class="q-hero${cosBanner(u)}">
      ${avatar(u, 64)}
      <div class="q-who"><h2${cosName(u)}>${esc(u.name)}${vb(u)}</h2>${cosTitle(u)}
        <div class="q-lvl"><b>Niveau ${L.lv}</b><div class="q-xpbar"><i style="width:${Math.round(L.cur / L.need * 100)}%"></i></div><small>${L.cur} / ${L.need} XP</small></div></div>
    </div>
    <div class="ptabs q-tabs">${tabs.map(([k, l]) => `<button data-qtab="${k}" class="${Q.tab === k ? "on" : ""}">${l}</button>`).join("")}</div>
    ${body}`;
}
function cosPreview(id, u) {
  const it = ITEMS[id];
  if (it.type === "frame") return avatar({ ...u, cos: { frame: id } }, 40);
  if (it.type === "title") return `<span class="ptitle" style="--rc:${RAR[it.r][1]}">${esc(it.name)}</span>`;
  if (it.type === "banner") return `<i class="ic-banner big bn-${id}"></i>`;
  return `<span class="cname" style="color:${NAME_COLORS[id]}">@${esc(u.handle)}</span>`;
}

/* ---- récupérer une récompense : petite animation de butin ---- */
async function claim(id, btn) {
  if (Q.busy) return; Q.busy = true; btn && (btn.disabled = true);
  try {
    const r = await cloud.claimQuest(id), u = me();
    u.xp = (u.xp || 0) + (r.xp || 0);
    if (r.item) Q.inv[r.item] = ITEMS[r.item]?.type === "boost" ? (Q.inv[r.item] || 0) + (r.qty || 1) : 1;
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
      <span class="loot-ic">${it ? (it.type === "boost" ? icon("rocket") : cosPreview(r.item, me())) : icon("target")}</span>
      <h2>${it ? esc(it.name) : `+${r.xp} XP`}</h2>
      <p class="sub">${it ? (it.desc || "Nouveau cosmétique débloqué : équipe-le dans l'onglet Style.") : "Continue comme ça !"}</p>
      ${it ? `<span class="q-xp">+${r.xp} XP</span>` : ""}
      ${after > before ? `<span class="loot-lvl">Niveau ${after} atteint !</span>` : ""}
    </div><button class="btn primary block" data-close="loot">Super</button>`;
  open("loot"); try { navigator.vibrate?.([12, 50, 20]); } catch (e) {}
}

/* ---- utiliser un boost : choisir un de ses clips ---- */
let boostTier = null, boostClip = null;
function openBoostPick(tier, clipId) {
  boostTier = tier; boostClip = clipId || null;
  const mine = S.clips.filter(c => c.uid === S.session).sort((a, b) => b.created - a.created);
  const tiers = ["rare", "epique", "legendaire"];
  $("#boostBody").innerHTML = `<h2>Booster un clip</h2>
    <p class="sub">Ton clip passe devant dans « Pour toi » pendant la durée du boost.</p>
    <div class="bpick">${tiers.map(t => { const n = Q.inv["boost_" + t] || 0; return `<button class="bopt${t === boostTier ? " on" : ""}" data-btier="${t}" style="--rc:${RAR[t][1]}" ${n ? "" : "disabled"}>${icon("rocket")}<b>${RAR[t][0]}</b><small>${BOOST_H[t]} h · ×${n}</small></button>`; }).join("")}</div>
    ${mine.length ? `<div class="bclips">${mine.map(c => { const b = activeBoost(c); return `<button class="bclip${c.id === boostClip ? " on" : ""}" data-bclip="${c.id}">${thumbMedia(c)}${b ? `<span class="bon" style="--rc:${RAR[b.tier][1]}">${icon("rocket")}${left(Date.parse(b.ends_at) - Date.now())}</span>` : ""}</button>`; }).join("")}</div>`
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
    close("boostpick"); toast(`Clip boosté jusqu'à ${hhmm(Date.parse(ends))}`);
    const c = clipById(boostClip); if (c && $(`#feed .clip[data-id="${c.id}"]`)) refreshClip(c);
    loadQuests(true); if (S.view === "quests") renderQuests();
  } catch (e) { toast(questErr(e)); b.disabled = false; }
}

/* ---- équiper / retirer un cosmétique ---- */
async function equip(type, id) {
  const u = me(), cos = { ...(u.cos || {}) };
  if (cos[type] === id) delete cos[type]; else cos[type] = id;
  const prev = u.cos; u.cos = cos; renderQuests();
  try { const r = await cloud.equip(u.id, cos); u.cos = r.cosmetics || cos; renderQuests(); renderMe(); toast(cos[type] ? `${ITEMS[id].name} équipé` : "Retiré"); }
  catch (e) { u.cos = prev; renderQuests(); toast(errMsg(e)); }
}

/* ---- clics ---- */
document.addEventListener("click", e => {
  let t;
  if ((t = e.target.closest("[data-qtab]"))) { Q.tab = t.dataset.qtab; return renderQuests(); }
  if ((t = e.target.closest("[data-claim]"))) return claim(t.dataset.claim, t);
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

INTROS.quests = ["target", "Objectifs", "Des défis qui rapportent des récompenses.", ["Termine les objectifs du jour et de la semaine pour gagner de l'XP et des <b>boosts</b>.", "Un boost fait remonter ton clip dans « Pour toi » : rare 1 h, épique 6 h, légendaire 24 h.", "Les objectifs de carrière débloquent des cosmétiques pour rendre ton profil unique."]];
/* ================= branchement sur la navigation de l'app ================= */
window.Quests = {
  render(v) { if (v === "quests") { renderQuests(); loadQuests(true); Intro.maybe("quests"); } },
  load: loadQuests, poke, levelOf, ITEMS, RAR,
};
