/* Klutchy — prototype. Everything is stored on this device:
   accounts, follows, notifications and messages in localStorage, video files in IndexedDB.
   A real launch needs a server for these; the data shapes below are the ones it would store. */
"use strict";

/* ================= utils ================= */
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s ?? "").replace(/[&<>"]/g, m => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[m]));
/* Champs que n'importe quel compte peut écrire en base (photo, couverture, identifiant de jeu, tenue) : vérifiés avant d'être
   affichés, sinon une fausse adresse pourrait glisser du code dans la page des autres. */
const safeUrl = u => typeof u === "string" && /^https:\/\/[^\s"'<>\\`]+$/.test(u) ? u : "";
const safeId = s => String(s ?? "").replace(/[^\w.:-]/g, "");
const safeCos = v => typeof v === "string" ? (/^[\w.:-]{0,80}$/.test(v) ? v : "") : Array.isArray(v) ? v.map(safeCos) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [safeId(k), safeCos(x)])) : v;
const fmt = n => n >= 1e6 ? (n / 1e6).toFixed(1).replace(".0", "") + " M" : n >= 1e3 ? (n / 1e3).toFixed(n >= 1e4 ? 0 : 1).replace(".0", "") + " k" : String(n);
const hash = s => [...String(s)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
const norm = s => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const icon = n => `<svg><use href="#i-${n}"/></svg>`;
const newId = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const uuid = () => crypto.randomUUID ? crypto.randomUUID() : "10000000-1000-4000-8000-100000000000".replace(/[018]/g, c => (c ^ Math.random() * 16 >> c / 4).toString(16));

/* ================= server (Supabase) ================= */
const CFG = window.RESPAWN_CONFIG || {};
const CLOUD = !!(CFG.supabaseUrl && CFG.supabaseAnonKey);
let cloud = null;
function errMsg(e) {
  const m = String(e?.message || e || "");
  if (m.includes("reports_once")) return "Tu as déjà signalé ce contenu, on s'en occupe";
  if (m.includes("texte_interdit")) return "Ce texte contient des mots interdits par les règles de Klutchy";
  if (m.includes("trop_programmes")) return "Tu as déjà 5 clips programmés. Attends qu'un sorte";
  if (m.includes("trop_loin")) return "Choisis une date dans les 30 jours";
  if (m.includes("pas_debloque")) return "Cette fonction se débloque dans les objectifs";
  if (m.includes("trop_vite")) return "Tu vas trop vite. Réessaie dans une minute";
  if (m.includes("limite_jour")) return "Tu as atteint la limite du jour. Reviens demain";
  if (/^(Tu envoies trop|Tu as atteint la limite|Klutchy a reçu|Cette vidéo|Cette image|Ce fichier|Image trop|L'envoi est)/.test(m)) return m; // refus du relais des vidéos, déjà en clair
  if (m.includes("captcha")) return "La vérification anti-robot n'a pas marché, réessaie";
  if (m.includes("compte_suspendu")) return "Ton compte est suspendu : tu ne peux plus publier";
  if (m.includes("bloque")) return "Impossible : l'un de vous a bloqué l'autre";
  if (m.includes("trop_jeune")) return "Il faut avoir au moins 13 ans pour utiliser Klutchy";
  if (m.includes("accord_parent")) return "Avant 15 ans, il faut l'accord d'un parent";
  if (m.includes("contenu_introuvable")) return "Ce contenu n'existe plus";
  if (m.includes("pas_soi_meme")) return "Tu ne peux pas te signaler toi-même";
  if (m.includes("reserve_moderateurs")) return "Réservé aux modérateurs";
  if (m.includes("defi_deja")) return "Tu as déjà un clip dans le défi du jour";
  if (m.includes("defi_")) return "Ce défi est terminé";
  if (m.includes("hype_limit")) return plusDeHype();
  if (m.includes("own_clip")) return "Tu ne peux pas hyper ton propre clip";
  if (m.includes("profiles_handle_key") || m.includes("duplicate key")) return "Ce nom d'utilisateur est déjà pris";
  if (m.includes("Invalid login")) return "Email ou mot de passe incorrect";
  if (m.includes("already registered")) return "Un compte existe déjà avec cet email";
  if (m.includes("Password should")) return "Mot de passe trop court (8 caractères minimum)";
  if (m.includes("Email not confirmed")) return "Confirme ton email avant de te connecter";
  if (m.includes("exceeded the maximum") || m.includes("too large")) return "Fichier trop lourd (50 Mo maximum)";
  if (m.includes("Failed to fetch") || m.includes("NetworkError")) return "Pas de connexion, réessaie";
  return "Ça n'a pas marché, réessaie";
}
// Optimistic write: the screen already changed; if the server refuses, undo and say why.
function remote(p, undo) { if (!cloud || !p) return; Promise.resolve(p).catch(e => { console.warn(e); undo && undo(); toast(errMsg(e)); afterSync(); }); }
const DAY = 864e5;
// [adresse, empreinte] : si le fichier du CDN n'est plus exactement celui-là, le navigateur refuse de l'exécuter
const loadScript = ([src, integrity]) => new Promise((ok, ko) => { const s = document.createElement("script"); if (integrity) { s.integrity = integrity; s.crossOrigin = "anonymous"; } s.src = src; s.async = true; s.onload = ok; s.onerror = ko; document.head.appendChild(s); });
const SUPABASE_JS = ["https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.58.0/dist/umd/supabase.js", "sha384-KX6Y/AMIv9qA8TLCDul2JatZWeyrJVgj3Xu/0r30Nr05xO8md1+wHAgtdsRV9LoE"];
const HLS_JS = ["https://cdn.jsdelivr.net/npm/hls.js@1.5.17/dist/hls.min.js", "sha384-9v3HcdYrO3D+OPDTjZ40RXocgE4GtXVCd3/mCS62JsM93JXgI1afJVuwjFvsu6ni"];
const QR_JS = ["https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.js", "sha384-8FWZA6BGMXhsfO+BLtrJK0We6gg5o1JyO8xQm6peWDEUs17ACA5ziE/NIAkl9z2k"];
function ago(ts) { const s = (Date.now() - ts) / 1000; if (s < 60) return "à l'instant"; if (s < 3600) return Math.floor(s / 60) + " min"; if (s < 86400) return Math.floor(s / 3600) + " h"; if (s < 604800) return Math.floor(s / 86400) + " j"; return new Date(ts).toLocaleDateString("fr-FR", { day: "numeric", month: "short" }); }
const hhmm = ts => new Date(ts).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
function toast(t) { const el = $("#toast"); el.textContent = t; el.classList.add("show"); clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove("show"), 2200); }
function cropImage(file, W, H) {
  return new Promise((res, rej) => {
    if (!file || !file.type.startsWith("image/")) return rej();
    const img = new Image();
    img.onload = () => { const cv = document.createElement("canvas"); cv.width = W; cv.height = H; const x = cv.getContext("2d");
      const s = Math.max(W / img.width, H / img.height), w = img.width * s, h = img.height * s; x.drawImage(img, (W - w) / 2, (H - h) / 2, w, h);
      URL.revokeObjectURL(img.src); res(cv.toDataURL("image/jpeg", .85)); };
    img.onerror = rej; img.src = URL.createObjectURL(file);
  });
}

/* ================= storage ================= */
const store = {
  get(k, d) { try { const v = localStorage.getItem("rsp." + k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem("rsp." + k, JSON.stringify(v)); return true; } catch (e) { toast("Stockage plein sur cet appareil"); return false; } },
};
const db = (() => {
  let p = null;
  const open = () => p || (p = new Promise((res, rej) => { try { const r = indexedDB.open("respawn-v2", 1); r.onupgradeneeded = () => r.result.createObjectStore("clips", { keyPath: "id" }); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); } catch (e) { rej(e); } }));
  const run = (mode, fn) => open().then(d => new Promise((res, rej) => { const tx = d.transaction("clips", mode), q = fn(tx.objectStore("clips")); tx.oncomplete = () => res(q && q.result); tx.onerror = () => rej(tx.error); }));
  return { all: () => run("readonly", s => s.getAll()).catch(() => []), put: c => run("readwrite", s => s.put(c)).catch(() => {}), del: id => run("readwrite", s => s.delete(id)).catch(() => {}) };
})();
const persistClip = c => { if (c.demo) return DEMO.save(c); if (cloud) return; const { src, ...rec } = c; db.put(rec); };
const thumbMedia = c => c.poster ? `<img src="${c.poster}" alt="" loading="lazy" style="width:100%;height:100%;object-fit:cover">` : c.demo ? `<img src="${c.poster}" alt="" loading="lazy" style="width:100%;height:100%;object-fit:cover">` : `<video src="${c.src}#t=0.5" muted preload="metadata"></video>`;
const likeCount = c => (c.likesBase || 0) + (c.likes || []).length;
const cmCount = c => c.nc ?? (c.cm || []).length; // les commentaires ne sont chargés qu'à l'ouverture : avant, on n'a que leur nombre

/* ================= catalogue ================= */
let CATALOG = []; // filled at boot from assets/games.json (≈1000 games, each with a cover)
const CATS = [
  { id: "clutch", name: "Clutch" }, { id: "funny", name: "Drôle" }, { id: "tips", name: "Astuce" },
  { id: "fail", name: "Fail" }, { id: "speed", name: "Speedrun" }, { id: "skill", name: "Technique" },
];
const PLATFORMS = [
  { k: "psn", label: "PSN", c: "#0070d1", ph: "ID en ligne PSN" },
  { k: "xbox", label: "XBOX", c: "#107c10", ph: "Gamertag" },
  { k: "steam", label: "STEAM", c: "#2a475e", ph: "Pseudo Steam" },
  { k: "switch", label: "SWITCH", c: "#e60012", ph: "SW-0000-0000-0000" },
  { k: "epic", label: "EPIC", c: "#3a3a3a", ph: "Pseudo Epic" },
  { k: "riot", label: "RIOT", c: "#d13639", ph: "Pseudo#TAG" },
  { k: "discord", label: "DISCORD", c: "#5865f2", ph: "Pseudo Discord" },
];

/* ================= state ================= */
const S = {
  users: store.get("users", []),
  session: store.get("session", null),
  follows: store.get("follows", []),          // {from,to,at}
  notifs: store.get("notifs", []),            // {id,to,from,type,clipId,cmId,text,at,read}
  convos: store.get("convos", []),            // {id,group,name,members,msgs:[{id,u,t,at,clipId,sys}],read:{uid:ts},last}
  games: store.get("games", []),              // games created by players
  taste: store.get("taste", {}),              // uid -> {games:{},cats:{}}
  saved: store.get("saved", {}),              // uid -> [clipId]
  clips: [],
  view: "feed", prev: "feed",
  filter: null, ex: { games: [], cats: [] }, single: null,
  profileUid: null, profileTab: "clips",
  convId: null, actFilter: "all",
  muted: true,
};
// In cloud mode the server is the source of truth: only the per-device taste is kept locally.
const local = (k, v) => cloud ? true : store.set(k, v);
const save = {
  users: () => local("users", S.users.filter(u => !u.demo)), follows: () => local("follows", S.follows), notifs: () => local("notifs", S.notifs),
  convos: () => local("convos", S.convos), games: () => local("games", S.games), taste: () => store.set("taste", S.taste), saved: () => local("saved", S.saved),
};
const me = () => S.users.find(u => u.id === S.session) || null;
const GONE = { id: "gone", name: "Compte supprimé", handle: "supprime", tags: {} };
/* L'appli ne connaît que les joueurs qu'elle affiche. Un joueur demandé et pas encore chargé rend une fiche d'attente : son profil
   est cherché (tous ceux d'un même affichage d'un coup), puis l'écran se redessine. Mieux vaut l'avoir demandé avant, avec needUser. */
const UUID = /^[0-9a-f]{8}-[0-9a-f-]{27}$/, ABSENT = new Map(), MANQUE = new Set(); let manqueT = null; // ABSENT : comptes supprimés, à ne pas redemander
const absent = id => (ABSENT.get(id) || 0) > Date.now();
const userById = id => S.users.find(u => u.id === id) || (cloud?.joueurs && UUID.test(id || "") && !absent(id) ? attente(id) : GONE);
function attente(id) {
  MANQUE.add(id); manqueT ||= setTimeout(() => { manqueT = null; const l = [...MANQUE]; MANQUE.clear(); needUser(...l).then(repeindre); }, 30);
  return { id, name: "…", handle: "…", tags: {}, attente: true };
}
const allGames = () => S.games.length ? [...S.games, ...CATALOG] : CATALOG;
const GAME_IDX = new Map();
const gameById = id => GAME_IDX.get(id) || S.games.find(g => g.id === id) || { id, name: "Jeu", genre: "" };
const catById = id => CATS.find(c => c.id === id) || { name: id };
const clipById = id => S.clips.find(c => c.id == id);
const allFollows = () => DEMO.follows.length ? S.follows.concat(DEMO.follows, DEMO.myFollows()) : S.follows;
const isFollowing = (a, b) => allFollows().some(f => f.from === a && f.to === b);
// abonnés (a) et abonnements (s) : des nombres donnés par la base, demandés quand on les affiche (compter). undefined : pas encore reçu
const NB = new Map();
const followers = uid => cloud && !isDemo(uid) ? NB.get(uid)?.a : allFollows().filter(f => f.to === uid).length;
const followingCount = uid => cloud && !isDemo(uid) ? NB.get(uid)?.s : allFollows().filter(f => f.from === uid).length;
const parAbonnes = (a, b) => (followers(b.id) || 0) - (followers(a.id) || 0);
const nbTxt = n => n === undefined ? "–" : fmt(n);
function compter(...ids) {
  const l = ids.filter(id => UUID.test(id || "") && !(Date.now() - NB.get(id)?.at < 6e4)); if (!l.length || !cloud?.compte) return Promise.resolve();
  return Promise.resolve(cloud.compte(l)).then(rows => rows.forEach(r => NB.set(r.id, { a: r.abonnes, s: r.suivis, at: Date.now() }))).catch(e => console.warn(e));
}
const bougeNb = (id, k, d) => { const n = NB.get(id); if (n && n[k] !== undefined) n[k] = Math.max(0, n[k] + d); };
const isDemo = id => !!userById(id).demo;
const vb = u => u?.verified ? `<svg class="vbadge" viewBox="0 0 24 24" aria-label="Compte certifié"><path d="M12 1.8l2.5 1.9 3.1-.2 1 3 2.6 1.8-1 3 1 3-2.6 1.8-1 3-3.1-.2-2.5 1.9-2.5-1.9-3.1.2-1-3-2.6-1.8 1-3-1-3 2.6-1.8 1-3 3.1.2z"/><path d="M8 12.4l2.7 2.7L16.3 9.4" fill="none" stroke="#0b0b0d" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/></svg>` : "";
const mySaved = () => new Set(S.saved[S.session] || []);
const myTaste = () => { const t = (S.taste[S.session] ||= { games: {}, cats: {} }); t.tags ||= {}; return t; };


/* ================= starter content =================
   Starter accounts post short vertical clips (with their original sound) cut from official gameplay footage,
   hosted with the site (assets/clips) so they start at once.
   About half are there on first launch, the rest appear one by one over ~10 days.
   Counters start at zero: only real interactions count. They stay on this device.
   Turn off with demo:false in js/config.js. */
const isDemoId = id => typeof id === "string" && id.startsWith("d_");
const DEMO = {
  on: CFG.demo !== false,
  users: [], follows: [], pending: [], visible: [],
  state: store.get("demoState", {}),
  myF: store.get("demoFollows", []),
  myFollows() { return this.myF; },
  follow(uid, on) {
    this.myF = this.myF.filter(f => !(f.from === S.session && f.to === uid));
    if (on) this.myF.push({ from: S.session, to: uid, at: Date.now() });
    store.set("demoFollows", this.myF);
  },
  save(c) {
    this.state[c.id] = { likes: c.likes.filter(u => !isDemoId(u)), hypes: c.hypes.filter(h => !isDemoId(h.u)), cm: c.cm.filter(m => !isDemoId(m.u)),
      cmLikes: Object.fromEntries(c.cm.filter(m => (m.likes || []).length).map(m => [m.id, m.likes])) };
    store.set("demoState", this.state);
  },
  async load() {
    if (!this.on) return [];
    let d; try { d = await (await fetch("assets/demo.json")).json(); } catch (e) { return []; }
    let epoch = store.get("clipEpoch", 0); if (!epoch) { epoch = Date.now(); store.set("clipEpoch", epoch); }
    const now = Date.now();
    this.users = d.users.map(u => ({ ...u, avatar: "", created: epoch - 30 * DAY }));
    this.follows = d.follows.map(([from, to]) => ({ from, to, at: epoch - 20 * DAY, demo: true }));
    const all = d.clips.map(x => {
      const created = epoch + x.offsetH * 36e5, st = this.state[x.id] || {};
      const cm = (st.cm || []).slice();
      cm.forEach(m => { if (st.cmLikes?.[m.id]) m.likes = st.cmLikes[m.id]; });
      return { id: x.id, uid: x.uid, game: x.game, cat: x.cat, cap: x.cap, demo: true, src: `assets/clips/${x.f}.mp4`, poster: `assets/clips/${x.f}.jpg`, created,
        likes: st.likes || [], cm: cm.sort((a, b) => b.at - a.at), hypes: st.hypes || [] };
    });
    this.pending = all.filter(c => c.created > now).sort((a, b) => a.created - b.created);
    this.visible = all.filter(c => c.created <= now);
    return this.visible;
  },
  release() { const now = Date.now(), out = []; while (this.pending.length && this.pending[0].created <= now) out.push(this.pending.shift()); this.visible.push(...out); return out; },
};
// new demo clips show up while the app is open: a small pill at the top of the feed
setInterval(() => {
  if (!me()) return; const out = DEMO.release(); if (!out.length) return;
  S.clips.push(...out);
  if (["feed", "following"].includes(S.view)) { const pill = $("#newPill"); pill.textContent = `${out.length} nouveau${out.length > 1 ? "x" : ""} clip${out.length > 1 ? "s" : ""}`; pill.classList.add("show"); }
}, 30000);

/* ================= video player =================
   User clips are plain files. Demo clips are HLS streams: Safari plays them natively, other browsers via hls.js.
   Only the clip on screen streams; it loops between its start and end marks. */
const Player = {
  attach(v, c) {
    if (!c) return;
    if (c.start != null && !v._seg) {
      v._seg = true;
      v.addEventListener("timeupdate", () => { if (v.currentTime >= c.end || v.currentTime < c.start - 1) v.currentTime = c.start; });
      v.addEventListener("loadedmetadata", () => { if (v.currentTime < c.start) v.currentTime = c.start; });
    }
    if (!c.hls || v._on) return;
    v._on = true; v.autoplay = true;
    const pl = v.closest(".player"); pl?.classList.add("loading");
    const ready = () => { pl?.classList.remove("loading"); clearTimeout(v._slow); };
    if (!v._wired) {
      v._wired = true;
      v.addEventListener("playing", () => { ready(); pl?.classList.remove("is-paused"); });
      ["canplay", "loadeddata"].forEach(ev => v.addEventListener(ev, () => { ready(); if (v.paused) v.play().catch(() => pl?.classList.add("is-paused")); }));
      v.addEventListener("error", () => { ready(); pl?.classList.add("is-paused"); });
    }
    clearTimeout(v._slow);
    v._slow = setTimeout(() => { if (pl?.classList.contains("loading")) { pl.classList.remove("loading"); pl.classList.add("is-paused"); } }, 10000);
    if (v.canPlayType("application/vnd.apple.mpegurl")) v.src = c.hls + "#t=" + c.start;
    else (window.Hls ? Promise.resolve() : (Player._lib ||= loadScript(HLS_JS))).then(() => {
      if (!v._on || !window.Hls?.isSupported()) return ready();
      const h = new Hls({ startPosition: c.start, maxBufferLength: 10, capLevelToPlayerSize: true, startLevel: 2 });
      h.loadSource(c.hls); h.attachMedia(v); v._hls = h;
      h.on(Hls.Events.MANIFEST_PARSED, () => v.play().catch(() => { ready(); pl?.classList.add("is-paused"); }));
      h.on(Hls.Events.ERROR, (_, d) => { if (d.fatal) { ready(); pl?.classList.add("is-paused"); } });
    }).catch(ready);
  },
  detach(v) {
    if (!v._on) return; v._on = false; v.autoplay = false; clearTimeout(v._slow);
    if (v._hls) { v._hls.destroy(); v._hls = null; }
    v.removeAttribute("src"); v.load();
  },
};

/* ================= render helpers ================= */
function avatar(u, size = 34) {
  return `<span class="av${window.cosFrame?.(u) || ""}${size >= 40 ? " fx" : ""}" style="--s:${size}px;--h:${u.hue ?? hash(u.id) % 360}">${window.frameLayers?.(u?.cos?.frame, size) || ""}${u.avatar ? `<img src="${u.avatar}" alt="">` : esc((u.name || u.handle || "?")[0].toUpperCase())}</span>`;
}
// couvertures de jeu : elles apparaissent une fois chargées, et s'enlèvent si l'image manque (pas d'« onload » dans le HTML, interdit par la page)
["load", "error"].forEach(ev => document.addEventListener(ev, e => { const i = e.target; if (i.classList?.contains("gimg")) ev === "load" ? i.classList.add("ld") : i.remove(); }, true));
function art(g) {
  return `<span class="ga" style="--h:${hash(g.name) % 360}"><b>${esc(g.name)}</b>${g.genre ? `<small>${esc(g.genre)}</small>` : ""}</span>` +
    (g.cover ? `<img class="gimg" src="${g.cover}" alt="" loading="lazy" decoding="async">` : "");
}
function coverHTML(g, on, check = true) {
  const flag = g.custom ? '<span class="flag">Ajouté</span>' : g.isNew ? '<span class="flag new">Nouveau</span>' : "";
  return `<button class="cover ${on ? "on" : ""}" data-id="${g.id}" title="${esc(g.name)}"><span class="art">${check ? '<span class="ck"></span>' : ""}${flag}${art(g)}</span><span class="name">${esc(g.name)}</span></button>`;
}
const addCardHTML = () => `<button class="cover add" data-add><span class="art"><span>${icon("plus")}Ton jeu n'est pas là&nbsp;?</span></span><span class="name">Ajouter un jeu</span></button>`;
const hoverable = matchMedia("(hover: hover)").matches && !matchMedia("(prefers-reduced-motion: reduce)").matches;
function tilt(el) {
  if (!hoverable || el.dataset.tilt) return; el.dataset.tilt = 1;
  el.addEventListener("pointermove", e => { const c = e.target.closest(".cover:not(.add)"); if (!c) return; const a = c.querySelector(".art"), r = a.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
    a.style.setProperty("--ry", ((x - .5) * 26).toFixed(1) + "deg"); a.style.setProperty("--rx", ((.5 - y) * 26).toFixed(1) + "deg"); a.style.setProperty("--mx", x * 100 + "%"); a.style.setProperty("--my", y * 100 + "%"); });
  el.addEventListener("pointerout", e => { const c = e.target.closest(".cover"); if (c && !c.contains(e.relatedTarget)) { const a = c.querySelector(".art"); a.style.setProperty("--rx", "0deg"); a.style.setProperty("--ry", "0deg"); } });
}
function searchGames(q) { const n = norm(q.trim()); return n ? allGames().filter(g => norm(g.name).includes(n) || norm(g.genre).includes(n)) : allGames(); }
function searchUsers(q, exclude = []) { const n = norm(q.trim().replace(/^@/, "")); return S.users.filter(u => !exclude.includes(u.id) && (!n || norm(u.name).includes(n) || norm(u.handle).includes(n))); }
function chipCats(el, sel, onToggle, single) {
  el.innerHTML = CATS.map(i => `<button class="chip ${sel.includes(i.id) ? "on" : ""}" data-id="${i.id}">${i.name}</button>`).join("");
  el.onclick = e => { const b = e.target.closest(".chip"); if (!b) return; if (single) el.querySelectorAll(".chip").forEach(x => x.classList.toggle("on", x === b)); else b.classList.toggle("on"); onToggle(b.dataset.id); };
}
const toggleIn = (arr, id) => { const i = arr.indexOf(id); i < 0 ? arr.push(id) : arr.splice(i, 1); };
// fenêtres : elles s'ouvrent en glissant et se referment en glissant vers le bas au lieu de disparaître d'un coup
// OPEN garde l'ordre d'ouverture : Échap ferme la dernière, et le clavier (ou le lecteur d'écran) reprend là où il était.
const OPEN = [];
function open(id) {
  const el = $("#" + id); clearTimeout(el._c); el.classList.remove("closing", "swiped");
  const again = el.classList.contains("open"); el.classList.add("open"); if (again) return;
  const i = OPEN.findIndex(o => o.id === id); if (i >= 0) OPEN.splice(i, 1);
  OPEN.push({ id, back: document.activeElement });
  const box = el.classList.contains("scrim") ? el.querySelector(".sheet") || el : el, h = box.querySelector("h2,h3");
  box.setAttribute("role", "dialog"); if (el.classList.contains("scrim")) box.setAttribute("aria-modal", "true");
  if (h) { h.id ||= "dlg-" + id; box.setAttribute("aria-labelledby", h.id); }
  box.tabIndex = -1; box.focus({ preventScroll: true });
}
function close(id) {
  const el = $("#" + id); if (!el) return; const was = el.classList.contains("open"); el.classList.remove("open");
  if (was && el.classList.contains("scrim") && !reducedMotion()) { el.classList.add("closing"); clearTimeout(el._c); el._c = setTimeout(() => el.classList.remove("closing", "swiped"), 280); }
  if (!was) return;
  if (id === "comments") { cmStop?.(); cmStop = null; }
  const i = OPEN.findIndex(o => o.id === id), back = i >= 0 && OPEN.splice(i, 1)[0].back, now = document.activeElement;
  // au doigt, on ne redonne pas la main à un champ : le clavier se rouvrirait
  if (back?.isConnected && (!now || now === document.body || el.contains(now)) && (isDesk() || !/INPUT|TEXTAREA/.test(back.tagName))) back.focus({ preventScroll: true });
  else if (el.contains(now)) now.blur();
  if (id === "askdlg") askEnd?.(false);
}
/* La question de confirmation de Klutchy, à la place de celle du navigateur : ask("Titre", "Ce qui va se passer", "Verbe") → vrai ou faux */
let askEnd = null;
function ask(title, text = "", yes = "Confirmer") {
  askEnd?.(false);
  $("#askT").textContent = title; $("#askP").textContent = text; $("#askP").classList.toggle("hidden", !text); $("#askYes").textContent = yes;
  open("askdlg");
  return new Promise(ok => { askEnd = v => { askEnd = null; close("askdlg"); ok(v); }; });
}
$("#askYes").onclick = () => askEnd?.(true); $("#askNo").onclick = () => askEnd?.(false);
document.addEventListener("keydown", e => {
  while (OPEN.length && !$("#" + OPEN.at(-1).id).classList.contains("open")) OPEN.pop();
  const top = OPEN.at(-1), el = top && $("#" + top.id); if (!el) return;
  if (e.key === "Escape") { if (el.classList.contains("locked")) return; if (top.id === "editor") return $("#edCancel").click(); return close(top.id); }
  if (e.key !== "Tab" || !el.classList.contains("scrim")) return; // Tab reste dans la fenêtre
  const f = [...el.querySelectorAll("button,input,select,textarea,a[href],[tabindex='0']")].filter(x => !x.disabled && x.offsetParent && x.type !== "file"); if (!f.length) return e.preventDefault();
  const a = document.activeElement, first = f[0], last = f.at(-1);
  if (!f.includes(a) || a === (e.shiftKey ? first : last)) { e.preventDefault(); (e.shiftKey ? last : first).focus(); }
});
const reducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const isDesk = () => matchMedia("(min-width:1024px) and (min-height:560px)").matches;
// navigation empilée : un profil ouvert depuis le fil (ou ailleurs) se pose par-dessus, et on revient exactement où on était
const NAV = { stack: [], anim: "", gen: 0 }, NAV_EASE = "cubic-bezier(.32,.72,0,1)";
// fin d'une transition : à la fin de l'animation, ou au plus tard un peu après (si le téléphone a ralenti), mais jamais sur une navigation plus récente
function navDone(a, ms, fn) { const g = ++NAV.gen; let done = false; const run = () => { if (done) return; done = true; if (g === NAV.gen) fn(); }; a.onfinish = run; setTimeout(run, ms + 200); }

/* ================= notifications ================= */
function notify(to, type, extra = {}) {
  if (cloud || !to || to === S.session) return; // the server creates notifications itself
  // a like/hype toggled off and on again replaces the old one instead of stacking
  if (["like", "hype", "follow"].includes(type)) S.notifs = S.notifs.filter(n => !(n.to === to && n.from === S.session && n.type === type && n.clipId == extra.clipId));
  S.notifs.unshift({ id: newId("n"), to, from: S.session, type, at: Date.now(), read: false, ...extra });
  S.notifs = S.notifs.slice(0, 500); save.notifs();
}
function unnotify(to, type, clipId) { if (cloud) return; S.notifs = S.notifs.filter(n => !(n.to === to && n.from === S.session && n.type === type && n.clipId == clipId)); save.notifs(); }
const unreadNotifs = () => S.notifs.filter(n => n.to === S.session && !n.read).length;
const convUnread = c => { const l = c.msgs[c.msgs.length - 1]; return l && l.u !== S.session && !l.sys && l.at > (c.read[S.session] || 0); };
const myConvos = () => S.convos.filter(c => c.members.includes(S.session)).sort((a, b) => b.last - a.last);
function renderBadges() {
  const n = unreadNotifs(), m = myConvos().filter(convUnread).length;
  $$('[data-badge="notif"]').forEach(b => b.textContent = n || "");
  $$('[data-badge="msg"]').forEach(b => b.textContent = m || "");
  $$('[data-badge="all"]').forEach(b => b.textContent = (n + m) || "");
}

/* ================= taste & ranking ================= */
function learn(c, amount) {
  const t = myTaste();
  t.games[c.game] = Math.max(-5, Math.min(40, (t.games[c.game] || 0) + amount));
  t.cats[c.cat] = Math.max(-5, Math.min(40, (t.cats[c.cat] || 0) + amount * .7));
  // genres and tags too, so liking one shooter also brings other shooters
  for (const tg of (gameById(c.game).tags || []).slice(0, 4)) t.tags[tg] = Math.max(-5, Math.min(30, (t.tags[tg] || 0) + amount * .35));
  save.taste(); renderTaste();
}
const hypeScore = c => (c.hypes || []).reduce((s, h) => s + Math.exp(-(Date.now() - h.at) / (48 * 36e5)), 0);
/* every launch (and every return after a while) gets a new mix, and clips you already watched sink for a couple of days */
let SESSION = Math.floor(Math.random() * 1e9);
const SEEN = store.get("seen", {});
function markSeen(id) {
  SEEN[id] = Date.now(); clearTimeout(markSeen.t);
  markSeen.t = setTimeout(() => { const cut = Date.now() - 7 * DAY; for (const k in SEEN) if (SEEN[k] < cut) delete SEEN[k]; store.set("seen", SEEN); }, 1500);
}
/* tapping "Pour toi" always reloads the feed and starts on a different clip than the one on screen */
let lastTop = null, wantFresh = false;
function freshFeed() { if (active) markSeen(active.dataset.id); SESSION = Math.floor(Math.random() * 1e9); wantFresh = true; }
function reshuffle() { SESSION = Math.floor(Math.random() * 1e9); if (S.view === "feed") renderFeed(); }
let hiddenAt = 0;
document.addEventListener("visibilitychange", () => {
  if (document.hidden) hiddenAt = Date.now();
  else if (hiddenAt && Date.now() - hiddenAt > 10 * 60e3 && me()) reshuffle();
});
function forYou(list) {
  const t = myTaste(), now = Date.now();
  const tagScore = g => Math.max(-3, Math.min(8, (g.tags || []).slice(0, 4).reduce((s, tg) => s + (t.tags[tg] || 0), 0) * .25));
  const pop = g => g.rank != null ? Math.max(0, 1.8 - g.rank / 110) : 0;  // big games the community plays most get a small head start
  const score = c => { const g = gameById(c.game); return (t.games[c.game] || 0) * .6 + (t.cats[c.cat] || 0) * .45 + tagScore(g) + pop(g) + hypeScore(c) * 3 + Math.min(4, Math.log10(1 + likeCount(c)))
    + (isFollowing(S.session, c.uid) ? 1.5 : 0) + (window.boostScore?.(c) || 0) + 2.5 * Math.exp(-(now - c.created) / 1000 / 3600 / 48) + (hash(c.id + ":" + SESSION) % 1000) / 1000 * 4.5
    - (SEEN[c.id] ? 6 * Math.exp(-(now - SEEN[c.id]) / (2 * DAY)) : 0); };
  const pool = list.map(c => ({ c, s: score(c) })).sort((a, b) => b.s - a.s).map(x => x.c), out = [];
  while (pool.length) { const l = out[out.length - 1], l2 = out[out.length - 2]; let i = pool.findIndex(c => !l || (c.game !== l.game && (!l2 || c.game !== l2.game))); if (i < 0) i = 0; out.push(pool.splice(i, 1)[0]); }
  return out;
}
function renderTaste() {
  const t = myTaste(), rows = [...Object.entries(t.games).map(([k, v]) => ({ n: gameById(k).name, v, k: "Jeu" })), ...Object.entries(t.cats).map(([k, v]) => ({ n: catById(k).name, v, k: "Type" }))].filter(r => r.v > .5).sort((a, b) => b.v - a.v).slice(0, 5);
  const max = rows[0]?.v || 1;
  $("#taste").innerHTML = rows.length ? rows.map(r => `<div><span>${esc(r.n)}</span><small>${r.k}</small><i style="--w:${Math.round(r.v / max * 100)}%"></i></div>`).join("") : `<p class="note">Rien pour l'instant. Regarde des clips jusqu'au bout, like, hype et garde : ton fil s'adapte tout seul.</p>`;
  $("#tasteReset").classList.toggle("hidden", !rows.length);
}
$("#tasteReset").onclick = () => { S.taste[S.session] = { games: {}, cats: {} }; save.taste(); renderTaste(); toast("Ton fil repart de zéro"); };
function renderSuggest() {
  if (isDesk()) joueursServeur("", renderSuggest); // la colonne n'existe que sur ordinateur
  const others = S.users.filter(u => u.id !== S.session && !u.banned && !isFollowing(S.session, u.id)).sort(parAbonnes).slice(0, 5);
  $("#suggest").innerHTML = others.length ? others.map(u => `<div class="urow" data-user="${u.id}" role="link" tabindex="0" style="cursor:pointer">${avatar(u, 36)}<span class="t">${esc(u.name)}${vb(u)}<small>@${esc(u.handle)}</small></span><button class="btn sec sm" data-follow="${u.id}">Suivre</button></div>`).join("")
    : `<p class="note">Personne d'autre pour l'instant. Les joueurs qui s'inscrivent apparaîtront ici.</p>`;
  window.Desktop?.cote?.();
}
function renderMe() {
  const u = me(); if (!u) return;
  $("#meCard").innerHTML = `${avatar(u, 36)}<span>${esc(u.name)}<small>@${esc(u.handle)}</small></span>`;
}

/* ================= feed ================= */
function feedList() {
  const all = S.clips;
  if (S.view === "single") {
    const l = (S.singleList || []).map(clipById).filter(Boolean);
    if (l.some(c => c.id === S.single)) return l;
    const c = clipById(S.single); return c ? [c] : [];
  }
  if (S.view === "following") return all.filter(c => isFollowing(S.session, c.uid)).sort((a, b) => b.created - a.created);
  if (S.view === "results") { const f = S.filter; return all.filter(c => (!f.games.length || f.games.includes(c.game)) && (!f.cats.length || f.cats.includes(c.cat))).sort((a, b) => b.created - a.created); }
  return forYou(all).slice(0, 90);
}
// clip rank: Hype makes a clip climb, like loot rarity
// seuils de Hype (décembre 2026) : un Légendaire doit rester exceptionnel. Mêmes seuils en base (supabase/13-objets-et-rangs.sql)
const TIERS = [["commun", "Commun", 0], ["rare", "Rare", 3], ["epique", "Épique", 15], ["legendaire", "Légendaire", 50]];
function tierOf(c) { const h = (c.hypes || []).length; let t = TIERS[0]; for (const x of TIERS) if (h >= x[2]) t = x; return t; }
const rkSrc = k => `assets/ranks/rang_${k}.webp?v=1`; // l'écusson du rang, rendu dans Blender (outils/rangs-3d)
const rkIcon = k => `<img class="rk-ic" src="${rkSrc(k)}" alt="" draggable="false">`;
const rkFrame = t => t[0] === "commun" ? "" : `<i class="rk-frame" aria-hidden="true"><b></b></i>`; // cadre du rang (css/rangs.css)
const BUBBLE = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><path d="M5 4h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-8l-5 4v-4H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z"/></svg>`;
// le bouton Hype : ce qu'il manque pour le rang suivant, et où en est la montée (liseré du bas, à la couleur de ce rang)
function versRang(c) { const h = (c.hypes || []).length, i = TIERS.indexOf(tierOf(c)), n = TIERS[i + 1]; if (!n) return { mot: "au top", style: "--p:1;--rc:var(--r-legendaire)", dit: "Rang Légendaire" };
  return { mot: `encore ${n[2] - h}`, style: `--p:${((h - TIERS[i][2]) / (n[2] - TIERS[i][2])).toFixed(2)};--rc:var(--r-${n[0]})`, dit: `Encore ${n[2] - h} pour ${n[1]}` }; }
const peutSuper = c => !!(cloud && !S.guest && !c.demo && c.uid !== S.session && window.superLeft?.() && !(c.hypes || []).some(h => h.u === S.session && h.s));
function clipHTML(c) {
  const g = gameById(c.game), u = userById(c.uid), mine = c.uid === S.session, vr = versRang(c), liked = (c.likes || []).includes(S.session), hyped = (c.hypes || []).some(h => h.u === S.session), hc = (c.hypes || []).length, t = tierOf(c), nc = cmCount(c);
  // le rang du clip n'est plus qu'un petit emblème en haut à droite de la vidéo (détail au survol), la Hype reste le bouton principal
  const nx = TIERS[TIERS.indexOf(t) + 1];
  const boost = (() => { const b = window.activeBoost?.(c); return b ? `<span class="boostchip bt-${b.tier}" title="Clip boosté">${window.boostIc?.(b.tier) || ""}Boosté</span>` : ""; })();
  return `<section class="clip t-${t[0]}" data-id="${c.id}">
    <div class="player${c.demo ? " portrait" : ""}">
      <canvas class="fill" width="48" height="27" aria-hidden="true"></canvas>
      ${c.demo ? `<video data-src="${c.src}" poster="${c.poster}" ${S.muted ? "muted" : ""} loop playsinline preload="none"></video>` : `<video data-src="${c.src}" ${c.poster ? `poster="${c.poster}"` : ""} ${S.muted ? "muted" : ""} loop playsinline preload="none"></video>`}
      <div class="shade"></div>
      <i class="rk-frame" aria-hidden="true"><b></b></i>
      <button class="rk-badge" data-rank aria-label="Rang ${t[1]} : voir le détail" title="${t[1]} · ${nx ? `${hc} / ${nx[2]} Hypes pour passer ${nx[1]}` : `${hc} Hypes · rang maximum`}">${rkIcon(t[0])}<span class="rk-nom">${t[1]}</span><span class="rk-n">${hc}</span></button>
      <button class="sound" data-sound aria-label="Son">${icon(S.muted ? "muted" : "sound")}</button>
      <span class="pz" aria-hidden="true"><i></i><i></i></span>
      <div class="bar" data-seek><i></i><span class="seek-t"></span></div>
    </div>
    <div class="cbot">
      <div class="ctop${boost ? "" : " empty"}">${boost}</div>
      <div class="meta">
        <div class="who"><button class="u" data-user="${u.id}">${avatar(u, 38)}<span class="wn"><span${window.cosName?.(u) || ""}>${esc(u.name || u.handle)}${vb(u)}</span><small>@${esc(u.handle)}</small></span></button>${mine || u === GONE ? "" : `<button class="follow-btn ${isFollowing(S.session, u.id) ? "on" : ""}" data-follow="${u.id}">${isFollowing(S.session, u.id) ? "Abonné" : "Suivre"}</button>`}</div>
        <div class="gline"><button class="gchip" data-game="${g.id}"><span class="mini">${art(g)}</span><span class="gn">${esc(g.name)}</span></button><span class="stats">${ago(c.created)} · ${fmt(c.views || 0)} vues</span></div>
        ${window.Defi?.puce(c) || ""}
        ${c.cap ? `<p class="cap">${esc(c.cap)}</p>` : ""}
        ${c.music?.t ? `<a class="cmusic" href="${esc(/^https:\/\//.test(c.music.u || "") ? c.music.u : "https://openverse.org")}" target="_blank" rel="noopener noreferrer" title="Musique sous licence ${esc(c.music.l || "")}">${icon("music")}<span>${esc(c.music.t)} · ${esc(c.music.a || "")}${c.music.l ? ` · ${esc(c.music.l)}` : ""}</span></a>` : ""}
      </div>
      <div class="acts">
        <button data-like class="${liked ? "liked" : ""}" aria-label="J'aime"><span class="ic">${icon("heart")}</span><span class="n">${fmt(likeCount(c))}</span></button>
        <button data-comments aria-label="${nc} commentaire${nc > 1 ? "s" : ""}"><span class="ic">${icon("chat")}</span><span class="n">${fmt(nc)}</span></button>
        <button data-hype class="hyp ${hyped ? "hyped" : ""}${mine ? " mien" : ""}${peutSuper(c) ? " a-super" : ""}" style="${vr.style}" aria-label="${hyped ? "Hypé" : "Hype"}. ${vr.dit}${peutSuper(c) ? ". Rester appuyé : Super Hype" : ""}"><span class="hb" aria-hidden="true"><i></i></span><img class="he" src="assets/fx/hype.webp?v=1" width="178" height="164" alt="" draggable="false"><span class="n"><b>${hyped ? "Hypé" : "Hype"}</b><small class="v">${vr.mot}</small>${mine ? "" : `<small class="m">à minuit</small><small class="r"></small>`}</span>${mine ? "" : `<span class="hr" aria-hidden="true"><i></i><i></i><i></i></span>`}<b class="sx" aria-hidden="true">×3</b></button>
        <div class="more-wrap">
          <button data-more aria-label="Plus d'actions" aria-haspopup="menu" aria-expanded="false"><span class="ic">${icon("dots")}</span></button>
          <div class="more-menu" role="menu">
            <button class="mi ${mySaved().has(c.id) ? "saved" : ""}" data-save role="menuitem"><span class="ic">${icon("save")}</span><span class="ml">${mySaved().has(c.id) ? "Retirer des gardés" : "Garder"}</span></button>
            <button class="mi" data-share role="menuitem"><span class="ic">${icon("share")}</span><span class="ml">Partager</span></button>
            ${mine && !c.demo ? `<button class="mi" data-tiktok role="menuitem"><span class="ic">${icon("download")}</span><span class="ml">Exporter pour TikTok</span></button>` : ""}
            ${mine && cloud ? `<button class="mi" data-boost role="menuitem"><span class="ic">${icon("boost")}</span><span class="ml">Booster</span></button>` : ""}
            ${mine && cloud ? window.Createur?.menu(c) || "" : ""}
            ${mine || c.demo || !cloud || S.guest ? "" : `<button class="mi" data-super role="menuitem"><span class="ic">${icon("bolt")}</span><span class="ml">Super Hype${window.superLeft?.() ? ` ×${superLeft()}` : ""}</span></button>`}
            ${mine || c.demo || !cloud ? "" : `<button class="mi" data-report role="menuitem"><span class="ic">${icon("flag")}</span><span class="ml">Signaler</span></button>`}
            ${mine ? `<button class="mi danger" data-del role="menuitem"><span class="ic">${icon("trash")}</span><span class="ml">Supprimer</span></button>` : ""}
          </div>
        </div>
      </div>
    </div>
  </section>`;
}
/* au bout du fil : on le dit, et on propose de publier ou d'inviter quelqu'un plutôt qu'un fil qui s'arrête net */
function endHTML() {
  const txt = S.view === "following" ? "Plus de nouveaux clips de tes abonnements pour l'instant. Va voir ce qui se passe dans Pour toi."
    : "Tu es arrivé au bout des clips du moment. Les prochains apparaissent ici dès qu'ils sont postés.";
  return `<section class="feed-end" aria-label="Fin du fil"><div class="fe-in"><img class="fe-ic" src="${rkSrc("legendaire")}" alt=""><h2>Tu as tout vu</h2><p>${txt}</p>
    <button class="btn primary" data-action="upload">Publier ton clip</button><button class="btn sec" data-invite>${icon("share")}Inviter un ami</button><button class="link" data-top>Revoir depuis le début</button></div></section>`;
}
// clavier : Entrée ou Espace ouvre aussi un profil depuis une ligne de joueur ou un nom (lecteurs d'écran, clavier d'ordinateur)
document.addEventListener("keydown", e => { if ((e.key === "Enter" || e.key === " ") && e.target.matches?.('[role="link"][tabindex="0"]')) { e.preventDefault(); e.target.click(); } });
/* Parrainage (supabase/14-parrainage.sql) : chaque lien partagé porte ?ref=ton @. Un nouveau compte venu par ce lien
   est compté pour toi : 1 ami = titre « Recruteur », 3 amis = cadre « Escouade ». */
const refQ = () => { const u = me(); return u?.handle ? "?ref=" + encodeURIComponent(u.handle) : ""; };
function inviteFriend() {
  const url = location.origin + location.pathname + refQ(), text = "Viens poster tes meilleurs moments de jeu sur Klutchy";
  if (navigator.share) return navigator.share({ title: "Klutchy", text, url }).catch(() => {});
  navigator.clipboard?.writeText(`${text} : ${url}`).catch(() => {}); toast("Lien copié · 3 amis inscrits = le cadre Escouade");
}
(() => { // arrivée par un lien d'invitation : on garde le @ jusqu'à l'inscription
  const p = new URLSearchParams(location.search), r = p.get("ref"); if (!r) return;
  if (/^[\w.]{2,30}$/.test(r)) try { localStorage.setItem("rsp.ref", r); } catch (e) {}
  p.delete("ref"); history.replaceState(null, "", location.pathname + (p.toString() ? "?" + p : "") + location.hash);
})();
window.checkRef = () => {
  let r = null; try { r = localStorage.getItem("rsp.ref"); } catch (e) {}
  if (!r || !cloud || !me() || me().handle === r) return;
  try { localStorage.removeItem("rsp.ref"); } catch (e) {}
  cloud.sb.rpc("claim_referral", { code: r }).then(() => {}, () => {}); // la base ne compte que les comptes de moins de 7 jours
};
document.addEventListener("click", e => {
  if (e.target.closest("[data-invite]")) return inviteFriend();
  if (e.target.closest("[data-top]")) { const f = $("#feed"); f.scrollTo({ top: 0, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); }
});
function emptyHTML() {
  if (S.view === "following") return `<div class="empty">${icon("users")}<h2>Personne à suivre pour l'instant</h2><p>Abonne-toi à des joueurs depuis leurs clips ou leur profil, leurs clips arriveront ici.</p><button class="btn primary" data-view="explore">Trouver des joueurs</button></div>`;
  if (S.view === "results") return `<div class="empty">${icon("film")}<h2>Aucun clip pour ce choix</h2><p>Personne n'a encore posté ce genre de moment. Lance-toi, ou élargis ta recherche.</p><div class="row" style="justify-content:center"><button class="btn ghost" data-view="explore">Modifier</button><button class="btn primary" data-action="upload">Publier un clip</button></div></div>`;
  if (S.view === "single") return `<div class="empty">${icon("film")}<h2>Ce clip n'existe plus</h2><p>Il a été supprimé par son auteur.</p></div>`;
  return `<div class="empty"><h2>Le fil attend ton premier clip</h2><p>Un clutch, un fail, une astuce, ton plus beau but. Poste-le et il apparaît ici, mélangé avec ceux des autres.</p><button class="btn primary" data-action="upload">Publier un clip</button>
    <h4>Les jeux du moment</h4><div class="covers" id="emptyCovers">${allGames().slice(0, 5).map(g => coverHTML(g, false, false)).join("")}${addCardHTML()}</div></div>`;
}

let active = null, seenAt = 0;
function leaveClip(el) {
  if (!el || !seenAt) return; const c = clipById(el.dataset.id), v = el.querySelector("video"); if (!c || !v || !v.duration) { seenAt = 0; return; }
  const secs = (performance.now() - seenAt) / 1000, r = secs / v.duration; seenAt = 0;
  if (c.uid === S.session) return;
  if (r >= 1.6) learn(c, 2); else if (r >= .8) learn(c, 1); else if (secs < 1.5) learn(c, -.4);
}
const io = new IntersectionObserver(es => es.forEach(e => {
  const v = e.target.querySelector("video"); if (!v) return;
  if (e.isIntersecting && e.intersectionRatio > .6) { warm(e.target); countView(e.target); if (active && active !== e.target) leaveClip(active); active = e.target; window.Rangs?.vu(e.target); window.Rangs?.proposer?.(e.target); seenAt = performance.now(); v.muted = S.muted; Player.attach(v, clipById(e.target.dataset.id)); e.target.classList.add("on");
    const ok = () => e.target.querySelector(".player").classList.remove("is-paused");
    v.play().then(ok).catch(() => { if (!v.muted) { v.muted = true; S.muted = true; $$("[data-sound]").forEach(x => x.innerHTML = icon("muted")); v.play().then(ok).catch(() => {}); } }); }
  else { v.pause(); e.target._rk?.(); e.target.classList.remove("on"); Player.detach(v); if (active === e.target) { leaveClip(active); active = null; } }
}), { threshold: [.6] });

// a view counts once per clip and per session, after 2 seconds on screen (not your own clips)
const VIEWED = new Set();
function countView(el) {
  const id = el.dataset.id; clearTimeout(countView.t);
  countView.t = setTimeout(() => { const c = clipById(id); if (c && active === el) markSeen(id); if (!c || active !== el || VIEWED.has(id) || c.uid === S.session || c.demo) return; VIEWED.add(id); c.views = (c.views || 0) + 1; cloud?.view(id); window.Quests?.pokeLater(); nudgeInstall(); }, 2000);
}
// les vidéos ne chargent que près de l'écran : le clip affiché, les deux suivants (prêts à l'avance) et le précédent.
// Les autres rendent leur mémoire, sinon le téléphone ralentit après quelques dizaines de clips.
const ARMED = new Set();
function warm(el) {
  const n1 = el.nextElementSibling, n2 = n1?.nextElementSibling, near = [el.previousElementSibling, el, n1, n2].filter(x => x?.classList.contains("clip"));
  near.forEach(x => { const v = x.querySelector("video"); if (!v) return; arm(v, x !== el); ARMED.add(v); if (x === n1 || x === n2) prime(v, x); });
  for (const v of ARMED) if (!v.isConnected || !near.some(x => x.contains(v))) { disarm(v); ARMED.delete(v); }
}
function arm(v, ahead) { if (!v?.dataset.src || v.getAttribute("src")) return; v.preload = "auto"; v.src = v.dataset.src; if (ahead) v.load(); }
function disarm(v) { if (!v.dataset.src || !v.getAttribute("src")) return; v.pause(); v._primed = false; v.removeAttribute("src"); v.load(); }
// Safari sur iPhone ignore preload : les deux clips suivants jouent une fraction de seconde en muet, cachés, pour charger leur début
function prime(v, el) {
  if (v._primed) return; v._primed = true;
  v.muted = true; v.play().then(() => { if (active !== el) { v.pause(); v.currentTime = 0; } else v.muted = S.muted; }).catch(() => {});
}
/* sound: browsers start videos muted; the first touch turns sound on (unless the user switched it off before) */
function setMuted(m) {
  S.muted = m; $$(".feed video").forEach(x => x.muted = m); $$("[data-sound]").forEach(x => x.innerHTML = icon(m ? "muted" : "sound"));
  const v = active?.querySelector("video"); if (v && !m && v.paused) v.play().catch(() => {});
}
["pointerdown", "touchend", "keydown"].forEach(ev => addEventListener(ev, function first(e) {
  if (e.target.closest?.("[data-sound]")) return;
  if (store.get("soundPref", "on") === "on" && S.muted) setMuted(false);
  ["pointerdown", "touchend", "keydown"].forEach(x => removeEventListener(x, first, true));
}, true));
function renderFeed() {
  queueMicrotask(majHypes);
  $("#newPill")?.classList.remove("show");
  const feed = $("#feed"), list = feedList();
  if (S.view === "feed") {
    const cur = active?.dataset.id;
    if (wantFresh && list.length > 1) { for (const id of [cur, lastTop]) { const i = list.findIndex(c => c.id === id); if (i >= 0 && i < 2) list.push(...list.splice(i, 1)); } }
    if (wantFresh) { feed.classList.remove("refresh"); void feed.offsetWidth; feed.classList.add("refresh"); }
    wantFresh = false;
    // les clips tout juste arrivés d'abord, du plus récent au plus ancien
    for (const id of FRESH) { const i = list.findIndex(c => c.id === id), c = i >= 0 ? list.splice(i, 1)[0] : clipById(id); if (c) list.unshift(c); }
    lastTop = list[0]?.id ?? null;
  }
  FRESH.length = 0;
  if (active) leaveClip(active); io.disconnect(); active = null; ARMED.clear();
  feed.classList.toggle("filtered", S.view === "results" || S.view === "single");
  feed.innerHTML = list.length ? (S.view === "feed" ? window.Defi?.carte() || "" : "") + list.map(clipHTML).join("") + (S.view === "feed" || S.view === "following" ? endHTML() : "") : emptyHTML();
  feed.scrollTop = 0;
  feed.querySelectorAll(".clip").forEach(el => {
    io.observe(el);
    const v = el.querySelector("video"), pl = el.querySelector(".player");
    v.addEventListener("loadedmetadata", () => { if (v.videoHeight > v.videoWidth) pl.classList.add("portrait"); else pl.classList.add("land"); });
    v.addEventListener("loadeddata", () => paintFill(el)); v.addEventListener("seeked", () => paintFill(el));
    // la comète de chargement n'apparaît que si la vidéo bloque vraiment (pas pour un simple à-coup)
    v.addEventListener("waiting", () => { clearTimeout(v._w); v._w = setTimeout(() => { if (active === el && v.readyState < 3) pl.classList.add("loading"); }, 1000); });
    ["playing", "canplay"].forEach(ev => v.addEventListener(ev, () => { clearTimeout(v._w); pl.classList.remove("loading"); }));
  });
  const ec = $("#emptyCovers"); if (ec) { tilt(ec); ec.onclick = e => { if (e.target.closest("[data-add]")) return openAddGame(id => openUpload(id)); const c = e.target.closest(".cover"); if (c) openUpload(c.dataset.id); }; }
}
function popBtn(c, k, on) { const b = on && $(`#feed .clip[data-id="${c.id}"] [data-${k}]`); if (b) { b.classList.remove("pop"); void b.offsetWidth; b.classList.add("pop"); } }
function refreshClip(c) { // re-render one clip in place without losing scroll
  majHypes();
  const el = $(`#feed .clip[data-id="${c.id}"]`); if (!el) return;
  const n = new DOMParser().parseFromString(clipHTML(c), "text/html").querySelector(".clip"), was = TIERS.findIndex(x => el.classList.contains("t-" + x[0])), now = TIERS.indexOf(tierOf(c));
  // seulement ce qui a changé : remplacer les boutons entiers coupait leur mouvement sous le doigt
  const pareil = (a, b) => { if (!a || !b) return; if (a.className !== b.className) { const garde = ["pop", "compte"].filter(k => a.classList.contains(k)); a.className = b.className; a.classList.add(...garde); } for (const k of ["aria-label", "title"]) b.hasAttribute(k) && a.getAttribute(k) !== b.getAttribute(k) && a.setAttribute(k, b.getAttribute(k)); };
  const texte = s => { const a = el.querySelector(s), b = n.querySelector(s); if (a && b && a.innerHTML !== b.innerHTML) a.innerHTML = b.innerHTML; };
  for (const k of [".ctop", ".more-menu"]) { const a = el.querySelector(k), b = n.querySelector(k); if (a && b && a.outerHTML !== b.outerHTML) a.replaceWith(b); }
  for (const k of [".rk-badge", "[data-like]", "[data-comments]", "[data-hype]"]) pareil(el.querySelector(k), n.querySelector(k));
  { const a = el.querySelector("[data-hype]"), b = n.querySelector("[data-hype]"); if (a && b) for (const k of ["--p", "--rc"]) a.style.setProperty(k, b.style.getPropertyValue(k)); }
  const ri = el.querySelector(".rk-badge .rk-ic"), rn = n.querySelector(".rk-badge .rk-ic"); if (ri && rn && ri.getAttribute("src") !== rn.getAttribute("src")) ri.src = rn.getAttribute("src");
  [".rk-badge .rk-nom", ".rk-badge .rk-n", ".stats", "[data-like] .n", "[data-comments] .n", "[data-hype] .n"].forEach(texte);
  if (el._rk) return; // une montée de rang est en cours : elle posera le bon rang à la fin
  if (now > was && was >= 0 && window.Rangs) Rangs.change(el, c, was, now); else TIERS.forEach(x => el.classList.toggle("t-" + x[0], x === TIERS[now]));
}
// landscape clips: a tiny blurred copy of the current frame fills the card around the video
function paintFill(el) { const pl = el?.querySelector(".player"), cv = el?.querySelector("canvas.fill"), v = el?.querySelector("video"); if (!pl?.classList.contains("land") || !cv || !v || v.readyState < 2) return; try { cv.getContext("2d").drawImage(v, 0, 0, cv.width, cv.height); } catch (e) {} }
let fillAt = 0;
(function loop() { if (active && performance.now() - fillAt > 900) { fillAt = performance.now(); paintFill(active); } if (active) { const v = active.querySelector("video"), b = active.querySelector(".bar i"), c = clipById(active.dataset.id);
  if (v && b && c) { const st = c.start || 0, en = c.end || v.duration; if (en && !v.paused) b.style.transform = `scaleX(${Math.max(0, Math.min(1, (v.currentTime - st) / (en - st)))})`; } } requestAnimationFrame(loop); })();

/* ---- seek: drag the progress bar to go back or forward, like TikTok ---- */
(function () {
  let drag = null;
  const fmtT = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
  const seek = (e) => { const r = drag.bar.getBoundingClientRect(), x = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)), d = drag.v.duration || 0;
    if (!d) return; drag.v.currentTime = x * d; drag.bar.querySelector("i").style.transform = `scaleX(${x})`; drag.bar.querySelector(".seek-t").textContent = `${fmtT(x * d)} / ${fmtT(d)}`; };
  $("#feed").addEventListener("pointerdown", e => {
    const bar = e.target.closest("[data-seek]"); if (!bar) return; const v = bar.closest(".clip").querySelector("video"); if (!v) return;
    e.preventDefault(); e.stopPropagation(); bar.setPointerCapture?.(e.pointerId);
    drag = { bar, v, was: !v.paused }; v.pause(); bar.classList.add("drag"); seek(e);
  });
  $("#feed").addEventListener("pointermove", e => { if (drag) { e.preventDefault(); seek(e); } });
  const end = () => { if (!drag) return; drag.bar.classList.remove("drag"); if (drag.was) drag.v.play().catch(() => {}); drag = null; };
  $("#feed").addEventListener("pointerup", end); $("#feed").addEventListener("pointercancel", end);
})();

/* ---- pull a sheet down from its handle (or from the top when it is scrolled to the top) to close it ---- */
function swipeClose(panel, onClose, scroller = panel) {
  // façon iOS : la fenêtre suit le doigt 1:1, résiste en douceur vers le haut, et à la sortie on projette l'élan
  // du geste (vitesse des dernières ~80 ms) pour décider de fermer ; l'animation repart à la vitesse du doigt
  let y0 = null, dy = 0, live = false, hist = [], exiting = false;
  const band = (o, d) => (o * d * .55) / (d + .55 * Math.abs(o)); // élastique au-delà du bord
  panel.addEventListener("touchstart", e => {
    if (exiting || panel.closest(".scrim.locked")) return;
    const r = panel.getBoundingClientRect(), y = e.touches[0].clientY, fromTop = y - r.top < 60;
    const sc = e.target.closest(".cmlist") || scroller;
    if (!fromTop && (sc.scrollTop > 2 || e.target.closest("input,textarea,select,.covers,.chips,.coverpick,video"))) return;
    // on rattrape la fenêtre en plein retour : on part de sa position à l'écran, sans saut
    const snap = panel.getAnimations().filter(a => a.id === "snap"), cur = snap.length ? Math.max(0, new DOMMatrix(getComputedStyle(panel).transform).m42) : 0;
    snap.forEach(a => a.cancel()); if (cur) { panel.style.transition = "none"; panel.style.transform = `translateY(${cur}px)`; }
    y0 = y - cur; dy = cur; live = cur > 0; hist = [];
  }, { passive: true });
  panel.addEventListener("touchmove", e => {
    if (y0 == null) return; dy = e.touches[0].clientY - y0;
    if (!live && dy < 6) { if (dy < -6) y0 = null; return; }
    live = true; panel.style.transition = "none";
    const now = performance.now(); hist.push([now, dy]); while (hist.length > 2 && now - hist[0][0] > 80) hist.shift();
    panel.style.transform = `translateY(${dy >= 0 ? dy : band(dy, panel.offsetHeight)}px)`; if (e.cancelable) e.preventDefault();
  }, { passive: false });
  const end = () => {
    if (y0 == null) return; y0 = null; if (!live) return; live = false;
    const a = hist[0], b = hist[hist.length - 1], v = a && b && b[0] > a[0] ? (b[1] - a[1]) / (b[0] - a[0]) : 0; // px/ms
    const from = dy >= 0 ? dy : band(dy, panel.offsetHeight), h = panel.offsetHeight;
    const projected = from + v * 499; // projection d'Apple : (v/1000)·d/(1−d) avec v en px/s et d = 0,998
    const ease = "cubic-bezier(.2,.64,.3,1)", slope = 3.2; // pente de départ de la courbe, pour partir à la vitesse du doigt
    if (projected > Math.min(h * .5, 280) || dy > Math.min(160, h * .25)) {
      const dist = h * 1.1 - from, dur = Math.max(160, Math.min(380, v > .05 ? slope * dist / v : 300));
      const sc = panel.parentElement?.classList.contains("scrim") ? panel.parentElement : null;
      const anim = panel.animate([{ transform: `translateY(${from}px)` }, { transform: "translateY(110%)" }], { duration: dur, easing: ease, fill: "forwards" });
      panel.style.transform = "translateY(110%)"; panel.style.transition = ""; exiting = true;
      setTimeout(() => { sc?.classList.add("swiped"); onClose(); setTimeout(() => { anim.cancel(); panel.style.transform = ""; exiting = false; }, sc ? 300 : 0); }, dur);
    } else {
      panel.style.transform = ""; panel.style.transition = "";
      panel.animate([{ transform: `translateY(${from}px)` }, { transform: "none" }], { id: "snap", duration: 420, easing: "cubic-bezier(.32,.72,0,1)" });
    }
  };
  panel.addEventListener("touchend", end); panel.addEventListener("touchcancel", end);
}
$$(".scrim > .sheet").forEach(s => swipeClose(s, () => close(s.parentElement.id)));
swipeClose($("#comments"), () => close("comments"), $("#cmlist"));

/* ---- reactions ---- */
const buzz = p => { try { navigator.vibrate?.(p); } catch (e) {} };
function toggleLike(c, x, y, quiet) {
  c.likes ||= []; const on = !c.likes.includes(S.session);
  on ? c.likes.push(S.session) : c.likes.splice(c.likes.indexOf(S.session), 1);
  persistClip(c); learn(c, on ? 3 : -3);
  remote(!c.demo && cloud?.like(c.id, S.session, on), () => { const i = c.likes.indexOf(S.session); on ? i >= 0 && c.likes.splice(i, 1) : c.likes.push(S.session); refreshClip(c); });
  if (on) { quiet || window.fx3d?.burst(x, y, "like"); buzz(8); notify(c.uid, "like", { clipId: c.id }); } else unnotify(c.uid, "like", c.id);
  refreshClip(c); popBtn(c, "like", on); window.Quests?.poke();
}
const HYPES_PER_DAY = 3;
// les Hypes reviennent à minuit, heure de Paris, comme les missions (même règle en base : check_hype, 15-rangs…sql)
const heureParis = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Paris", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" });
const recale = t => { const h = +heureParis.format(t).slice(0, 2); return h === 23 ? t + 36e5 : h === 1 ? t - 36e5 : t; }; // jours de changement d'heure
let jourP = [0, 0];
function jourParis(now = Date.now()) { if (now >= jourP[0] && now < jourP[1]) return jourP; const [h, m, s] = heureParis.format(now).split(":").map(Number), debut = recale(now - (h * 3600 + m * 60 + s) * 1e3 - now % 1e3); return jourP = [debut, recale(debut + 864e5)]; }
const hypesLeft = () => { const [debut] = jourParis(); return Math.max(0, HYPES_PER_DAY - S.clips.reduce((n, c) => n + (c.hypes || []).filter(h => h.u === S.session && !h.s && h.at >= debut).length, 0)); };
const plusDeHype = () => { const m = Math.max(1, Math.round((jourParis()[1] - Date.now()) / 6e4)); return `Tu as donné tes ${HYPES_PER_DAY} Hypes. Elles reviennent à minuit, dans ${m < 60 ? `${m} min` : `${Math.round(m / 60)} h`}`; };
/* combien il en reste : posé une seule fois sur la page (data-hy), les trois traits au-dessus de chaque bouton Hype le lisent en CSS (epure.css) */
let hyT; function majHypes() {
  const r = document.documentElement; clearTimeout(hyT); if (!S.session || S.guest) return r.removeAttribute("data-hy");
  const n = hypesLeft(); r.dataset.hy = n; $$("#feed [data-hype]").forEach(b => b.setAttribute("aria-description", n ? `Il te reste ${n} Hype${n > 1 ? "s" : ""} aujourd'hui` : "Tes Hypes reviennent à minuit"));
  hyT = setTimeout(majHypes, Math.min(jourParis()[1] - Date.now() + 1500, 2 ** 31 - 1));
}
function toggleHype(c, x, y) {
  if (c.uid === S.session) return toast("Tu ne peux pas hyper ton propre clip");
  c.hypes ||= []; const i = c.hypes.findIndex(h => h.u === S.session);
  if (i >= 0 && c.hypes[i].s) return toast("Ta Super Hype reste sur ce clip");
  if (i >= 0) { const old = c.hypes.splice(i, 1)[0]; persistClip(c); unnotify(c.uid, "hype", c.id); learn(c, -2); refreshClip(c);
    remote(!c.demo && cloud?.hype(c.id, S.session, false), () => { c.hypes.push(old); refreshClip(c); });
    return; }
  const left = hypesLeft(); if (left <= 0) return toast(plusDeHype());
  c.hypes.push({ u: S.session, at: Date.now() }); persistClip(c); learn(c, 4);
  remote(!c.demo && cloud?.hype(c.id, S.session, true), () => { c.hypes = c.hypes.filter(h => h.u !== S.session); refreshClip(c); });
  window.fx3d?.burst(x, y, "hype"); buzz([12, 40, 16]); notify(c.uid, "hype", { clipId: c.id });
  refreshClip(c); popBtn(c, "hype", true); window.Quests?.poke();
  const bt = $(`#feed .clip[data-id="${c.id}"] [data-hype]`); clearTimeout(bt?._r); if (bt) bt._r = setTimeout(() => { bt.classList.add("compte"); bt._r = setTimeout(() => bt.classList.remove("compte"), 2400); }, 1000); // l'écusson revenu, le bouton dit un instant combien il en reste
  // pas de message : il cachait l'animation et la vidéo
}
function toggleFollow(uid) {
  if (uid === S.session) return;
  if (isDemo(uid)) { const on = !DEMO.myFollows().some(f => f.to === uid); DEMO.follow(uid, on); return afterFollow(uid); }
  const i = S.follows.findIndex(f => f.from === S.session && f.to === uid);
  const compte = d => { bougeNb(uid, "a", d); bougeNb(S.session, "s", d); }; compte(i >= 0 ? -1 : 1);
  if (i >= 0) { S.follows.splice(i, 1); unnotify(uid, "follow"); } else { S.follows.push({ from: S.session, to: uid, at: Date.now() }); notify(uid, "follow"); }
  save.follows();
  const nowOn = i < 0;
  remote(cloud?.follow(S.session, uid, nowOn), () => { compte(nowOn ? -1 : 1); nowOn ? S.follows = S.follows.filter(f => !(f.from === S.session && f.to === uid)) : S.follows.push({ from: S.session, to: uid, at: Date.now() }); afterFollow(uid); });
  afterFollow(uid); window.Quests?.poke();
}
function afterFollow(uid) {
  const on = isFollowing(S.session, uid);
  $$(`[data-follow="${uid}"]`).forEach(b => { if (b.classList.contains("follow-btn")) { b.classList.toggle("on", on); b.textContent = on ? "Abonné" : "Suivre"; } else b.textContent = on ? "Abonné" : "Suivre"; });
  if (S.view === "profile") renderProfile();
  if (S.view === "search") renderSearch();
  renderSuggest();
}

// menu « ⋯ » d'un clip : un seul ouvert, fermé en touchant ailleurs ou en changeant de clip
/* « Exporter pour TikTok » (js/export.js) : la vidéo refaite en vertical avec @pseudo et carte de fin du rang */
const TIER_COLOR = { commun: "#ffffff", rare: "#4da3ff", epique: "#b97bff", legendaire: "#ffc53d" };
async function exportTikTok(c) {
  const box = document.createElement("div"); box.className = "xport"; let gone = false;
  box.innerHTML = `<div class="xp-card" role="dialog" aria-label="Exporter pour TikTok"><b>Exporter pour TikTok</b><p id="xpTxt">Préparation de la vidéo…</p><span class="xp-bar"><i id="xpBar"></i></span><div class="xp-act" id="xpAct"><button class="btn sec" data-xclose>Annuler</button></div></div>`;
  document.body.append(box);
  box.onclick = e => { if (e.target.closest("[data-xclose]") || e.target === box) { gone = true; box.remove(); } };
  try {
    const m = await import("./export.js");
    if (!m.supported()) throw new Error("unsupported");
    const t = tierOf(c), u = userById(c.uid);
    const file = await m.tiktok({ src: c.src, handle: u.handle, tier: [t[0], t[1], TIER_COLOR[t[0]]], hypes: (c.hypes || []).length, site: location.host },
      p => { if (!gone) { $("#xpBar").style.width = Math.round(p * 100) + "%"; $("#xpTxt").textContent = `Fabrication de la vidéo… ${Math.round(p * 100)} %`; } });
    if (gone) return;
    const url = URL.createObjectURL(file), share = navigator.canShare?.({ files: [file] });
    $("#xpTxt").textContent = share ? "C'est prêt. Choisis TikTok dans la liste de partage." : "C'est prêt. Enregistre la vidéo, puis publie-la sur TikTok.";
    $("#xpBar").style.width = "100%";
    $("#xpAct").innerHTML = `${share ? `<button class="btn primary" data-xshare>Partager</button>` : ""}<a class="btn ${share ? "sec" : "primary"}" href="${url}" download="${file.name}">Enregistrer</a><button class="btn sec" data-xclose>Fermer</button>`;
    $("#xpAct").querySelector("[data-xshare]")?.addEventListener("click", () => navigator.share({ files: [file], title: "Mon clip sur Klutchy" }).catch(() => {}));
  } catch (e) {
    console.warn(e); if (gone) return;
    $("#xpTxt").textContent = /unsupported/.test(e.message) ? "Ton navigateur ne sait pas fabriquer la vidéo. Essaie avec Chrome ou un iPhone à jour." : "La vidéo n'a pas pu être préparée. Réessaie dans un instant.";
  }
}
function closeMore() { $$(".acts.more").forEach(a => { a.classList.remove("more"); a.querySelector("[data-more]")?.setAttribute("aria-expanded", "false"); }); }
document.addEventListener("pointerdown", e => { if (!e.target.closest(".more-wrap")) closeMore(); }, true);
// pause au toucher, tout de suite : sur téléphone, le « click » arrive en retard (le navigateur attend de savoir si c'est un double toucher).
// On réagit dès que le doigt se lève ; deux touchers rapprochés = j'aime, et la vidéo reprend.
const TAP_SKIP = ".acts,.sound,[data-sound],.meta,.ctop,.cbot,[data-seek],.bar,.rk-badge,.rk-pop,[data-rank],button,a,[data-user],[data-follow],[data-view],[data-action]";
let tapDown = null, lastTap = null, tapAt = 0;
$("#feed").addEventListener("pointerdown", e => { tapDown = e.pointerType === "mouse" ? null : { x: e.clientX, y: e.clientY, t: performance.now() }; }, { passive: true });
$("#feed").addEventListener("pointerup", e => {
  const d = tapDown; tapDown = null; if (!d) return;
  const now = performance.now(); if (now - d.t > 450 || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 12) return;
  const sec = e.target.closest(".clip"); if (!sec || e.target.closest(TAP_SKIP)) return;
  const c = clipById(sec.dataset.id), v = sec.querySelector("video"), pl = sec.querySelector(".player"); if (!c || !v) return;
  tapAt = now;
  if (lastTap && lastTap.sec === sec && now - lastTap.t < 320 && Math.hypot(e.clientX - lastTap.x, e.clientY - lastTap.y) < 60) {
    lastTap = null; v.play().catch(() => {}); pl.classList.remove("is-paused");
    window.fx3d?.burst(e.clientX, e.clientY, "like-big");
    if (!(c.likes || []).includes(S.session)) toggleLike(c, e.clientX, e.clientY, true);
    return;
  }
  lastTap = { sec, t: now, x: e.clientX, y: e.clientY };
  if (v.paused) { v.play().catch(() => {}); pl.classList.remove("is-paused"); } else { v.pause(); pl.classList.add("is-paused"); }
});
$("#feed").addEventListener("click", e => {
  if (e.target.closest("[data-user],[data-follow],[data-view],[data-action],a[href]")) return;
  const sec = e.target.closest(".clip"); if (!sec) return; const c = clipById(sec.dataset.id); if (!c) return;
  const v = sec.querySelector("video"), pl = sec.querySelector(".player");
  const center = el => { const r = (el.querySelector(".he,.ic") || el).getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
  let b;
  if (e.target.closest(".more-menu")) setTimeout(closeMore, 0); // un choix du menu « ⋯ » le referme
  if (e.target.closest("[data-rank]")) return rankPop(sec, c);
  if (e.target.closest(".rk-pop")) return;
  if (e.target.closest("[data-sound]")) { setMuted(!S.muted); store.set("soundPref", S.muted ? "off" : "on"); return; }
  if ((b = e.target.closest("[data-like]"))) return toggleLike(c, ...center(b));
  if ((b = e.target.closest("[data-hype]"))) return toggleHype(c, ...center(b));
  if (e.target.closest("[data-comments]")) return openComments(c);
  if ((b = e.target.closest("[data-save]"))) { const list = S.saved[S.session] ||= []; toggleIn(list, c.id); save.saved(); const on = list.includes(c.id); b.classList.toggle("saved", on); b.querySelector(".ml") && (b.querySelector(".ml").textContent = on ? "Retirer des gardés" : "Garder"); learn(c, on ? 2 : -2);
    remote(!c.demo && cloud?.save(c.id, S.session, on), () => { toggleIn(list, c.id); b.classList.toggle("saved", !on); }); return toast(on ? "Ajouté à tes clips gardés" : "Retiré"); }
  if (e.target.closest("[data-share]")) return openShare(c);
  if (e.target.closest("[data-tiktok]")) return exportTikTok(c);
  if (e.target.closest("[data-game]")) { const id = e.target.closest("[data-game]").dataset.game; S.filter = { games: [id], cats: [] }; S.ex = { games: [id], cats: [] }; return setView("results"); }
  if ((b = e.target.closest("[data-more]"))) { const a = b.closest(".acts"), on = !a.classList.contains("more"); closeMore(); a.classList.toggle("more", on); b.setAttribute("aria-expanded", on); return; }
  if (e.target.closest("[data-report]")) return Mod.report("clip", c.id, `le clip de @${userById(c.uid).handle}`, c.uid);
  if (e.target.closest("[data-del]")) { return ask("Supprimer ce clip ?", "Il sera effacé pour tout le monde, avec ses commentaires et ses Hypes.", "Supprimer").then(ok => { if (!ok) return; deleteClip(c); renderFeed(); toast("Clip supprimé"); }); }
  if (e.target.closest(".acts,.meta,.ctop,.cbot,[data-seek]")) return;
  if (performance.now() - tapAt < 800) return; // déjà fait au toucher
  if (v.paused) { v.play().catch(() => {}); pl.classList.remove("is-paused"); } else { v.pause(); pl.classList.add("is-paused"); }
});
$("#feed").addEventListener("dblclick", e => {
  if (performance.now() - tapAt < 800) return; // double toucher déjà traité
  const sec = e.target.closest(".clip"); if (!sec || e.target.closest(".acts,.sound,.meta,.ctop,.cbot,[data-seek],.rk-badge,.rk-pop")) return; const c = clipById(sec.dataset.id);
  sec.querySelector("video").play().catch(() => {}); sec.querySelector(".player").classList.remove("is-paused");
  window.fx3d?.burst(e.clientX, e.clientY, "like-big");
  if (!(c.likes || []).includes(S.session)) toggleLike(c, e.clientX, e.clientY, true);
});
// fiche du rang, ancrée sous l'emblème : rang, jauge de Hype, ce qu'il manque, et l'échelle des rangs
function rankPop(sec, c) {
  const old = sec.querySelector(".rk-pop"); if (old) return closeRankPop(old);
  if (cloud?.reperes && !c.demo && !c.reperes && c.hypes?.length) { // qui l'a repéré : demandé au moment d'ouvrir la fiche
    c.reperes = true;
    return Promise.resolve(cloud.reperes(c.id)).then(async l => { connaitre(c, l); await needUser(...l.map(h => h[0].u)); }).catch(e => { c.reperes = false; console.warn(e); }).then(() => { if (sec.isConnected) { const r = c.reperes; c.reperes = true; rankPop(sec, c); c.reperes = r; } });
  }
  $$(".rk-pop").forEach(closeRankPop);
  const t = tierOf(c), hc = (c.hypes || []).length, ti = TIERS.indexOf(t), nx = TIERS[ti + 1];
  const seg = nx ? Math.min(10, nx[2] - t[2]) : 1, got = nx ? Math.round((hc - t[2]) / (nx[2] - t[2]) * seg) : 1;
  const pop = document.createElement("div"); pop.className = "rk-pop"; pop.setAttribute("role", "dialog"); pop.setAttribute("aria-label", "Rang du clip");
  pop.innerHTML = `<div class="rp-head">${rkIcon(t[0])}<div><b>${t[1]}</b><small>${hc} Hype${hc > 1 ? "s" : ""}${nx ? ` · encore ${nx[2] - hc} pour passer ${nx[1]}` : " · rang maximum"}</small></div></div>
    <span class="rp-gauge" aria-hidden="true">${Array.from({ length: seg }, (_, i) => `<i${i < got ? ' class="f"' : ""}></i>`).join("")}</span>
    ${window.Rangs?.reperes(c) || ""}<p>Chaque Hype fait monter le clip de rang.${S.guest ? "" : ` ${hypesLeft() ? `Il t'en reste ${hypesLeft()} aujourd'hui.` : "Les tiennes reviennent à minuit."}`}</p>
    <ol class="rp-ladder">${TIERS.map((x, i) => `<li class="${i === ti ? "on" : i < ti ? "done" : ""}">${rkIcon(x[0])}<span>${x[1]}</span><small>${x[2] ? `${x[2]} Hype${x[2] > 1 ? "s" : ""}` : "départ"}</small></li>`).join("")}</ol>`;
  const bd = sec.querySelector(".rk-badge"); pop.style.top = bd.offsetTop + bd.offsetHeight + 8 + "px";
  sec.querySelector(".player").appendChild(pop);
  setTimeout(() => addEventListener("pointerdown", pop._out = e => { if (!pop.contains(e.target) && !e.target.closest("[data-rank]")) closeRankPop(pop); }, true));
  $("#feed").addEventListener("scroll", pop._sc = () => closeRankPop(pop), { once: true, passive: true });
}
// des Hypes anonymes du clip deviennent celles de vrais joueurs, sans changer le total
function connaitre(c, l) {
  for (const h of l) { if (c.hypes.some(x => x.u === h[0].u)) continue;
    for (let k = 0; k < h.length; k++) { const i = c.hypes.findIndex(x => x.x); if (i >= 0) c.hypes.splice(i, 1); }
    c.hypes.push(...h); }
}
function closeRankPop(pop) {
  if (!pop || pop._closing) return; pop._closing = true; removeEventListener("pointerdown", pop._out, true); $("#feed").removeEventListener("scroll", pop._sc);
  pop.classList.add("out"); setTimeout(() => pop.parentNode && pop.parentNode.removeChild(pop), 180);
}
function deleteClip(c) {
  S.clips = S.clips.filter(x => x !== c);
  if (cloud) remote(cloud.deleteClip(c), () => { S.clips.unshift(c); });
  else { db.del(c.id); if (c.src?.startsWith("blob:")) URL.revokeObjectURL(c.src); }
  S.notifs = S.notifs.filter(n => n.clipId != c.id); save.notifs();
}

/* ---- comments ---- */
let cmClip = null, cmStop = null;
// ouvrir : les commentaires sont chargés à ce moment-là, puis suivis en direct tant que la fenêtre est ouverte
function openComments(c) {
  cmClip = c; if (c.demo || !cloud) c.cm ||= [];
  open("comments"); renderComments(); $("#cmlist").scrollTop = 0; loadComments(c);
  cmStop?.(); cmStop = !c.demo && !S.guest && cloud?.watchComments?.(c.id, m => {
    if (isBlocked(m.u) || !c.cm || c.cm.some(x => x.id === m.id)) return;
    needUser(m.u).then(() => { if (c.cm.some(x => x.id === m.id)) return; c.cm.unshift(m); c.nc = (c.nc || 0) + 1; if (cmClip === c) renderComments(); refreshClip(c); });
  }) || null;
  if (isDesk()) setTimeout(() => $("#cinput").focus(), 250); // au doigt, le clavier cachait les commentaires qu'on venait lire
}
function loadComments(c) {
  if (c.demo || !cloud?.comments) return;
  return Promise.resolve(cloud.comments(c.id, S.guest)).then(async rows => {
    if (!Array.isArray(rows)) return;
    c.cm = rows.filter(m => !isBlocked(m.u)); if (rows.length < 500) c.nc = c.cm.length;
    await needUser(...c.cm.map(m => m.u)); if (cmClip === c) renderComments(); refreshClip(c);
  }).catch(e => { console.warn(e); if (cmClip === c && !c.cm) $("#cmlist").innerHTML = `<p class="none">Les commentaires n'ont pas pu être chargés. <button class="link" data-cmretry>Réessayer</button></p>`; });
}
function renderComments() {
  const c = cmClip, n = cmCount(c), el = $("#cmlist"), top = el.scrollTop;
  $("#cTitle").textContent = n ? `${fmt(n)} commentaire${n > 1 ? "s" : ""}` : "Commentaires";
  el.innerHTML = !c.cm && n ? `<div class="loader"></div>` : c.cm?.length ? c.cm.map(m => { const u = userById(m.u), on = (m.likes || []).includes(S.session), nl = (m.likes || []).length;
    return `<div class="cm">${avatar(u, 32).replace('<span class="av', `<span data-user="${u.id}" class="av`)}<div class="body"><b data-user="${u.id}" role="link" tabindex="0">${esc(u.name)}${vb(u)}${m.u === c.uid ? "<em>Auteur</em>" : ""}</b><p>${esc(m.t)}</p><span class="cmt"><time>${ago(m.at)}</time>${cloud && !c.demo && m.u !== S.session ? `<button class="cmx" data-cmrep="${m.id}">Signaler</button>` : ""}${cloud && !c.demo && (m.u === S.session || c.uid === S.session) ? `<button class="cmx" data-cmdel="${m.id}">Supprimer</button>` : ""}${m.hidden ? `<em class="cmh">En vérification</em>` : ""}</span></div><button class="cl ${on ? "on" : ""}" data-cmlike="${m.id}" aria-label="J'aime ce commentaire" aria-pressed="${on}">${icon("heart")}${nl || ""}</button></div>`; }).join("")
    : `<div class="cm-vide"><h3>${c.uid === S.session ? "Personne n'a encore réagi" : `Dis quelque chose à @${esc(userById(c.uid).handle)}`}</h3>${c.uid === S.session ? `<p>Les réactions à ton clip arriveront ici.</p>` : `<div class="chips">${["GG", "T'as eu chaud", "Comment t'as fait ça ?"].map(x => `<button class="chip" type="button" data-cmq="${x}">${x}</button>`).join("")}</div>`}</div>`;
  el.scrollTop = top;
}
$("#cmlist").addEventListener("click", e => {
  let x;
  if ((x = e.target.closest("[data-cmq]"))) { const i = $("#cinput"); i.value = x.dataset.cmq; return i.focus(); }
  if (e.target.closest("[data-cmretry]") && cmClip) { renderComments(); return loadComments(cmClip); }
  if ((x = e.target.closest("[data-cmrep]")) && cmClip) { const m = cmClip.cm.find(y => y.id === x.dataset.cmrep); return m && Mod.report("comment", m.id, `le commentaire de @${userById(m.u).handle}`, m.u); }
  if ((x = e.target.closest("[data-cmdel]")) && cmClip) {
    const c = cmClip, i = c.cm.findIndex(y => y.id === x.dataset.cmdel), m = c.cm[i]; if (!m) return;
    const show = () => { if (cmClip === c) renderComments(); refreshClip(c); };
    return ask("Supprimer ce commentaire ?", "", "Supprimer").then(ok => { if (!ok) return;
      c.cm = c.cm.filter(y => y !== m); if (c.nc) c.nc--; show();
      remote(cloud.deleteComment(m.id).then(() => toast("Commentaire supprimé")), () => { c.cm.splice(i, 0, m); c.nc = (c.nc || 0) + 1; show(); }); });
  }
  const b = e.target.closest("[data-cmlike]"); if (!b || !cmClip) return;
  const m = cmClip.cm?.find(x => x.id === b.dataset.cmlike); if (!m) return; m.likes ||= [];
  const on = !m.likes.includes(S.session); on ? m.likes.push(S.session) : m.likes.splice(m.likes.indexOf(S.session), 1);
  persistClip(cmClip); if (on) notify(m.u, "cmlike", { clipId: cmClip.id, text: m.t.slice(0, 80) });
  remote(!cmClip.demo && cloud?.cmLike(m.id, S.session, on), () => { toggleIn(m.likes, S.session); if (cmClip) renderComments(); });
  if (on) buzz(8); renderComments();
});
$("#cform").addEventListener("submit", e => {
  e.preventDefault(); const t = $("#cinput").value.trim(); if (!t || !cmClip) return;
  const m = { id: uuid(), u: S.session, t, at: Date.now(), likes: [] }, cc = cmClip;
  (cc.cm ||= []).unshift(m); if (cc.nc != null) cc.nc++; persistClip(cc); learn(cc, 2); window.Quests?.poke();
  // refusé par le serveur : le commentaire disparaît, mais son texte revient dans le champ
  remote(!cc.demo && cloud?.comment(cc.id, S.session, m), () => { cc.cm = cc.cm.filter(x => x !== m); if (cc.nc) cc.nc--; refreshClip(cc); if (cmClip === cc) { renderComments(); if (!$("#cinput").value) $("#cinput").value = t; } });
  notify(cmClip.uid, "comment", { clipId: cmClip.id, text: t.slice(0, 80) });
  $("#cinput").value = ""; renderComments(); $("#cmlist").scrollTop = 0; refreshClip(cmClip);
});

/* ---- share to conversations ---- */
let shClip = null, shPick = [];
function openShare(c) { shClip = c; shPick = []; $("#shSearch").value = ""; $("#shNative").classList.toggle("hidden", !navigator.share); renderShare(); open("share"); }
function renderShare() {
  const q = $("#shSearch").value, convs = myConvos().filter(cv => cv.group && (!q || norm(convTitle(cv)).includes(norm(q))));
  const dmWith = new Set(myConvos().filter(c => !c.group).map(c => c.members.find(m => m !== S.session)));
  joueursServeur(q, () => { if ($("#shSearch").value === q && $("#share").classList.contains("open")) renderShare(); });
  const users = searchUsers(q, [S.session]).filter(u => !u.demo).sort((a, b) => (dmWith.has(b.id) ? 1 : 0) - (dmWith.has(a.id) ? 1 : 0));
  const row = (key, av, title, sub) => `<button class="urow ${shPick.includes(key) ? "on" : ""}" data-key="${key}">${av}<span class="t">${esc(title)}<small>${esc(sub)}</small></span><span class="ck"></span></button>`;
  $("#shList").innerHTML = [...convs.map(c => row("c:" + c.id, convAvatar(c, 36), convTitle(c), `Groupe · ${c.members.length} membres`)), ...users.map(u => row("u:" + u.id, avatar(u, 36), u.name, "@" + u.handle))].join("")
    || `<p class="none">Personne à qui l'envoyer pour l'instant.</p>`;
  $("#shSend").disabled = !shPick.length; $("#shSend").textContent = shPick.length > 1 ? `Envoyer (${shPick.length})` : "Envoyer";
}
$("#shList").onclick = e => { const b = e.target.closest("[data-key]"); if (!b) return; toggleIn(shPick, b.dataset.key); renderShare(); };
$("#shSearch").addEventListener("input", renderShare);
// lien partagé : par le relais (aperçu propre au clip : couverture, @pseudo, rang), qui renvoie vers l'appli
const MEDIA_URL = (window.RESPAWN_CONFIG?.mediaUrl || "").replace(/\/$/, "");
const clipUrl = c => MEDIA_URL && !c.demo ? `${MEDIA_URL}/c/${c.id}${refQ()}` : location.origin + location.pathname + refQ() + "#clip-" + c.id;
$("#shCopy").onclick = () => { navigator.clipboard?.writeText(clipUrl(shClip)).catch(() => {}); learn(shClip, 1); toast("Lien copié"); };
// partager vers les autres applis du téléphone (WhatsApp, Instagram, Snap…) : le lien ouvre le clip, même sans compte
async function shareNative(c) {
  const u = userById(c.uid), g = gameById(c.game);
  try { await navigator.share({ title: `Un clip de @${u.handle} sur Klutchy`, text: c.cap ? `${c.cap} · ${g.name}` : `${g.name} · un clip de @${u.handle} sur Klutchy`, url: clipUrl(c) }); learn(c, 1.5); return true; }
  catch (e) { return false; }
}
function shareOut(c) {
  if (navigator.share) return shareNative(c);
  navigator.clipboard?.writeText(clipUrl(c)).catch(() => {}); toast("Lien copié");
}
$("#shNative").onclick = async () => { if (await shareNative(shClip)) close("share"); };
$("#shSend").onclick = () => {
  shPick.forEach(k => { const [t, id] = k.split(":"); const cv = t === "c" ? S.convos.find(c => c.id === id) : getOrCreateDM(id); sendMsg(cv, "", shClip.id); });
  learn(shClip, 1.5); close("share"); toast(shPick.length > 1 ? `Envoyé à ${shPick.length} conversations` : "Envoyé"); renderBadges();
};

/* ================= navigation ================= */
const FEEDS = ["feed", "following", "results", "single"];
function setView(v, opts = {}) {
  if (S.guest && GUEST_WHY[v === "me" ? "me" : v]) return askAccount(GUEST_WHY[v], () => setView(v, opts));
  const fromView = S.view;
  if (!opts.push && !opts.pop && !opts.keepStack && v !== "single") NAV.stack.length = 0;
  if (v === "me") { S.profileUid = S.session; S.profileTab = "clips"; v = "profile"; }
  if (!["results", "single"].includes(v) && FEEDS.concat("explore").includes(v)) S.prev = v;
  S.view = v; window.smoothScroll?.reset();
  const tab = v === "results" ? "explore" : v === "single" ? S.prev : v === "profile" && S.profileUid === S.session ? "me" : v;
  $$("[data-view]").forEach(b => { if (b.closest(".nav,.tabbar,.topbar,.seg")) b.classList.toggle("on", b.dataset.view === tab || (b.dataset.also || "").split(",").includes(tab)); });
  const isFeed = FEEDS.includes(v), isInbox = ["activity", "messages", "hubs"].includes(v);
  $$(".spage").forEach(el => el.classList.toggle("hidden", el.id !== "p-" + v));
  $("#search").classList.toggle("hidden", v !== "search"); if (v === "search") { renderSearch(); setTimeout(() => $("#sInput").focus(), 30); }
  $("#feed").classList.toggle("hidden", !isFeed); $("#explore").classList.toggle("hidden", v !== "explore"); $("#profile").classList.toggle("hidden", v !== "profile"); $("#inbox").classList.toggle("hidden", !isInbox);
  $("#topbar").classList.toggle("hidden", !(isFeed || v === "explore")); $("#filterbar").classList.toggle("hidden", !(v === "results" || v === "single"));
  $("#app").classList.toggle("wide", v === "profile" || isInbox);
  if (!isFeed) { if (active) leaveClip(active); active = null; $$(".feed video").forEach(x => x.pause()); }
  const shown = viewEl(v), slide = !isDesk() && !reducedMotion() && fromView && fromView !== v;
  if (opts.push && slide) navPush(shown, fromView);
  else if (opts.pop && slide) {} // goBack() anime lui-même
  else if (NAV.anim === "back" && slide) shown.animate([{ transform: "translateX(-30%)", opacity: .4 }, { transform: "none", opacity: 1 }], { duration: 380, easing: NAV_EASE });
  else viewEnter(shown, fromView, v, opts.push ? 1 : opts.pop ? -1 : 0);
  NAV.anim = "";
  if (isFeed && !opts.keep) renderFeed(); if (v === "explore") renderExplore(); if (v === "profile") renderProfile(); if (v === "classement") renderRanking();
  if (isInbox) renderInbox(v, opts);
  if (v === "results") { const f = S.filter, parts = [...f.games.map(id => gameById(id).name), ...f.cats.map(id => catById(id).name)]; $("#filterText").innerHTML = `Filtré : <b>${esc(parts.join(" · "))}</b>`; $("#filterEdit").classList.remove("hidden"); }
  window.Social?.render(v); window.Quests?.render(v); window.Desktop?.layout(v);
  if (v === "single") {
    const c = clipById(S.single); $("#filterText").innerHTML = S.singleLabel && (S.singleList || []).includes(S.single) ? S.singleLabel : c ? `Clip de <b>@${esc(userById(c.uid).handle)}</b>` : "Clip"; $("#filterEdit").classList.add("hidden");
    // on arrive directement sur le clip touché ; les autres sont au-dessus et en dessous, à portée de swipe
    const el = !opts.keep && [...$$("#feed .clip")].find(x => x.dataset.id === S.single); if (el) $("#feed").scrollTop = el.offsetTop;
  }
}
/* Arrivée d'un écran (20 décembre 2026) : il glisse un peu depuis le côté de son onglet (à droite si l'onglet est à droite
   de celui qu'on quitte), en fondu, sur le compositeur (transform et opacity, Web Animations), sans forcer de mise en page.
   Un nouvel écran avant la fin reprend depuis là où en est l'ancien mouvement (interruptible). Réduire les animations : fondu court. */
const VIEW_ORDER = ["following", "explore", "feed", "results", "single", "classement", "hubs", "hub", "chan", "voice", "messages", "activity", "lobbies", "lobby", "quests", "profile", "search"];
function viewEnter(el, from, to, sens = 0) {
  if (!el) return;
  const a = VIEW_ORDER.indexOf(from), b = VIEW_ORDER.indexOf(to);
  const dir = sens || (a < 0 || b < 0 || a === b ? 0 : Math.sign(b - a));
  // reprise sans saut : on part de l'état affiché par l'animation en cours, s'il y en a une
  const run = el.getAnimations().filter(x => x.id === "vin"), cs = run.length ? getComputedStyle(el) : null;
  const de = cs ? { transform: cs.transform === "none" ? "none" : cs.transform, opacity: +cs.opacity } : null;
  run.forEach(x => x.cancel());
  el.classList.remove("view-in");
  if (reducedMotion()) { el.animate([{ opacity: de ? de.opacity : .4 }, { opacity: 1 }], { duration: 160, easing: "ease-out" }).id = "vin"; return; }
  const d = isDesk() ? 16 : 26;
  const debut = de || (dir ? { transform: `translateX(${dir * d}px)`, opacity: .35 } : { transform: "translateY(8px)", opacity: .35 });
  el.animate([debut, { transform: "none", opacity: 1 }], { duration: isDesk() ? 240 : 280, easing: "cubic-bezier(.22,1,.36,1)" }).id = "vin";
  // les éléments du contenu arrivent en léger décalé (classe .anim, voir recadrage.css) : posée avant le rendu, elle
  // anime les éléments neufs sans avoir à forcer une mise en page
  el.classList.add("anim"); clearTimeout(el._a); el._a = setTimeout(() => el.classList.remove("anim"), 600);
}
// list : les clips de la grille d'où on vient (dans l'ordre), pour pouvoir passer de l'un à l'autre en swipant
function openClip(id, list = null, label = "") { S.single = id; S.singleList = list; S.singleLabel = label; setView("single"); }

/* ---- Classement (Arène) : les clips les plus hypés sur la période choisie, podium pour les trois premiers ---- */
const RK_PER = [["jour", "Jour", DAY], ["semaine", "Semaine", 7 * DAY], ["saison", "Saison", 0], ["jeux", "Mes jeux", 0]];
/* Le Classement est calculé par la base (fonction « classement », supabase/12-classement.sql) : il compte tous les clips, même ceux
   qui ne sont pas chargés sur le téléphone. En attendant la réponse, ou si la fonction n'existe pas, on le calcule sur les clips chargés. */
S.rkSrv = {};
const myRankGames = () => new Set([...Object.keys(myTaste().games || {}).filter(k => myTaste().games[k] > 0), ...S.clips.filter(c => c.uid === S.session).map(c => c.game)]);
function fetchRanking(per) {
  if (!cloud?.ranking) return; const k = S.rkSrv[per];
  if (k && (k.loading || Date.now() - k.at < 60e3)) return;
  const win = (RK_PER.find(p => p[0] === per) || RK_PER[1])[2], jeux = per === "jeux" ? [...myRankGames()] : null;
  if (jeux && !jeux.length) return;
  S.rkSrv[per] = { ...(k || {}), loading: true, at: k?.at || 0 };
  cloud.ranking(win ? new Date(Date.now() - win).toISOString() : null, jeux)
    .then(async rows => { await avoirClips(rows.map(r => r.clip_id)); S.rkSrv[per] = { at: Date.now(), rows }; if (S.view === "classement" && (S.rkPer || "semaine") === per) renderRanking(); window.Desktop?.cote?.(); })
    .catch(e => { console.warn(e); S.rkSrv[per] = { at: Date.now(), rows: null }; });
}
function rankingList(per) {
  const srv = S.rkSrv[per]?.rows;
  if (srv) return srv.map(r => ({ c: clipById(r.clip_id), hs: Number(r.hypes) })).filter(x => x.c && !x.c.hidden && !isBlocked(x.c.uid)).slice(0, 30);
  const now = Date.now(), win = (RK_PER.find(p => p[0] === per) || RK_PER[1])[2];
  const mine = myRankGames();
  return S.clips.filter(c => !c.demo && (per !== "jeux" || mine.has(c.game)))
    .map(c => { const hs = (c.hypes || []).filter(h => !win || now - (h.at || c.created || 0) < win).length; return { c, hs, fresh: !win || now - (c.created || 0) < win }; })
    .filter(x => x.hs > 0 || x.fresh)
    .sort((a, b) => b.hs - a.hs || likeCount(b.c) - likeCount(a.c) || (b.c.views || 0) - (a.c.views || 0))
    .slice(0, 30);
}
function renderRanking() {
  const el = $("#p-classement"); if (!el) return;
  const defi = !!window.Defi?.pret(), per = defi || S.rkPer !== "defi" ? S.rkPer || (defi ? "defi" : "semaine") : "semaine", surDefi = per === "defi";
  const list = surDefi ? [] : rankingList(per), ids = list.map(x => x.c.id); if (!surDefi) fetchRanking(per); else Defi.charge(true);
  const tabs = `<div class="rk-tabs" role="tablist">${(defi ? [["defi", "Défi"]] : []).concat(RK_PER).map(p => `<button role="tab" data-rkper="${p[0]}" class="${p[0] === per ? "on" : ""}">${p[1]}</button>`).join("")}</div>`;
  const pod = (x, n) => { if (!x) return `<button class="pod-c empty n${n}" data-action="upload" aria-label="Place ${n} libre : publier un clip"><b class="pod-n">${n}</b><span>À prendre</span></button>`; const t = tierOf(x.c), u = userById(x.c.uid);
    return `<button class="pod-c n${n} t-${t[0]}" data-rkopen="${x.c.id}"><span class="pod-m">${thumbMedia(x.c)}</span>${rkFrame(t)}<i class="rk-em" aria-hidden="true">${rkIcon(t[0])}</i><span class="pod-t"><b class="pod-n">${n}</b><span class="pod-cap">${esc(x.c.cap || gameById(x.c.game).name)}</span><small>${icon("bolt")}${x.hs} · @${esc(u.handle)}</small></span></button>`; };
  const row = (x, i) => { const u = userById(x.c.uid), g = gameById(x.c.game), t = tierOf(x.c);
    return `<button class="rk-row t-${t[0]}" data-rkopen="${x.c.id}"><b class="rk-no">${i + 1}</b><span class="rk-th">${thumbMedia(x.c)}</span><span class="rk-tx"><b>${esc(x.c.cap || g.name)}</b><small>@${esc(u.handle)} · ${esc(g.name)}</small></span><span class="rk-hy">${icon("bolt")}${x.hs}</span></button>`; };
  const body = surDefi ? Defi.page() : list.length
    ? `<div class="podium">${pod(list[1], 2)}${pod(list[0], 1)}${pod(list[2], 3)}</div>${list.length > 3 ? `<div class="rk-list">${list.slice(3).map((x, i) => row(x, i + 3)).join("")}</div>` : `<div class="rk-libre"><h3>${list.length === 3 ? "Personne derrière le podium" : list.length === 2 ? "Une place encore libre" : "Deux places encore libres"}</h3><p>Le classement compte les Hypes. ${list.length === 3 ? "Un clip hypé entre tout de suite." : "Une seule suffit pour monter sur le podium."}</p><button class="btn primary" data-action="upload">Publier un clip</button></div>`}`
    : `<div class="empty">${icon("trophy")}<h2>${per === "jeux" ? "Rien sur tes jeux pour l'instant" : "Pas encore de classement"}</h2><p>${per === "jeux" ? "Aime ou poste des clips de tes jeux : le classement s'en souviendra." : "Les clips qui reçoivent des Hypes montent ici. Donne les tiennes depuis Pour toi."}</p><button class="btn primary" data-view="feed">Aller sur Pour toi</button></div>`;
  el.innerHTML = `<h2 class="title">Classement</h2>${tabs}${body}`;
  el.onclick = e => {
    const t = e.target.closest("[data-rkper]"); if (t) { S.rkPer = t.dataset.rkper; renderRanking(); return; }
    if (surDefi) return; // ses boutons sont écoutés dans js/defi.js
    const o = e.target.closest("[data-rkopen]"); if (o) { S.back = "classement"; openClip(o.dataset.rkopen, ids, `Classement · <b>${esc(RK_PER.find(p => p[0] === per)[1])}</b>`); }
  };
}
const gridIds = (t, attr) => [...t.closest(".grid,.cgrid,section,div").querySelectorAll(`[${attr}]`)].map(x => x.getAttribute(attr));
function viewEl(v) { return FEEDS.includes(v) ? $("#feed") : v === "explore" ? $("#explore") : v === "profile" ? $("#profile") : v === "search" ? $("#search") : $("#p-" + v) || $("#inbox"); }
function openProfile(uid) {
  if (S.view === "profile" && S.profileUid === uid) return;
  NAV.stack.push({ v: S.view, uid: S.profileUid, tab: S.profileTab, single: S.single, back: S.back, top: viewEl(S.view)?.scrollTop || 0 });
  if (NAV.stack.length > 20) NAV.stack.shift();
  S.profileUid = uid; S.profileTab = "clips"; setView("profile", { push: true });
}
// la vue qu'on quitte reste visible dessous le temps que la nouvelle glisse par-dessus
function navShowUnder(under, fromView) {
  const tb = FEEDS.includes(fromView) || fromView === "explore" ? $("#topbar") : null;
  [under, tb].forEach(e => { if (e) { e.classList.remove("hidden"); e.classList.add("nav-under"); } });
  return [under, tb].filter(Boolean);
}
function navTidy(els) {
  els.forEach(e => { e.getAnimations().forEach(a => a.cancel()); e.style.transform = ""; e.classList.remove("nav-under", "nav-top"); if (e.id !== "topbar" && e !== viewEl(S.view)) e.classList.add("hidden"); });
  $("#topbar").classList.toggle("hidden", !(FEEDS.includes(S.view) || S.view === "explore"));
}
function navPush(shown, fromView) {
  const under = viewEl(fromView);
  if (under === shown) return shown.animate([{ transform: "translateX(34%)", opacity: 0 }, { transform: "none", opacity: 1 }], { duration: 380, easing: NAV_EASE });
  const els = navShowUnder(under, fromView); shown.classList.add("nav-top");
  const o = { duration: 440, easing: NAV_EASE };
  els.forEach(e => e.animate([{ transform: "none" }, { transform: "translateX(-26%)" }], { ...o, fill: "forwards" }));
  const a = shown.animate([{ transform: "translateX(100%)" }, { transform: "none" }], o);
  navDone(a, o.duration, () => navTidy([...els, shown]));
}
// retour : la page du dessus repart vers la droite (en continuant le geste du doigt s'il y en a un)
function goBack(dx = 0) {
  const st = NAV.stack.pop(); if (!st) return false;
  const from = S.view, cur = viewEl(from);
  if (st.v === "profile") { S.profileUid = st.uid; S.profileTab = st.tab; }
  S.back = st.back; if (st.single) S.single = st.single;
  setView(st.v, { pop: true, keep: FEEDS.includes(st.v) && !!$("#feed .clip") });
  const to = viewEl(st.v); to.scrollTop = st.top;
  if (isDesk() || reducedMotion()) { navTidy([cur, to]); return true; }
  if (to === cur) { cur.style.transform = ""; to.animate([{ transform: "translateX(-30%)", opacity: .4 }, { transform: "none", opacity: 1 }], { duration: 380, easing: NAV_EASE }); return true; }
  const w = cur.offsetWidth || innerWidth, p = Math.min(1, Math.max(0, dx / w)), o = { duration: Math.round(400 - 180 * p), easing: dx ? "cubic-bezier(.2,.7,.3,1)" : NAV_EASE };
  const els = navShowUnder(to, st.v); cur.classList.remove("hidden"); cur.classList.add("nav-top");
  [...els, cur].forEach(e => e.style.transform = "");
  els.forEach(e => e.animate([{ transform: `translateX(${-26 * (1 - p)}%)` }, { transform: "none" }], o));
  const a = cur.animate([{ transform: `translateX(${dx}px)` }, { transform: "translateX(100%)" }], { ...o, fill: "forwards" });
  navDone(a, o.duration, () => navTidy([...els, cur]));
  return true;
}
$("#filterEdit").onclick = () => setView("explore");
$("#newPill").onclick = () => { if (active) markSeen(active.dataset.id); renderFeed(); };
$("#filterClear").onclick = () => {
  if (S.view === "results") { S.filter = null; S.ex = { games: [], cats: [] }; return setView("feed"); }
  const to = S.back || S.prev; S.back = null; setView(to, { keepStack: to === "profile" });
};

document.addEventListener("click", e => {
  let t;
  if ((t = e.target.closest("[data-follow]"))) { e.stopPropagation(); return toggleFollow(t.dataset.follow); }
  if ((t = e.target.closest("[data-user]"))) { const id = t.dataset.user; if (id === "gone") return; close("comments"); close("groupinfo"); return openProfile(id); }
  if ((t = e.target.closest("[data-view]"))) { if (t.dataset.view === "feed") freshFeed(); return setView(t.dataset.view); }
  if ((t = e.target.closest("[data-action]"))) {
    const a = t.dataset.action;
    if (a === "upload") return openUpload(); if (a === "addgame") return openAddGame(); if (a === "account") return open("account"); if (a === "accounts") return openAccounts();
    if (a === "editprof") { close("account"); return openEditProfile(); } if (a === "newchat") return openNewChat();
  }
  if ((t = e.target.closest("[data-close]"))) return close(t.dataset.close);
  if (e.target.classList.contains("scrim") && !e.target.classList.contains("locked")) close(e.target.id);
});


/* ================= search ================= */
S.sq = ""; S.stab = "all"; S.exGenre = ""; S.exLimit = 48;
const STOP = new Set(["amp", "lt", "gt", "quot"]);
const toks = q => norm(q.trim()).replace(/[@#]/g, " ").split(/\s+/).filter(Boolean);
const hits = (text, ts) => { const t = norm(text); return ts.every(k => t.includes(k)); };
function hl(s, ts) { // highlight matched words (accent-insensitive)
  let out = esc(s); const n = norm(out);
  const marks = []; ts.filter(k => k.length > 1 && !STOP.has(k)).forEach(k => { let i = n.indexOf(k); while (i >= 0) { marks.push([i, i + k.length]); i = n.indexOf(k, i + k.length); } });
  if (!marks.length || n.length !== out.length) return out;
  marks.sort((a, b) => b[0] - a[0]).reduce((end, [a, b]) => { if (b > end) return end; out = out.slice(0, a) + "<mark>" + out.slice(a, b) + "</mark>" + out.slice(b); return a; }, Infinity);
  return out;
}
const clipText = c => { const u = userById(c.uid), g = gameById(c.game); return [c.cap, g.name, g.genre, catById(c.cat).name, u.name, u.handle].join(" "); };
const recents = () => (store.get("recent", {})[S.session] || []);
function addRecent(q) { q = q.trim(); if (!q) return; const all = store.get("recent", {}); all[S.session] = [q, ...(all[S.session] || []).filter(x => norm(x) !== norm(q))].slice(0, 8); store.set("recent", all); }
function delRecent(q) { const all = store.get("recent", {}); all[S.session] = (all[S.session] || []).filter(x => x !== q); store.set("recent", all); }
function clipTile(c, ts = []) {
  const u = userById(c.uid), hc = (c.hypes || []).length;
  return `<button class="ctile" data-sclip="${c.id}"><span class="v t-${tierOf(c)[0]}">${thumbMedia(c)}${rkFrame(tierOf(c))}${hc ? `<span class="ghype">Hypé ×${hc}</span>` : ""}<span class="gstat">${icon("heart")}${fmt(likeCount(c))}</span></span>
    <p>${c.cap ? hl(c.cap, ts) : `<span style="color:var(--muted)">${esc(gameById(c.game).name)}</span>`}</p><small>${avatar(u, 18)}@${hl(u.handle, ts)} · ${esc(gameById(c.game).name)}</small></button>`;
}
function userRow(u, ts = []) {
  const f = isFollowing(S.session, u.id);
  return `<div class="urow" data-user="${u.id}" role="link" tabindex="0" style="cursor:pointer">${avatar(u, 48)}<span class="t">${hl(u.name, ts)}<small>@${hl(u.handle, ts)}${followers(u.id) === undefined ? "" : ` · ${fmt(followers(u.id))} abonné${followers(u.id) > 1 ? "s" : ""}`}${u.bio ? " · " + esc(u.bio) : ""}</small></span>${u.id === S.session ? "" : `<button class="btn ${f ? "sec" : "primary"} sm" data-follow="${u.id}">${f ? "Abonné" : "Suivre"}</button>`}</div>`;
}
function renderSearch() {
  const q = S.sq, ts = toks(q); $("#sInput").value = q; $("#sClear").classList.toggle("hidden", !q);
  const body = $("#sBody"), tabs = $("#sTabs"), enCours = joueursServeur(q, () => { if (S.view === "search" && S.sq === q) renderSearch(); });
  if (!ts.length) {
    tabs.innerHTML = ""; tabs.classList.add("hidden");
    const rec = recents();
    const trend = allGames().slice(0, 300).map((g, i) => ({ g, s: S.clips.filter(c => c.game === g.id).reduce((s, c) => s + 1 + hypeScore(c) * 2, 0) + (g.isNew ? .5 : 0) - i / 300 })).sort((a, b) => b.s - a.s).slice(0, 12).map(x => x.g);
    const people = S.users.filter(u => u.id !== S.session && !u.banned).sort(parAbonnes).slice(0, 10);
    body.innerHTML = `<div class="sres">
      ${rec.length ? `<h4>Recherches récentes</h4><div class="recent">${rec.map(r => `<div data-recent="${esc(r)}">${icon("search")}<span>${esc(r)}</span><button data-delrecent="${esc(r)}" aria-label="Retirer">✕</button></div>`).join("")}</div>` : ""}
      <h4>Jeux en tendance</h4><div class="trend-chips">${trend.map(g => `<button data-sgame="${g.id}"><span class="mini">${art(g)}</span>${esc(g.name)}</button>`).join("")}</div>
      ${people.length ? `<h4>Joueurs</h4><div class="people">${people.map(u => `<button data-user="${u.id}">${avatar(u, 56)}<span>@${esc(u.handle)}</span></button>`).join("")}</div>` : ""}
    </div>`;
    return;
  }
  const users = S.users.filter(u => hits([u.name, u.handle, u.bio, Object.values(u.tags || {}).join(" ")].join(" "), ts)).sort(parAbonnes);
  const clips = S.clips.filter(c => hits(clipText(c), ts)).sort((a, b) => (hypeScore(b) * 3 + likeCount(b) * .3 + b.created / 1e12) - (hypeScore(a) * 3 + likeCount(a) * .3 + a.created / 1e12));
  const games = allGames().filter(g => hits(g.name + " " + g.genre, ts));
  const T = [["all", "Tout", users.length + clips.length + games.length], ["users", "Joueurs", users.length], ["clips", "Clips", clips.length], ["games", "Jeux", games.length]];
  tabs.classList.remove("hidden");
  tabs.innerHTML = T.map(([k, l, n]) => `<button data-stab="${k}" class="${S.stab === k ? "on" : ""}">${l}<span>${n}</span></button>`).join("");
  const sec = (title, tab, n, html) => n ? `<h4>${title}${S.stab === "all" && n > (tab === "users" ? 3 : 6) ? `<button data-stab="${tab}">Tout voir (${n})</button>` : ""}</h4>${html}` : "";
  const lim = (arr, n) => S.stab === "all" ? arr.slice(0, n) : arr;
  let html = "";
  if (S.stab === "all" || S.stab === "users") html += sec("Joueurs", "users", users.length, `<div class="ulist">${lim(users, 3).map(u => userRow(u, ts)).join("")}</div>`);
  if (S.stab === "all" || S.stab === "clips") html += sec("Clips", "clips", clips.length, `<div class="cgrid">${lim(clips, 6).map(c => clipTile(c, ts)).join("")}</div>`);
  if (S.stab === "all" || S.stab === "games") html += sec("Jeux", "games", games.length, `<div class="covers" id="sGames">${(S.stab === "all" ? games.slice(0, 6) : games.slice(0, 90)).map(g => coverHTML(g, false, false)).join("")}</div>`);
  body.innerHTML = `<div class="sres">${html || (enCours ? `<div class="loader"></div>` : "") || `<div class="empty" style="min-height:40vh">${icon("search")}<h2>Aucun résultat pour « ${esc(q.trim())} »</h2><p>Vérifie l'orthographe, ou cherche un jeu, un pseudo, un type de clip comme « clutch » ou « fail ».</p></div>`}</div>`;
  const sg = $("#sGames"); if (sg) tilt(sg);
}
$("#sInput").addEventListener("input", e => { S.sq = e.target.value; if (!toks(S.sq).length) S.stab = "all"; renderSearch(); });
$("#sForm").addEventListener("submit", e => { e.preventDefault(); addRecent(S.sq); $("#sInput").blur(); });
$("#sClear").onclick = () => { S.sq = ""; S.stab = "all"; renderSearch(); $("#sInput").focus(); };
$("#search").addEventListener("click", e => {
  let t;
  if ((t = e.target.closest("[data-delrecent]"))) { e.stopPropagation(); delRecent(t.dataset.delrecent); return renderSearch(); }
  if ((t = e.target.closest("[data-recent]"))) { S.sq = t.dataset.recent; return renderSearch(); }
  if ((t = e.target.closest("[data-stab]"))) { S.stab = t.dataset.stab; $("#search").scrollTop = 0; return renderSearch(); }
  if (e.target.closest("[data-user],[data-follow]")) { addRecent(S.sq); return; }
  if ((t = e.target.closest("[data-sclip]"))) { addRecent(S.sq); S.back = "search"; return openClip(t.dataset.sclip, gridIds(t, "data-sclip"), `Résultats pour <b>${esc(S.sq || "")}</b>`); }
  if ((t = e.target.closest("[data-sgame],.cover[data-id]"))) { addRecent(S.sq); const id = t.dataset.sgame || t.dataset.id; S.filter = { games: [id], cats: [] }; S.ex = { games: [id], cats: [] }; return setView("results"); }
});
document.addEventListener("keydown", e => { if (e.key === "/" && me() && !/INPUT|TEXTAREA/.test(document.activeElement.tagName) && !$$(".scrim.open").length) { e.preventDefault(); setView("search"); } });

/* ================= explore ================= */
function renderExplore() {
  const q = $("#exSearch").value, el = $("#exGames");
  const genres = topGenres();
  $("#exGenres").innerHTML = [["", "Tous"], ...genres.map(g => [g, g])].map(([k, l]) => `<button class="chip ${S.exGenre === k ? "on" : ""}" data-genre="${esc(k)}">${esc(l)}</button>`).join("");
  let list = searchGames(q); if (S.exGenre) list = list.filter(g => g.genre === S.exGenre || (g.tags || []).includes(S.exGenre));
  const picked = S.ex.games.map(gameById).filter(g => g.name), rest = list.filter(g => !S.ex.games.includes(g.id));
  const shown = (q || S.exGenre ? list : picked.concat(rest)).slice(0, S.exLimit);
  el.innerHTML = shown.map(g => coverHTML(g, S.ex.games.includes(g.id))).join("") + (list.length > S.exLimit ? "" : addCardHTML());
  $("#exMore").classList.toggle("hidden", list.length <= S.exLimit);
  $("#exCount").textContent = `${fmt(list.length)} jeu${list.length > 1 ? "x" : ""}`;
  tilt(el);
  if (q.trim()) joueursServeur(q, () => { if (S.view === "explore" && $("#exSearch").value === q) renderExplore(); });
  const people = q.trim() ? searchUsers(q).slice(0, 12) : [];
  $("#exPeopleWrap").classList.toggle("hidden", !people.length);
  $("#exPeople").innerHTML = people.map(u => `<button data-user="${u.id}">${avatar(u, 56)}<span>@${esc(u.handle)}</span></button>`).join("");
  chipCats($("#exCats"), S.ex.cats, id => { toggleIn(S.ex.cats, id); updateExCta(); });
  updateExCta();
}
$("#exGames").onclick = e => {
  if (e.target.closest("[data-add]")) return openAddGame(id => { S.ex.games.push(id); renderExplore(); });
  const c = e.target.closest(".cover"); if (!c) return; toggleIn(S.ex.games, c.dataset.id); c.classList.toggle("on"); updateExCta();
};
$("#exSearch").addEventListener("input", () => { S.exLimit = 48; renderExplore(); });
$("#exGenres").onclick = e => { const b = e.target.closest("[data-genre]"); if (!b) return; S.exGenre = b.dataset.genre; S.exLimit = 48; renderExplore(); };
// load 48 more covers when the end of the grid scrolls into view
new IntersectionObserver(es => { if (es[0].isIntersecting && S.view === "explore") { S.exLimit += 48; renderExplore(); } }, { rootMargin: "400px" }).observe($("#exMore"));
let _genres = null;
function topGenres() {
  if (_genres) return _genres;
  const n = {}; CATALOG.forEach(g => { if (g.genre) n[g.genre] = (n[g.genre] || 0) + 1; });
  return (_genres = Object.entries(n).sort((a, b) => b[1] - a[1]).slice(0, 16).map(x => x[0]));
}
function updateExCta() {
  const f = S.ex, n = S.clips.filter(c => (!f.games.length || f.games.includes(c.game)) && (!f.cats.length || f.cats.includes(c.cat))).length, none = !f.games.length && !f.cats.length;
  $("#exGo").textContent = none ? "Choisis un jeu ou un type" : `Voir ${n} clip${n > 1 ? "s" : ""}`; $("#exGo").disabled = none; $(".ex-cta").classList.toggle("vide", none);
}
$("#exReset").onclick = () => { S.ex = { games: [], cats: [] }; $("#exSearch").value = ""; renderExplore(); };
$("#exGo").onclick = () => { S.filter = { games: [...S.ex.games], cats: [...S.ex.cats] }; setView("results"); };

/* ================= profile ================= */
/* Ce que l'appli n'a pas encore : le profil à jour, ses nombres d'abonnés, ses clips plus anciens que les 500 chargés, et selon
   l'onglet les clips gardés ou hypés. Vrai si la liste de l'onglet attend encore sa réponse. */
const PROFIL = new Map(), HY = new Map(); // HY : clips hypés par un joueur → { m: clip → parmi les 3 premiers }
function chargerProfil(uid) {
  if (!cloud?.joueurs || !UUID.test(uid || "")) return false;
  const o = S.profileTab, k = uid + ":" + o, d = PROFIL.get(k); if (d && (d.attend || Date.now() - d.at < 6e4)) return !!d.attend && o !== "inv";
  const mine = uid === S.session, e = { at: Date.now(), attend: o === "hyped" || o === "saved" || !!S.tronque }, avant = photo(uid); PROFIL.set(k, e);
  const liste = o === "hyped" ? Promise.resolve(cloud.hypesJoueur(uid)).then(l => { HY.set(uid, { m: new Map(l.map(r => [r.c, r.premier])) }); return avoirClips(l.map(r => r.c)); })
    : o === "saved" ? avoirClips(S.saved[S.session] || []) : S.tronque ? Promise.resolve(cloud.clipsDe(uid, S.session)).then(ajouterClips) : null;
  Promise.all([compter(uid), mine ? null : Promise.resolve(cloud.joueurs([uid], S.guest)).then(connus), liste]).catch(x => console.warn(x))
    .then(() => { const a = e.attend; e.attend = false; if (S.view === "profile" && S.profileUid === uid && S.profileTab === o && (a || photo(uid) !== avant)) renderProfile();
      else if (S.view === "profile" && S.profileUid === uid) $$("#profile .pstats b").slice(0, 2).forEach((b, i) => b.textContent = nbTxt([followers, followingCount][i](uid))); }); // seuls les nombres ont changé : la page ne clignote pas
  return e.attend;
}
const photo = uid => JSON.stringify(S.users.find(u => u.id === uid));
// des profils reçus de la base : les nouveaux s'ajoutent, les autres sont remis à jour
function connus(l) { l.forEach(u => { const p = S.users.find(x => x.id === u.id); p ? Object.assign(p, u) : S.users.push(u); }); }
function ajouterClips({ clips, users }) { connus(users); clips.forEach(c => { if (!c.hidden && !isBlocked(c.uid) && !clipById(c.id) && c.created <= Date.now() + 6e4) S.clips.push(c); }); }
const CLIP_VU = new Set(); // déjà demandés : un clip effacé ou masqué ne doit pas l'être à chaque affichage
function avoirClips(ids) {
  const l = ids.filter(id => !clipById(id) && !CLIP_VU.has(id)); if (!l.length || !cloud?.clips) return Promise.resolve();
  l.forEach(id => CLIP_VU.add(id)); return Promise.resolve(cloud.clips(l, S.session)).then(ajouterClips).catch(e => { l.forEach(id => CLIP_VU.delete(id)); console.warn(e); });
}
/* Recherche de joueurs dans la base ; les profils trouvés rejoignent S.users, puis « refaire » redessine la liste.
   Sans texte : les plus suivis. Vrai tant que la réponse n'est pas là. */
const CHERCHE = new Map(); let chercheT = null;
function joueursServeur(q, refaire) {
  if (!cloud?.chercher) return false;
  const k = norm(q.trim()), d = CHERCHE.get(k); if (d) { if (d.attend) { d.suite = refaire; return true; } if (Date.now() - d.at < 3e5) return false; }
  const va = async () => {
    const e = { attend: true, suite: refaire }; CHERCHE.set(k, e);
    try { const l = await cloud.chercher(k); l.forEach(r => NB.set(r.id, { ...NB.get(r.id), a: r.abonnes })); await needUser(...l.map(r => r.id)); CHERCHE.set(k, { at: Date.now() }); }
    catch (x) { console.warn(x); CHERCHE.set(k, { at: Date.now() - 27e4 }); } // en panne : on réessaiera dans 30 s
    e.suite();
  };
  if (!k) { va(); return true; }
  clearTimeout(chercheT); chercheT = setTimeout(va, 250); return true;
}
function renderProfile() {
  const u = userById(S.profileUid), mine = u.id === S.session; const attend = chargerProfil(S.profileUid);
  const clips = S.clips.filter(c => c.uid === u.id).sort((a, b) => b.created - a.created);
  const likes = clips.reduce((s, c) => s + likeCount(c), 0), hypes = clips.reduce((s, c) => s + (c.hypes || []).length, 0);
  const tags = PLATFORMS.filter(p => u.tags?.[p.k]);
  const tabs = [["clips", "Clips"], ...(mine ? [["saved", "Gardés"]] : []), ["hyped", "Hypés"], ...(mine && cloud ? [["inv", "Inventaire"]] : [])];
  if (!tabs.some(t => t[0] === S.profileTab)) S.profileTab = "clips";
  let list = clips;
  if (S.profileTab === "saved") { const s = mySaved(); list = S.clips.filter(c => s.has(c.id)); }
  if (S.profileTab === "hyped") list = S.clips.filter(c => (c.hypes || []).some(h => h.u === u.id) || !mine && HY.get(u.id)?.m.has(c.id));
  const tile = c => `<button data-open="${c.id}" class="t-${tierOf(c)[0]}">${thumbMedia(c)}${rkFrame(tierOf(c))}${S.profileTab === "hyped" && window.Rangs?.trouve(c, u.id) ? `<span class="gfind">Repéré</span>` : ""}${(c.hypes || []).length ? `<span class="ghype">Hypé ×${c.hypes.length}</span>` : ""}<span class="gstat">${icon("play")}${fmt(c.views || 0)}</span>${c.hidden ? `<span class="ghidden">En vérification</span>` : ""}</button>`;
  const vi = { clips: "film", saved: "save", hyped: "bolt" }[S.profileTab] || "film", vide = (h, p, b = "") => `<div class="empty">${icon(vi)}<h2>${h}</h2><p>${p}</p>${b}</div>`, verLeFil = `<button class="btn sec" data-view="feed">Voir le fil</button>`;
  const emptyTxt = { clips: mine ? vide("Ton premier clip", "Une belle action, un fail, un record : 10 secondes suffisent.", `<button class="btn primary" data-action="upload">Publier un clip</button>`) : vide("Aucun clip", `@${esc(u.handle)} n'a encore rien publié.`),
    saved: vide("Rien de gardé", "Sur un clip, touche « ⋯ » puis Garder. Toi seul vois cette liste.", verLeFil),
    hyped: mine ? vide("Aucun clip hypé", "Tu as 3 Hypes par jour, elles reviennent à minuit. Donne-les aux clips qui méritent de monter.", verLeFil) : vide("Aucun clip hypé", `@${esc(u.handle)} n'a encore hypé aucun clip.`) }[S.profileTab];
  $("#profile").innerHTML = `${NAV.stack.length ? `<button class="iconbtn ghost pback" data-pback aria-label="Retour">${icon("back")}</button>` : ""}
    <div class="prof-head${window.cosBanner?.(u) || ""}">${window.cosBannerVid?.(u) || ""}<span class="pav">${avatar(u, 96)}${cloud && u !== GONE && !u.demo ? `<span class="pav-lvl" title="Niveau">${window.lvlOf?.(u) || 1}</span>` : ""}</span><div style="min-width:0"><h2${window.cosName?.(u) || ""}>${esc(u.name)}${vb(u)}</h2>${mine && cloud ? `<button class="handle acc-btn" data-action="accounts" aria-label="Changer de compte">@${esc(u.handle)}<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m7 10 5 5 5-5"/></svg></button> ${window.lvlChip?.(u) || ""}` : `<div class="handle">@${esc(u.handle)} ${window.lvlChip?.(u) || ""}</div>`}${window.cosTitle?.(u) || ""}
      <div class="prof-actions">${mine ? `<button class="btn plein" data-action="editprof">Modifier</button><button class="btn sec carre" data-view="quests" aria-label="Objectifs" title="Objectifs">${icon("target")}</button>${cloud ? `<button class="btn sec carre" data-card="${u.id}" aria-label="Carte de joueur" title="Carte de joueur">${icon("card")}</button>` : ""}<button class="btn sec carre" data-action="account" aria-label="Paramètres" title="Paramètres">${icon("gear")}</button>`
        : u === GONE ? "" : `<button class="btn ${isFollowing(S.session, u.id) ? "sec" : "primary"}" data-follow="${u.id}">${isFollowing(S.session, u.id) ? "Abonné" : "Suivre"}</button>${u.demo ? "" : `<button class="btn ${isFollowing(S.session, u.id) ? "plein" : "sec"}" id="pMsg">Message</button><button class="btn sec carre" data-card="${u.id}" aria-label="Carte de joueur" title="Carte de joueur">${icon("card")}</button>${cloud ? `<button class="btn sec carre pmore" data-pmore="${u.id}" aria-label="Plus d'options">${icon("dots")}</button>` : ""}`}`}</div></div></div>
    ${u.bio ? `<p class="bio">${esc(u.bio)}</p>` : mine ? `<button class="bio bio-vide" data-action="editprof">${icon("plus")}Ajoute une bio pour dire à quoi tu joues</button>` : ""}
    ${tags.length ? `<div class="gtags">${tags.map(p => `<button class="gtag" data-copy="${esc(u.tags[p.k])}" title="Copier"><b style="--pc:${p.c}">${p.label}</b>${esc(u.tags[p.k])}</button>`).join("")}</div>` : ""}
    <div class="stats pstats"><span><b>${nbTxt(followers(u.id))}</b><small>abonnés</small></span><span><b>${nbTxt(followingCount(u.id))}</b><small>suivis</small></span><span class="st-like"><b>${fmt(likes)}</b><small>j'aime</small></span><span class="st-hype"><b>${fmt(hypes)}</b><small>hypes</small></span></div>
    ${window.vitrineHTML?.(u, mine) || ""}${mine ? window.Createur?.programmes() || "" : ""}
    <div class="ptabs">${tabs.map(([k, l]) => `<button data-ptab="${k}" class="${S.profileTab === k ? "on" : ""}">${l}</button>`).join("")}</div>
    ${S.blocks?.has(u.id) ? `<p class="none">Tu as bloqué @${esc(u.handle)}. Vous ne voyez plus vos contenus et vous ne pouvez plus vous écrire. <button class="link" data-unblock="${u.id}">Débloquer</button></p>`
      : S.blockedBy?.has(u.id) ? `<p class="none">Ce profil n'est pas disponible.</p>`
      : S.profileTab === "inv" ? window.invHTML?.() || ""
      : list.length ? `${S.profileTab === "hyped" && window.Rangs?.trouvailles(u.id) ? `<p class="none finds-l"><b>${Rangs.trouvailles(u.id)} trouvaille${Rangs.trouvailles(u.id) > 1 ? "s" : ""}</b> : hypé parmi les 3 premiers, puis devenu Épique ou Légendaire.</p>` : ""}<div class="grid">${list.map(tile).join("")}</div>` : attend ? `<div class="loader"></div>` : emptyTxt}`;
  $("#pMsg")?.addEventListener("click", () => openConv(getOrCreateDM(u.id).id));
}
$("#profile").addEventListener("click", e => {
  let t;
  if (e.target.closest("[data-pback]")) return goBack();
  if ((t = e.target.closest("[data-ptab]"))) { S.profileTab = t.dataset.ptab; return renderProfile(); }
  if ((t = e.target.closest("[data-pmore]"))) return Mod.userMenu(t.dataset.pmore);
  if ((t = e.target.closest("[data-unblock]"))) return Mod.block(t.dataset.unblock, false);
  if ((t = e.target.closest("[data-open]"))) {
    S.back = "profile"; const u = userById(S.profileUid), h = `<b>@${esc(u.handle)}</b>`;
    const label = S.profileTab === "saved" ? "Tes clips gardés" : S.profileTab === "hyped" ? `Hypés par ${h}` : `Clips de ${h}`;
    return openClip(t.dataset.open, gridIds(t, "data-open"), label);
  }
  if ((t = e.target.closest("[data-copy]"))) { navigator.clipboard?.writeText(t.dataset.copy).catch(() => {}); return toast("Pseudo copié"); }
});

/* ---- edit profile ---- */
const HANDLE_RE = /^[a-z0-9._]{3,20}$/;
function handleState(h, selfId) { if (!h) return ["", ""]; if (!HANDLE_RE.test(h)) return ["bad", "3 à 20 caractères : lettres minuscules, chiffres, point, tiret bas."]; if (S.users.some(u => u.handle === h && u.id !== selfId)) return ["bad", `@${h} est déjà pris`];
  if (cloud?.pseudoLibre && !(selfId && userById(selfId).handle === h)) { // les autres joueurs ne sont pas dans l'appli : c'est la base qui sait
    const l = PSEUDO.get(h); if (l === undefined) { demanderPseudo(h); return ["", "Vérification…", true]; } if (!l) return ["bad", `@${h} est déjà pris`]; }
  return ["ok", `@${h} est disponible`]; }
const PSEUDO = new Map(); let pseudoT = null;
function demanderPseudo(h) {
  clearTimeout(pseudoT); pseudoT = setTimeout(async () => {
    const libre = await Promise.resolve(cloud.pseudoLibre(h, S.session)).catch(() => true); // sans réponse, la base tranchera à l'enregistrement
    PSEUDO.set(h, libre); setTimeout(() => PSEUDO.delete(h), 6e4); if ($("#editprof").classList.contains("open")) epRender(); if (!$("#signup1").classList.contains("hidden")) suRender();
  }, 300);
}
const tagFields = (el, tags = {}) => el.innerHTML = PLATFORMS.map(p => `<label class="prefix"><b style="--pc:${p.c}">${p.label}</b><input data-tag="${p.k}" maxlength="40" placeholder="${p.ph}" value="${esc(tags[p.k] || "")}"></label>`).join("");
const readTags = el => Object.fromEntries([...el.querySelectorAll("[data-tag]")].map(i => [i.dataset.tag, i.value.trim()]).filter(([, v]) => v));
let epAvatar = null;
function openEditProfile() {
  const u = me(); epAvatar = u.avatar || "";
  $("#epName").value = u.name; $("#epHandle").value = u.handle; $("#epBio").value = u.bio || ""; $("#epBioN").textContent = `${(u.bio || "").length}/120`;
  tagFields($("#epTags"), u.tags); epRender(); open("editprof");
}
function epRender() {
  const u = me(), fake = { ...u, avatar: epAvatar, name: $("#epName").value || u.name };
  $("#epAv").innerHTML = avatar(fake, 76).replace(/^<span[^>]*>|<\/span>$/g, "") + '<input type="file" accept="image/*" hidden id="epAvFile">';
  $("#epAv").style.setProperty("--h", hash(u.id) % 360);
  $("#epAvFile").onchange = e => cropImage(e.target.files[0], 256, 256).then(d => { epAvatar = d; epRender(); }).catch(() => toast("Choisis une image"));
  $("#epAvDel").classList.toggle("hidden", !epAvatar);
  const h = $("#epHandle").value.trim().toLowerCase(), [st, msg, attend] = handleState(h, u.id);
  $("#epHint").className = "hint " + st; $("#epHint").textContent = h === u.handle ? "" : msg;
  $("#epSave").disabled = st === "bad" || attend || !$("#epName").value.trim();
}
["epName", "epHandle"].forEach(id => $("#" + id).addEventListener("input", epRender));
$("#epBio").addEventListener("input", e => $("#epBioN").textContent = `${e.target.value.length}/120`);
$("#epAvDel").onclick = () => { epAvatar = ""; epRender(); };
$("#epSave").onclick = async () => {
  const u = me(), next = { name: $("#epName").value.trim(), handle: $("#epHandle").value.trim().toLowerCase(), bio: $("#epBio").value.trim(), avatar: epAvatar, tags: readTags($("#epTags")) };
  if (cloud) {
    const b = $("#epSave"); b.disabled = true; b.textContent = "Enregistrement…";
    try { next.avatar = await cloud.updateProfile(u.id, next); } catch (e) { toast(errMsg(e)); return; } finally { b.disabled = false; b.textContent = "Enregistrer"; }
  }
  Object.assign(u, next); save.users(); close("editprof"); renderMe(); if (S.view === "profile") renderProfile(); toast("Profil mis à jour");
};

/* ---- plusieurs comptes sur le même téléphone (comme Instagram) ----
   Chaque compte connecté garde sa session Supabase sur cet appareil, exactement comme la session active le fait déjà.
   Changer de compte = reprendre la session de l'autre, puis relancer l'appli proprement. */
const ACC = {
  list: () => store.get("accounts", []),
  save: l => store.set("accounts", l),
  async remember() {
    if (!cloud || !S.session) return; const u = me(), s = await cloud.fullSession().catch(() => null); if (!u || !s || s.user?.id !== u.id) return;
    const l = ACC.list(), a = { uid: u.id, handle: u.handle, name: u.name, avatar: u.avatar || "", at: s.access_token, rt: s.refresh_token }, i = l.findIndex(x => x.uid === u.id);
    if (i >= 0) l[i] = a; else l.push(a); ACC.save(l.slice(-5));
  },
  tokens(s) { const l = ACC.list(), a = l.find(x => x.uid === s?.user?.id); if (a) { a.at = s.access_token; a.rt = s.refresh_token; ACC.save(l); } },
  drop: uid => ACC.save(ACC.list().filter(a => a.uid !== uid)),
};
async function openAccounts() {
  close("account"); await ACC.remember();
  $("#accList").innerHTML = ACC.list().map(a => `<button class="acc-row${a.uid === S.session ? " on" : ""}" data-acc="${esc(a.uid)}">${avatar({ id: a.uid, name: a.name, handle: a.handle, avatar: a.avatar }, 44)}<span class="acc-who"><b>${esc(a.name)}</b><small>@${esc(a.handle)}</small></span>${a.uid === S.session ? '<i class="acc-on" aria-label="Compte actuel"></i>' : ""}</button>`).join("");
  open("accounts");
}
// l'écran de passage : l'avatar du compte dans l'anneau d'éclipse, puis l'appli repart sur ce compte
async function enterAccount(a, back) {
  const ov = $("#accSwitch");
  ov.innerHTML = `<div class="pav">${avatar({ id: a.uid, name: a.name, handle: a.handle, avatar: a.avatar }, 84)}</div><small>Passage à</small><b>@${esc(a.handle)}</b>`;
  ov.classList.remove("hidden"); close("accounts");
  try { await cloud.useSession(a); }
  catch (e) {
    ACC.drop(a.uid); ov.classList.add("hidden");
    if (back) await cloud.useSession(back).catch(() => {});
    else { S.session = null; showAuth("login"); }
    return toast(`La session de @${a.handle} a expiré : reconnecte-toi à ce compte`);
  }
  sessionStorage.removeItem("rsp.adding"); stopLive();
  setTimeout(() => location.reload(), 420);
}
async function switchAccount(uid) {
  if (uid === S.session) return close("accounts");
  const a = ACC.list().find(x => x.uid === uid); if (!a) return;
  await ACC.remember(); enterAccount(a, ACC.list().find(x => x.uid === S.session));
}
// ajouter un compte : on garde celui-ci de côté et l'écran de connexion s'ouvre.
// Surtout pas de signOut : même en « local », Supabase annule la session côté serveur, et le compte gardé ne pourrait plus revenir.
// La connexion au nouveau compte remplace simplement la session sur cet appareil ; l'ancienne reste valable.
async function addAccount() {
  close("accounts"); await ACC.remember();
  const prev = S.session; sessionStorage.setItem("rsp.adding", prev || "");
  stopLive(); S.session = null; showAuth("login");
}
$("#accList").onclick = e => { const b = e.target.closest("[data-acc]"); if (b) switchAccount(b.dataset.acc); };
$("#accAdd").onclick = () => addAccount();
$("#liBack").onclick = () => { const a = ACC.list().find(x => x.uid === sessionStorage.getItem("rsp.adding")); if (a) enterAccount(a); };

/* ---- account ---- */
$("#acSwitch").onclick = () => { if (cloud) return openAccounts(); close("account"); S.session = null; store.set("session", null); showAuth("list"); };
$("#acLogout").onclick = async () => {
  close("account"); const was = S.session;
  if (cloud) { ACC.drop(was); await window.Perm?.pushForget(); await cloud.signOut().catch(() => {}); stopLive(); }
  S.session = null; store.set("session", null);
  const next = cloud && ACC.list()[0]; if (next) return enterAccount(next); // un autre compte est enregistré : on y passe
  showAuth();
};
$("#acDelete").onclick = async () => {
  if (!await ask("Supprimer ton compte ?", "Tes clips, abonnements et messages seront effacés. C'est définitif.", "Supprimer mon compte")) return;
  if (cloud) {
    try { await cloud.deleteAccount(S.session); } catch (e) { return toast(errMsg(e)); }
    ACC.drop(S.session); stopLive(); S.session = null; close("account");
    const next = ACC.list()[0]; if (next) return enterAccount(next);
    showAuth(); return toast("Compte supprimé");
  }
  const id = S.session;
  S.clips.filter(c => c.uid === id).forEach(deleteClip);
  S.clips.forEach(c => { let ch = false; if ((c.likes || []).includes(id)) { c.likes = c.likes.filter(x => x !== id); ch = true; } if ((c.hypes || []).some(h => h.u === id)) { c.hypes = c.hypes.filter(h => h.u !== id); ch = true; } if (ch) persistClip(c); });
  S.follows = S.follows.filter(f => f.from !== id && f.to !== id); S.notifs = S.notifs.filter(n => n.to !== id && n.from !== id);
  S.convos = S.convos.filter(c => c.group ? (c.members = c.members.filter(m => m !== id)).length > 0 : !c.members.includes(id));
  S.users = S.users.filter(u => u.id !== id); delete S.taste[id]; delete S.saved[id];
  Object.values(save).forEach(f => f()); S.session = null; store.set("session", null); close("account"); showAuth(); toast("Compte supprimé");
};

/* ================= inbox: notifications ================= */
const NTYPES = { referral: ["user", "#ffd23f", "a rejoint Klutchy grâce à toi"], like: ["heart", "var(--like)", "a aimé ton clip"], comment: ["chat", "var(--accent)", "a commenté"], hype: ["bolt", "var(--hype)", "a hypé ton clip, il remonte dans Pour toi"], follow: ["user", "var(--accent)", "s'est abonné à toi"], cmlike: ["heart", "var(--like)", "a aimé ton commentaire"], lobby: ["swords", "var(--accent)", "a rejoint ton lobby"] };
function renderInbox(v, opts) {
  $("#activity").classList.toggle("hidden", v !== "activity"); $("#msgs").classList.toggle("hidden", v !== "messages"); $("#hubsPane").classList.toggle("hidden", v !== "hubs");
  if (v === "activity") renderActivity(); else { if (opts.conv) S.convId = opts.conv; renderConvs(); renderThread(); }
  renderBadges();
}
function renderActivity() {
  const filters = [["all", "Tout"], ["like", "J'aime"], ["comment", "Commentaires"], ["hype", "Hypes"], ["follow", "Abonnés"]];
  const list = S.notifs.filter(n => n.to === S.session && (S.actFilter === "all" || n.type === S.actFilter || (S.actFilter === "like" && n.type === "cmlike") || (S.actFilter === "hype" && (n.type === "rank" || n.type === "find"))));
  const row = n => {
    if (n.type === "rank" || n.type === "find") return window.Rangs?.notif(n) || "";
    if (n.type === "podium") return window.Defi?.notif(n) || "";
    const u = userById(n.from), [ic, col, txt] = NTYPES[n.type] || ["bell", "var(--accent)", ""], c = n.clipId ? clipById(n.clipId) : null;
    const right = n.type === "follow" ? (u === GONE ? "" : `<button class="btn ${isFollowing(S.session, u.id) ? "sec" : "primary"} sm" data-follow="${u.id}">${isFollowing(S.session, u.id) ? "Abonné" : "Suivre en retour"}</button>`)
      : c ? `<span class="thumb">${thumbMedia(c)}</span>` : "";
    return `<div class="nrow t-${n.type} ${n.read ? "" : "unread"}" data-n="${n.id}"><span class="avw">${avatar(u, 44)}<span class="ico" style="background:${col}">${icon(ic)}</span></span>
      <span class="txt"><b>${esc(u.name)}</b> ${n.type === "hype" && n.text === "super" ? "a mis une Super Hype sur ton clip : elle compte pour 3" : txt + (n.text ? ` <q>${esc(n.text)}</q>` : "")}<time>${ago(n.at)}</time></span>${right}</div>`;
  };
  const fresh = list.filter(n => Date.now() - n.at < DAY), older = list.filter(n => Date.now() - n.at >= DAY);
  $("#activity").innerHTML = (window.Perm?.pushCard() || "") + `<div class="chips" id="actChips">${filters.map(([k, l]) => `<button class="chip ${S.actFilter === k ? "on" : ""}" data-af="${k}">${l}</button>`).join("")}</div>` +
    (list.length ? (fresh.length ? `<h3 class="label" style="margin-top:18px">Aujourd'hui</h3>${fresh.map(row).join("")}` : "") + (older.length ? `<h3 class="label" style="margin-top:18px">Plus tôt</h3>${older.map(row).join("")}` : "")
      : `<div class="empty" style="min-height:50vh">${icon("bell")}<h2>Rien de neuf</h2><p>Quand quelqu'un aimera, commentera, hypera tes clips ou s'abonnera à toi, ça s'affichera ici.</p><button class="btn sec" data-action="upload">Publier un clip</button></div>`);
  let changed = false; S.notifs.forEach(n => { if (n.to === S.session && !n.read) { n.read = true; changed = true; } }); if (changed) { save.notifs(); setTimeout(renderBadges, 0); remote(cloud?.markNotifsRead(S.session)); }
}
$("#activity").addEventListener("click", e => {
  let t;
  if (e.target.closest("[data-follow],[data-user]")) return;
  if ((t = e.target.closest("[data-af]"))) { S.actFilter = t.dataset.af; return renderActivity(); }
  if ((t = e.target.closest("[data-n]"))) { const n = S.notifs.find(x => x.id === t.dataset.n); if (!n) return; if (n.type === "follow" || n.type === "referral") return openProfile(n.from); if (n.type === "lobby") return setView("lobbies"); if (n.type === "podium") return Defi.ouvre(); if (n.clipId) { S.back = "activity"; openClip(n.clipId); if (n.type === "comment" || n.type === "cmlike") { const c = clipById(n.clipId); if (c) openComments(c); } } }
});

/* ================= inbox: messages ================= */
function getOrCreateDM(uid) {
  let c = S.convos.find(c => !c.group && c.members.includes(uid) && c.members.includes(S.session) && (uid !== S.session || c.members.length === 1));
  if (!c) { c = { id: uuid(), group: false, name: "", members: uid === S.session ? [uid] : [S.session, uid], msgs: [], read: {}, last: Date.now(), by: S.session }; S.convos.push(c); save.convos(); createRemote(c); }
  return c;
}
// A conversation must exist on the server before its messages: messages wait for this promise.
function createRemote(c) { if (!cloud) return; c._ready = cloud.createConvo(S.session, c).then(() => { c._done = true; }); remote(c._ready, () => { S.convos = S.convos.filter(x => x !== c); }); }
// Server writes for one conversation run one after another, so messages keep their order
// and "left the group" is sent before actually leaving.
function whenReady(c, fn) { if (!cloud) return null; const p = Promise.resolve(c._q).then(() => c._ready).then(fn); c._q = p.catch(() => {}); return p; }
const convOthers = c => c.members.filter(m => m !== S.session).map(userById);
function convTitle(c) { if (c.group) return c.name || convOthers(c).map(u => u.name).join(", ") || "Groupe"; const o = convOthers(c)[0]; return o ? o.name : "Toi"; }
function convAvatar(c, s = 44) {
  const o = convOthers(c); if (!c.group) return avatar(o[0] || me(), s);
  return `<span class="av-stack" style="--s:${Math.round(s * .72)}px">${o.slice(0, 2).map(u => avatar(u, Math.round(s * .72))).join("")}</span>`;
}
function sendMsg(c, t, clipId) {
  if (!c) return; const m = { id: uuid(), u: S.session, t, at: Date.now() }; if (clipId) m.clipId = clipId;
  c.msgs.push(m); c.last = m.at; c.read[S.session] = m.at; save.convos();
  remote(whenReady(c, () => cloud.sendMsg(c.id, S.session, m)), () => { c.msgs = c.msgs.filter(x => x !== m); });
}
function sysMsg(c, t) {
  const m = { id: uuid(), u: S.session, t, at: Date.now(), sys: true }; c.msgs.push(m); c.last = Date.now(); save.convos();
  remote(whenReady(c, () => cloud.sendMsg(c.id, S.session, m)));
}
function openConv(id) { S.convId = id; setView("messages", { conv: id }); }
function renderConvs() {
  const q = norm($("#convSearch").value), list = myConvos().filter(c => !q || norm(convTitle(c)).includes(q));
  $("#convs").innerHTML = list.length ? list.map(c => {
    const l = c.msgs[c.msgs.length - 1], unr = convUnread(c);
    const prev = !l ? "Nouvelle conversation" : l.sys ? l.t : (l.u === S.session ? "Toi : " : c.group ? userById(l.u).name + " : " : "") + (l.clipId ? "a partagé un clip" : l.t);
    return `<button class="crow ${c.id === S.convId ? "on" : ""} ${unr ? "unr" : ""}" data-conv="${c.id}">${convAvatar(c, 52)}<span class="t"><b>${esc(convTitle(c))}</b><span>${esc(prev)}</span></span><span class="cside">${l ? `<time>${ago(l.at)}</time>` : ""}${unr ? '<span class="dot"></span>' : ""}</span></button>`;
  }).join("") : `<div class="empty">${icon("msg")}<h2>Aucune conversation</h2><p>Écris à un joueur, ou crée un groupe pour ta soirée de jeu.</p><button class="btn sec" data-action="newchat">Nouveau message</button></div>`;
}
$("#convs").onclick = e => { const b = e.target.closest("[data-conv]"); if (b) { S.convId = b.dataset.conv; renderConvs(); renderThread(); renderBadges(); } };
$("#convSearch").addEventListener("input", renderConvs);
function renderThread() {
  const c = S.convos.find(x => x.id === S.convId && x.members.includes(S.session));
  $("#msgs").classList.toggle("in-thread", !!c);
  if (!c) { $("#thread").innerHTML = `<div class="blank"><div><b>Tes messages</b>Écris à un joueur ou crée un groupe pour organiser vos sessions.<div class="row" style="justify-content:center"><button class="btn primary" data-action="newchat">Nouveau message</button></div></div></div>`; return; }
  if (convUnread(c) && cloud) remote(whenReady(c, () => cloud.markRead(c.id, S.session)));
  c.read[S.session] = Date.now(); save.convos();
  // un message qui arrive ne doit ni effacer ce qu'on écrit, ni nous arracher de ce qu'on relit plus haut
  const oldIn = $("#msgIn"), oldB = $("#tbody"), same = $("#thread").dataset.conv === c.id, prevC = S.convos.find(x => x.id === $("#thread").dataset.conv);
  if (oldIn && prevC) prevC._draft = oldIn.value;
  const typing = same && document.activeElement === oldIn, sel = typing && [oldIn.selectionStart, oldIn.selectionEnd];
  const readUp = same && oldB && oldB.scrollHeight - oldB.scrollTop - oldB.clientHeight > 120 ? oldB.scrollTop : null;
  $("#thread").dataset.conv = c.id;
  const o = convOthers(c), sub = c.group ? `${c.members.length} membres` : o[0] ? "@" + o[0].handle : "";
  let html = "", lastU = null, lastAt = 0;
  c.msgs.forEach(m => {
    if (m.at - lastAt > 15 * 6e4) { html += `<div class="tstamp">${new Date(m.at).toDateString() === new Date().toDateString() ? hhmm(m.at) : new Date(m.at).toLocaleDateString("fr-FR", { day: "numeric", month: "short" }) + " " + hhmm(m.at)}</div>`; lastU = null; }
    lastAt = m.at;
    if (m.sys) { html += `<div class="sys">${m.u === S.session ? "Tu as" : esc(userById(m.u).name) + " a"} ${esc(m.t)}</div>`; lastU = null; return; }
    const u = userById(m.u), mine = m.u === S.session, cont = lastU === m.u; lastU = m.u;
    let body = window.emotify ? emotify(esc(m.t), u) : esc(m.t);
    if (m.clipId) { const cl = clipById(m.clipId), g = cl ? gameById(cl.game) : null;
      body = cl ? `<span class="shared" data-clip="${cl.id}"><span class="thumb">${thumbMedia(cl)}</span><span>Clip de @${esc(userById(cl.uid).handle)}<small>${esc(g.name)}${cl.cap ? " · " + esc(cl.cap.slice(0, 40)) : ""}</small></span></span>` : `<em style="opacity:.7">Clip indisponible</em>`; }
    html += `<div class="bub ${mine ? "me" : ""} ${cont ? "cont" : ""}"${mine || !cloud ? "" : ` data-mid="${m.id}" data-mk="message" data-mu="${m.u}"`}>${mine ? "" : avatar(u, 26)}<div class="in">${c.group && !mine && !cont ? `<i>${esc(u.name)}</i>` : ""}${body}</div></div>`;
  });
  $("#thread").innerHTML = `<div class="head"><button class="iconbtn ghost back" id="thBack" aria-label="Retour">${icon("back")}</button>${convAvatar(c, 40)}<div class="t"><b>${esc(convTitle(c))}</b><small>${esc(sub)}</small></div>
      <button class="iconbtn ghost" id="thInfo" aria-label="Infos">${icon("dots")}</button></div>
    <div class="tbody" id="tbody">${html || `<div class="sys">${c.group ? "Groupe créé. Dites bonjour." : "Début de votre conversation."}</div>`}</div>
    <form class="composer" id="composer"><input id="msgIn" placeholder="Écris un message" autocomplete="off" maxlength="1000">${window.emoteBtn?.() || ""}<button class="iconbtn" type="submit" aria-label="Envoyer">${icon("msg")}</button></form>`;
  const tb = $("#tbody"); tb.scrollTop = readUp ?? tb.scrollHeight;
  const inp = $("#msgIn"); inp.value = c._draft || ""; if (typing) { inp.focus({ preventScroll: true }); inp.setSelectionRange(...sel); }
  $("#thBack").onclick = () => { S.convId = null; renderConvs(); renderThread(); };
  $("#thInfo").onclick = () => c.group ? openGroupInfo(c) : o[0] && openProfile(o[0].id);
  $("#composer").onsubmit = e => { e.preventDefault(); const t = $("#msgIn").value.trim(); if (!t) return; $("#msgIn").value = ""; tb.scrollTop = tb.scrollHeight; sendMsg(c, t); renderThread(); renderConvs(); $("#msgIn").focus(); };
  tb.onclick = e => { const s = e.target.closest("[data-clip]"); if (s) { S.back = "messages"; openClip(s.dataset.clip); } };
  renderConvs(); renderBadges();
}

/* ---- new conversation / add members ---- */
let ncPick = [], ncMode = "new";
function openNewChat(mode = "new") {
  ncMode = mode; ncPick = []; $("#ncSearch").value = ""; $("#ncName").value = "";
  $("#ncTitle").textContent = mode === "add" ? "Ajouter des membres" : "Nouveau message"; renderNewChat(); open("newchat"); setTimeout(() => $("#ncSearch").focus(), 50);
}
function renderNewChat() {
  const exclude = ncMode === "add" ? S.convos.find(c => c.id === S.convId).members : [S.session];
  const q = $("#ncSearch").value, attend = joueursServeur(q, () => { if ($("#ncSearch").value === q && $("#newchat").classList.contains("open")) renderNewChat(); });
  const list = searchUsers(q, exclude).filter(u => !u.demo && !u.banned);
  $("#ncList").innerHTML = list.length ? list.map(u => `<button class="urow ${ncPick.includes(u.id) ? "on" : ""}" data-pick="${u.id}">${avatar(u, 38)}<span class="t">${esc(u.name)}${vb(u)}<small>@${esc(u.handle)}</small></span><span class="ck"></span></button>`).join("")
    : attend ? `<div class="loader"></div>` : `<p class="none">${q.trim() ? "Aucun joueur trouvé." : "Aucun autre joueur inscrit pour l'instant."}</p>`;
  $("#ncPicked").innerHTML = ncPick.map(id => `<span>${esc(userById(id).name)}</span>`).join("");
  $("#ncNameWrap").classList.toggle("hidden", ncMode === "add" || ncPick.length < 2);
  $("#ncGo").disabled = !ncPick.length; $("#ncGo").textContent = ncMode === "add" ? "Ajouter" : ncPick.length > 1 ? "Créer le groupe" : "Discuter";
}
$("#ncList").onclick = e => { const b = e.target.closest("[data-pick]"); if (b) { toggleIn(ncPick, b.dataset.pick); renderNewChat(); } };
$("#ncSearch").addEventListener("input", renderNewChat);
$("#ncGo").onclick = () => {
  if (ncMode === "add") {
    const c = S.convos.find(x => x.id === S.convId), added = [...ncPick]; added.forEach(id => c.members.push(id));
    if (cloud) c._ready = Promise.resolve(c._ready).then(() => cloud.addMembers(c.id, added));
    remote(c._ready, () => { c.members = c.members.filter(m => !added.includes(m)); });
    sysMsg(c, `ajouté ${ncPick.map(id => userById(id).name).join(", ")}`); close("newchat"); renderThread(); return openGroupInfo(c);
  }
  let c;
  if (ncPick.length === 1) c = getOrCreateDM(ncPick[0]);
  else { c = { id: uuid(), group: true, name: $("#ncName").value.trim(), members: [S.session, ...ncPick], msgs: [], read: {}, last: Date.now(), by: S.session }; S.convos.push(c); createRemote(c); sysMsg(c, "créé le groupe"); }
  close("newchat"); openConv(c.id);
};

/* ---- group info ---- */
let giConv = null;
function openGroupInfo(c) {
  giConv = c; $("#giName").value = c.name || ""; $("#giName").placeholder = convTitle(c);
  $("#giCount").textContent = `${c.members.length} membres`;
  $("#giMembers").innerHTML = c.members.map(userById).map(u => `<div class="urow" data-user="${u.id}" role="link" tabindex="0" style="cursor:pointer">${avatar(u, 36)}<span class="t">${esc(u.name)}${u.id === S.session ? " (toi)" : ""}<small>@${esc(u.handle)}${u.id === c.by ? " · a créé le groupe" : ""}</small></span></div>`).join("");
  open("groupinfo");
}
$("#giRename").onclick = () => {
  const n = $("#giName").value.trim(); if (n === (giConv.name || "")) return close("groupinfo");
  const old = giConv.name, gc = giConv; gc.name = n;
  remote(whenReady(gc, () => cloud.rename(gc.id, n)), () => { gc.name = old; });
  sysMsg(giConv, n ? `renommé le groupe en « ${n} »` : "retiré le nom du groupe"); close("groupinfo"); renderThread(); toast("Groupe renommé");
};
$("#giAdd").onclick = () => { close("groupinfo"); S.convId = giConv.id; openNewChat("add"); };
$("#giLeave").onclick = async () => {
  if (!await ask("Quitter ce groupe ?", "Tu ne recevras plus ses messages.", "Quitter")) return;
  sysMsg(giConv, "quitté le groupe"); giConv.members = giConv.members.filter(m => m !== S.session);
  const gl = giConv; remote(whenReady(gl, () => cloud.leave(gl.id, S.session)));
  if (!giConv.members.length) S.convos = S.convos.filter(c => c !== giConv); save.convos();
  close("groupinfo"); S.convId = null; renderConvs(); renderThread(); toast("Tu as quitté le groupe");
};

/* ================= add a game ================= */
let agCover = "", agDone = null;
function agRender() { const n = $("#agName").value.trim(), g = $("#agGenre").value.trim(); $("#agPreview").innerHTML = `<span class="art">${art({ name: n || "Ton jeu", genre: g, cover: agCover })}</span>`; $("#agSave").disabled = !n; }
function openAddGame(done) { agDone = done || null; agCover = ""; $("#agName").value = ""; $("#agGenre").value = ""; $("#agFile").value = ""; agRender(); open("addgame"); setTimeout(() => $("#agName").focus(), 50); }
["input", "change"].forEach(ev => { $("#agName").addEventListener(ev, agRender); $("#agGenre").addEventListener(ev, agRender); });
$("#agFile").onchange = e => cropImage(e.target.files[0], 300, 450).then(d => { agCover = d; agRender(); }).catch(() => toast("Choisis une image"));
$("#agSave").onclick = async () => {
  const name = $("#agName").value.trim(); if (!name) return;
  const ex = allGames().find(g => norm(g.name) === norm(name));
  if (ex) { close("addgame"); toast(`${ex.name} existe déjà`); return agDone && agDone(ex.id); }
  const g = { id: newId("g"), name, genre: $("#agGenre").value.trim(), cover: agCover, custom: true, by: S.session };
  if (cloud) {
    const b = $("#agSave"); b.disabled = true; b.textContent = "Création…";
    try { g.cover = await cloud.addGame(S.session, g); } catch (e) { toast(errMsg(e)); return; } finally { b.disabled = false; b.textContent = "Créer le jeu"; }
    S.games.unshift(g); toast(`${name} ajouté`);
  } else { S.games.unshift(g); if (!save.games()) { g.cover = ""; save.games(); toast("Pochette trop lourde, jeu créé sans image"); } else toast(`${name} ajouté`); }
  close("addgame"); if (S.view === "explore") renderExplore(); if (S.view === "feed" && !S.clips.length) renderFeed();
  agDone && agDone(g.id);
};

/* ================= upload ================= */
let upFile = null, upCat = null, upGame = null;
let upLimit = 35;
function renderUpGames() {
  const el = $("#uGames"), list = searchGames($("#uSearch").value), sel = upGame && !list.slice(0, upLimit).some(g => g.id === upGame) ? [gameById(upGame)] : [];
  el.innerHTML = addCardHTML() + sel.concat(list.slice(0, upLimit)).map(g => coverHTML(g, g.id === upGame, false)).join("") +
    (list.length > upLimit ? `<button class="cover more" data-more><span class="art"><span>+${fmt(list.length - upLimit)}<br>Voir plus</span></span></button>` : "");
  tilt(el);
}
function openUpload(gameId) {
  if (window.Editor?.busy()) return toast("Attends la fin de la préparation du clip précédent");
  // fenêtre fermée en cours de route : on garde le brouillon (vidéo, couverture, légende, jeu, type)
  if (upFile && !gameId) { $("#upDraft").classList.remove("hidden"); return open("upload"); }
  $("#upDraft").classList.add("hidden");
  upFile = null; upCat = null; upGame = gameId || null; upLimit = 35; upPoster = ""; upPosterOwn = false; $("#coverPick").style.display = "none"; $("#uTitle").value = ""; $("#uSearch").value = ""; $("#preview").style.display = "none"; $("#drop").style.display = ""; $("#file").value = "";
  window.Editor?.reset(); renderUpGames(); chipCats($("#uCats"), [], id => { upCat = id; checkUp(); }, true); checkUp(); upGuide(); window.Createur?.champ(); window.Defi?.champ(); open("upload");
}
/* Le clip coincé sur la console est ce qui fait abandonner : dans Publier, on demande une fois sur quoi on joue
   et on montre tout de suite comment avoir la vidéo sur son téléphone (le choix est gardé : rsp.platform). */
const GUIDE = {
  ps: ["PlayStation", "Sur la PS5 : Paramètres › Captures et diffusions › Captures › active « Téléchargement automatique ». Puis sur ton téléphone : appli <b>PlayStation App</b> › Bibliothèque › Captures › enregistre la vidéo."],
  xbox: ["Xbox", "Tes captures partent en ligne toutes seules. Sur ton téléphone : appli <b>Xbox</b> › ta bibliothèque › Captures › « Enregistrer »."],
  switch: ["Switch", "Sur la console : Album › choisis la vidéo › Publier/Envoyer › « Envoyer vers un smartphone », puis scanne le QR code avec ton téléphone."],
  pc: ["PC", "Enregistre avec Steam, NVIDIA (Alt+F10 : les 30 dernières secondes), AMD (Ctrl+Maj+S) ou la Xbox Game Bar (Win+Alt+R), puis ouvre Klutchy sur ton PC et publie depuis le navigateur."],
  phone: ["Téléphone", "Enregistre l'écran de ton téléphone pendant la partie (Centre de contrôle sur iPhone, réglages rapides sur Android), puis choisis la vidéo ici."],
};
function upGuide() {
  const el = $("#upGuide"); if (!el) return;
  let p = null; try { p = localStorage.getItem("rsp.platform"); } catch (e) {}
  const share = isAndroid && ["ps", "xbox", "switch", "phone"].includes(p);
  el.innerHTML = `<p class="ug-q">${p ? "Ta vidéo est sur" : "Tu joues sur quoi ?"}</p><div class="ug-chips">${Object.entries(GUIDE).map(([k, [n]]) => `<button type="button" class="chip ${k === p ? "on" : ""}" data-plat="${k}">${n}</button>`).join("")}</div>` +
    (p ? `<div class="install-tip ug-tip">${GUIDE[p][1]}${share ? `<span class="ug-share">Plus rapide : dans l'appli de ta console ou ta galerie, touche <b>Partager › Klutchy</b> (Klutchy installé sur l'écran d'accueil).</span>` : ""}</div>` : "");
  el.style.display = upFile ? "none" : "";
}
$("#upGuide")?.addEventListener("click", e => { const b = e.target.closest("[data-plat]"); if (!b) return; try { localStorage.setItem("rsp.platform", b.dataset.plat); } catch (x) {} upGuide(); });
/* vidéo reçue par « Partager › Klutchy » (sw.js l'a gardée) : on ouvre Publier avec elle, une fois connecté */
window.checkShare = async () => {
  if (!/[?&]partage=1/.test(location.search)) return;
  if (!me()) return askAccount("publier ta vidéo");
  { const q = new URLSearchParams(location.search); q.delete("partage"); history.replaceState(null, "", location.pathname + (q.toString() ? "?" + q : "") + location.hash); }
  try {
    const c = await caches.open("klutchy-partage"), r = await c.match("partage-video"); if (!r) return;
    const b = await r.blob(), f = new File([b], decodeURIComponent(r.headers.get("x-name") || "clip.mp4"), { type: b.type || "video/mp4" });
    await c.delete("partage-video"); upFile = null; openUpload(); setFile(f);
  } catch (e) { toast("Impossible de récupérer la vidéo partagée"); }
};
$("#uGames").onclick = e => {
  if (e.target.closest("[data-add]")) return openAddGame(id => { upGame = id; $("#uSearch").value = ""; renderUpGames(); checkUp(); });
  if (e.target.closest("[data-more]")) { upLimit += 70; return renderUpGames(); }
  const c = e.target.closest(".cover"); if (!c) return; $$("#uGames .cover").forEach(x => x.classList.toggle("on", x === c)); upGame = c.dataset.id; checkUp();
};
$("#uSearch").addEventListener("input", () => { upLimit = 35; renderUpGames(); });
$("#upDraftX").onclick = () => { upFile = null; openUpload(); };
// certains téléphones et les .mkv n'annoncent pas de type : on regarde alors l'extension
const isVideo = f => f.type ? f.type.startsWith("video/") : /\.(mp4|mov|m4v|webm|mkv|avi|3gp|ts)$/i.test(f.name || "");
function setFile(f) {
  if (!f) return; if (!isVideo(f)) return toast("Choisis un fichier vidéo");
  upFile = f; upPoster = ""; upPosterOwn = false; const pv = $("#pv"); if (pv.src.startsWith("blob:")) URL.revokeObjectURL(pv.src); pv.src = URL.createObjectURL(f); window.Editor?.onFile(f);
  $("#preview").style.display = "block"; $("#drop").style.display = "none"; $("#upGuide") && ($("#upGuide").style.display = "none"); $("#coverPick").style.display = ""; $("#cpRange").value = 3; $("#cpImg").removeAttribute("src");
  pv.addEventListener("loadeddata", () => { pv.currentTime = Math.min(.3, (pv.duration || 1) / 10); }, { once: true });
  checkUp();
}
/* cover: any frame of the video (slider) or an imported image */
let upPoster = "", upPosterOwn = false;
function grabFrame() {
  const pv = $("#pv"); if (!pv.videoWidth || upPosterOwn) return;
  const W = Math.min(540, pv.videoWidth), H = Math.round(W * pv.videoHeight / pv.videoWidth), cv = document.createElement("canvas"); cv.width = W; cv.height = H;
  try { cv.getContext("2d").drawImage(pv, 0, 0, W, H); upPoster = cv.toDataURL("image/jpeg", .82); $("#cpImg").src = upPoster; } catch (e) {}
}
$("#pv").addEventListener("seeked", grabFrame);
$("#cpRange").addEventListener("input", e => { const pv = $("#pv"); upPosterOwn = false; pv.pause(); if (pv.duration) pv.currentTime = e.target.value / 1000 * pv.duration; $("#cpOwn").classList.remove("on"); });
$("#cpFile").onchange = e => cropImage(e.target.files[0], 540, 960).then(d => { upPoster = d; upPosterOwn = true; $("#cpImg").src = d; $("#cpOwn").classList.add("on"); }).catch(() => toast("Choisis une image"));
function checkUp() {
  const miss = [!upFile && "la vidéo", !upGame && "le jeu", !upCat && "le type de clip"].filter(Boolean);
  $("#uPost").disabled = miss.length > 0; $("#uMiss").textContent = miss.length ? "Il manque " + (miss.length > 1 ? miss.slice(0, -1).join(", ") + " et " + miss.at(-1) : miss[0]) : "Tout est prêt";
}
$("#file").onchange = e => setFile(e.target.files[0]);
["dragover", "dragenter"].forEach(ev => $("#drop").addEventListener(ev, e => { e.preventDefault(); $("#drop").classList.add("over"); }));
["dragleave", "drop"].forEach(ev => $("#drop").addEventListener(ev, e => { e.preventDefault(); $("#drop").classList.remove("over"); }));
$("#drop").addEventListener("drop", e => setFile(e.dataTransfer.files[0]));
// La vidéo d'origine part telle quelle si elle est déjà lisible partout (H.264, 1080p au plus, moins de 45 Mo) : aucune perte.
// Sinon elle est recompressée sur le téléphone en 1080p à haut débit, pour tenir sous la limite de 50 Mo du serveur.
async function prepareVideo(file, onProgress) {
  let mod; try { mod = await import("./compress.js"); } catch (e) { mod = null; }
  if (!mod || !mod.canCompress()) { if (file.size <= 45 * 1024 * 1024) return file; throw new Error("too_big"); }
  if (await mod.keepOriginal(file)) return file;
  try { const r = await mod.compress(file, onProgress); if (r.droppedAudio) toast("Le son n'a pas pu être gardé sur ce navigateur"); return r.file; }
  catch (e) { if (e.message === "too_long") throw e; console.warn(e); if (file.size <= 45 * 1024 * 1024) return file; throw new Error("too_big"); }
}
/* publishing runs in the background, like TikTok: the sheet closes at once and a small pill shows the progress */
const UPJOBS = [];
$("#uPost").onclick = () => {
  if (!upFile) return; grabFrame();
  const sound = window.Editor?.sound(); if (sound) window.Editor.prime();
  const job = { file: upFile, sound, poster: upPoster, meta: { id: uuid(), uid: S.session, game: upGame, cat: upCat, cap: $("#uTitle").value.trim(), music: sound?.meta || null, plan: window.Createur?.plan() || 0 }, defi: window.Defi?.choisi() || null, p: 0, stage: "Préparation", state: "run" };
  UPJOBS.push(job); upFile = null; $("#pv").pause(); $("#pv").removeAttribute("src"); close("upload"); if (!FEEDS.includes(S.view)) setView("feed");
  runUpload(job);
};
function renderUpPill() {
  const el = $("#upPill"), j = UPJOBS[UPJOBS.length - 1]; if (!j) return el.classList.remove("show");
  el.classList.add("show"); el.classList.toggle("err", j.state === "err"); el.classList.toggle("ok", j.state === "ok");
  el.innerHTML = `${j.poster ? `<img src="${j.poster}" alt="">` : `<span class="ph">${icon("play")}</span>`}<span class="t">${j.state === "ok" ? "Clip publié" : j.state === "err" ? "Échec de l'envoi" : j.stage}<small>${j.state === "ok" ? "Touche pour le voir" : j.state === "err" ? esc(j.err || "Touche pour réessayer") : Math.round(j.p * 100) + " %"}</small></span>${j.state === "run" ? `<i style="--p:${j.p}"></i>` : ""}`;
}
$("#upPill").onclick = () => {
  const j = UPJOBS[UPJOBS.length - 1]; if (!j) return;
  if (j.state === "err") return runUpload(j);
  if (j.state === "ok") { UPJOBS.pop(); renderUpPill(); openClip(j.meta.id); }
};
async function runUpload(job) {
  job.state = "run"; job.p = 0; job.stage = "Préparation"; renderUpPill();
  const set = (stage, p) => { job.stage = stage; job.p = p; renderUpPill(); };
  try {
    let file = job.file;
    if (job.sound) { set("Ajout du son", 0); file = await window.Editor.bake(file, job.sound, p => set("Ajout du son", p)); job.file = file; job.sound = null; }
    const big = file.size > 25 * 1024 * 1024;
    file = await prepareVideo(file, p => set("Compression", p * .5));
    const c = { ...job.meta, likes: [], likesBase: 0, hypes: [], cm: [], nc: 0, views: 0, created: Date.now() }, plus = job.meta.plan > Date.now() + 6e4; if (plus) c.created = job.meta.plan;
    if (cloud) Object.assign(c, await cloud.uploadClip(S.session, c, file, job.poster, p => set("Envoi", (big ? .5 : 0) + p * (big ? .5 : 1))));
    else Object.assign(c, { blob: file, src: URL.createObjectURL(file), poster: job.poster });
    if (plus) { // programmé : il attend dans le profil, personne d'autre ne le voit
      (S.prog ||= []).push(c); UPJOBS.splice(UPJOBS.indexOf(job), 1); renderUpPill(); toast(`Programmé : ${Createur.quand(c.created)}`); if (S.view === "profile") renderProfile(); return;
    }
    if (!clipById(c.id)) { S.clips.unshift(c); persistClip(c); learn(c, 1); }
    const inscrit = job.defi ? await Defi.inscrire(c, job.defi) : null; // le clip est publié dans tous les cas
    job.state = "ok"; renderUpPill(); if (inscrit !== false) toast(inscrit ? "Clip publié, il est dans le défi" : "Clip publié"); if (inscrit) refreshClip(c); window.Quests?.poke(); window.Perm?.afterPublish?.();
    setTimeout(() => { if (UPJOBS[UPJOBS.length - 1] === job && job.state === "ok") { UPJOBS.pop(); renderUpPill(); } }, 6000);
  } catch (e) {
    job.state = "err"; job.err = e.message === "too_long" ? "Vidéo trop longue : 7 minutes maximum" : e.message === "too_big" ? "Vidéo trop lourde pour ce navigateur" : /trop_programmes|trop_loin|pas_debloque/.test(e.message) ? errMsg(e) : "Touche pour réessayer"; renderUpPill();
  }
}
addEventListener("beforeunload", e => { if (UPJOBS.some(j => j.state === "run")) { e.preventDefault(); e.returnValue = ""; } });

/* ================= auth ================= */
let suAvatar = "", suPending = null;
function showAuth(mode, why = "") {
  $("#boot")?.remove();
  $("#auth").classList.remove("hidden");
  ["authAccounts", "signup1", "signup2", "loginForm"].forEach(id => $("#" + id).classList.add("hidden"));
  if (cloud && mode !== "profile") {
    $("#liPass").value = ""; $("#liMsg").textContent = ""; $("#loginForm").classList.remove("hidden");
    // invité : on dit pourquoi on demande un compte, et on peut revenir regarder sans compte
    $("#liSub").textContent = why ? `Crée ton compte ou connecte-toi pour ${why}.` : "Connecte-toi ou crée ton compte avec ton email.";
    $("#liLater").classList.toggle("hidden", !S.guest);
    oauthProviders().then(list => { $$("#oauth [data-oauth]").forEach(b => b.classList.toggle("hidden", !list.includes(b.dataset.oauth))); $("#oauth").classList.toggle("hidden", !list.length); });
    const back = ACC.list().find(x => x.uid === sessionStorage.getItem("rsp.adding")), lb = $("#liBack");
    lb.classList.toggle("hidden", !back); if (back) lb.textContent = `Revenir à @${back.handle}`;
    return;
  }
  $("#su1Step").textContent = cloud ? "Ton profil · étape 1 sur 2" : "Étape 1 sur 2";
  const real = S.users.filter(u => !u.demo);
  if (!cloud && (mode === "list" || !mode) && real.length) {
    $("#authList").innerHTML = real.map(u => `<button class="urow" data-login="${u.id}">${avatar(u, 44)}<span class="t">${esc(u.name)}${vb(u)}<small>@${esc(u.handle)}</small></span></button>`).join("");
    $("#authAccounts").classList.remove("hidden");
  } else {
    suAvatar = ""; $("#suName").value = ""; $("#suHandle").value = ""; $("#suAge").innerHTML = cloud ? Mod.ageFields("su") : ""; $("#suAge").oninput = $("#suAge").onchange = () => suRender(); suRender();
    $("#toLoginWrap").classList.toggle("hidden", cloud ? true : !real.length); $("#signup1").classList.remove("hidden");
  }
}
function suRender() {
  const lab = $("#suAv"); lab.classList.toggle("empty", !suAvatar);
  lab.innerHTML = (suAvatar ? `<img src="${suAvatar}" alt="">` : icon("camera")) + '<input type="file" accept="image/*" hidden id="suAvFile">';
  $("#suAvFile").onchange = e => cropImage(e.target.files[0], 256, 256).then(d => { suAvatar = d; suRender(); }).catch(() => toast("Choisis une image"));
  $("#suAvBtn").textContent = suAvatar ? "Changer la photo" : "Ajouter une photo";
  const h = $("#suHandle").value.trim().toLowerCase(), [st, msg] = handleState(h);
  $("#suHint").className = "hint " + st; $("#suHint").textContent = msg || "Lettres, chiffres, point et tiret bas. 3 à 20 caractères.";
  $("#su1Next").disabled = st !== "ok" || !$("#suName").value.trim() || (cloud && !Mod.ageRead($("#suAge")).ok);
}
$("#suAvBtn").onclick = () => $("#suAvFile").click();
$("#suName").addEventListener("input", () => { const h = $("#suHandle"); if (!h.dataset.touched) h.value = norm($("#suName").value).replace(/[^a-z0-9._]/g, "").slice(0, 20); suRender(); });
$("#suHandle").addEventListener("input", e => { e.target.dataset.touched = 1; e.target.value = e.target.value.toLowerCase().replace(/\s/g, ""); suRender(); });
$("#signup1").onsubmit = e => { e.preventDefault(); if ($("#su1Next").disabled) return; suPending = { name: $("#suName").value.trim(), handle: $("#suHandle").value.trim().toLowerCase(), avatar: suAvatar, age: cloud ? Mod.ageRead($("#suAge")) : null };
  $("#signup1").classList.add("hidden"); suGames = new Set(); suGamesRender(); $("#signup2").classList.remove("hidden"); };
/* étape 2 : ses jeux. Les plus postés sur Klutchy d'abord, puis les plus joués. Ils donnent le goût de départ du fil « Pour toi ». */
let suGames = new Set();
function suGamesRender() {
  const n = new Map(); S.clips.forEach(c => !c.demo && n.set(c.game, (n.get(c.game) || 0) + 1));
  const ids = [...new Set([...[...n.keys()].sort((a, b) => n.get(b) - n.get(a)), ...CATALOG.slice(0, 40).map(g => g.id)])];
  $("#suGames").innerHTML = ids.map(gameById).filter(g => g.name !== "Jeu" && g.id !== "c_klutchy").slice(0, 18).map(g => coverHTML(g, suGames.has(g.id))).join("");
  tilt($("#suGames")); suGamesBtn();
}
function suGamesBtn() {
  const k = suGames.size, b = $("#su2Go"); b.disabled = k < 3;
  b.textContent = k >= 3 ? `C'est parti · ${k} jeux` : `Choisis encore ${3 - k} jeu${3 - k > 1 ? "x" : ""}`;
}
$("#suGames").onclick = e => {
  const c = e.target.closest(".cover"); if (!c) return; const id = c.dataset.id;
  suGames.has(id) ? suGames.delete(id) : suGames.add(id); c.classList.toggle("on", suGames.has(id)); buzz(6); suGamesBtn();
};
function seedTaste() {
  if (!suGames.size) return; const t = myTaste();
  for (const id of suGames) { t.games[id] = Math.max(t.games[id] || 0, 12); for (const tg of (gameById(id).tags || []).slice(0, 4)) t.tags[tg] = Math.max(t.tags[tg] || 0, 4); }
  save.taste();
}
async function finishSignup(tags) {
  if (cloud) {
    const b = $("#signup2 button[type=submit]"); b.disabled = true; b.textContent = "Création du profil…";
    try {
      const { age, ...prof } = suPending;
      const avatar = await cloud.createProfile(S.session, { ...prof, tags });
      if (age?.ok) { const p = { birth_year: age.birth_year, parent_ok: age.parent_ok, terms_version: Mod.TERMS_V, terms_at: new Date().toISOString() }; await cloud.savePrivate(S.session, p); S.priv = { id: S.session, ...p }; }
      S.users.push({ id: S.session, ...suPending, avatar, bio: "", tags, created: Date.now() });
    } catch (e) { toast(errMsg(e)); if (errMsg(e).includes("déjà pris")) showAuth("profile"); return; }
    finally { b.disabled = false; suGamesBtn(); }
    seedTaste(); login(S.session); startLive(); return toast(`Bienvenue @${suPending.handle}`);
  }
  const u = { id: newId("u"), ...suPending, bio: "", tags, created: Date.now() };
  S.users.push(u); save.users(); $("#suHandle").dataset.touched = ""; S.session = u.id; seedTaste(); login(u.id); toast(`Bienvenue @${u.handle}`);
}
$("#signup2").onsubmit = e => { e.preventDefault(); if (suGames.size >= 3) finishSignup({}); };
$("#su2Skip").onclick = () => { suGames = new Set(); finishSignup({}); };
$("#toSignup").onclick = () => showAuth("signup");
$("#toLogin").onclick = () => showAuth("list");
$("#authList").onclick = e => { const b = e.target.closest("[data-login]"); if (b) login(b.dataset.login); };
function login(id) {
  $("#boot")?.remove();
  const next = leaveGuest(); // un invité qui vient de se connecter : on fera ensuite ce qu'il voulait faire
  S.session = id; if (!cloud) store.set("session", id); $("#auth").classList.add("hidden");
  S.view = "feed"; S.filter = null; S.convId = null; S.ex = { games: [], cats: [] };
  renderMe(); renderTaste(); renderSuggest(); renderBadges(); setView("feed"); window.Quests?.load(true);
  if (cloud) { sessionStorage.removeItem("rsp.adding"); ACC.remember(); }
  if (next) setTimeout(next, 450); else openFromHash();
}

/* ================= mode invité =================
   Sans compte, on regarde « Pour toi », Explorer, le Classement, les profils et les commentaires.
   Le compte n'est demandé qu'au moment d'agir (aimer, hyper, commenter, suivre, publier, Social, Profil…),
   avec la raison ; une fois connecté, l'action demandée est faite tout de suite. */
let guestNext = null;
// Le défi du jour arrive avec le reste. js/defi.js est chargé après ce fichier : à l'ouverture, on attend que la page soit lue,
// sinon il n'existe pas encore. Jamais plus de 2,5 s : l'appli ne l'attend pas davantage.
function avecDefi() {
  const lue = document.readyState !== "loading" ? Promise.resolve() : new Promise(r => document.addEventListener("DOMContentLoaded", r, { once: true }));
  return Promise.race([lue.then(() => window.Defi?.charge()), new Promise(r => setTimeout(r, 2500))]);
}
async function enterGuest() {
  let d = null, err = null; try { [d] = await Promise.all([cloud.loadPublic(), avecDefi()]); } catch (e) { console.warn(e); err = e; }
  if (err && netErr(err)) { const snap = readSnap(null); if (snap) d = snap, S.offline = true; }
  if (!d || !d.clips.length) return showAuth("login"); // lecture publique pas encore ouverte côté base : comme avant
  S.guest = true; S.session = null; document.body.classList.add("guest");
  Object.assign(S, { users: d.users.concat(DEMO.users), games: d.games, clips: d.clips.filter(c => !c.hidden).concat(DEMO.visible), tronque: !!d.tronque, follows: d.follows, notifs: [], convos: [], saved: {} });
  S.blocks = new Set(); S.blockedBy = new Set();
  $("#boot")?.remove(); $("#auth").classList.add("hidden");
  S.view = "feed"; S.filter = null; S.ex = { games: [], cats: [] };
  renderTaste(); setView("feed"); if (S.offline) offBar(); else saveSnap();
  let inv = null; try { inv = sessionStorage.getItem("rsp.invite"); } catch (e) {}
  if (inv) return askAccount("rejoindre le QG où tu es invité");
  if (/[?&]partage=1/.test(location.search)) return askAccount("publier ta vidéo");
  openFromHash();
}
function leaveGuest() {
  if (!S.guest) return null;
  S.guest = false; document.body.classList.remove("guest");
  const n = guestNext; guestNext = null; return n;
}
function askAccount(why, next = null) { guestNext = next; showAuth("login", why); }
$("#liLater").onclick = () => { guestNext = null; $("#auth").classList.add("hidden"); };
const GUEST_WHY = { following: "voir les joueurs que tu suis", me: "avoir ton profil", hubs: "rejoindre la communauté", messages: "écrire aux autres joueurs",
  activity: "voir ton activité", lobbies: "trouver des coéquipiers", lobby: "trouver des coéquipiers", hub: "rejoindre la communauté", chan: "rejoindre la communauté", voice: "rejoindre la communauté", quests: "gagner de l'XP et des récompenses" };
// toucher une action réservée aux comptes : on l'arrête avant les autres écouteurs, et on la garde pour après
addEventListener("click", e => {
  if (!S.guest || e.target.closest("#auth")) return;
  const t = e.target.closest("[data-like],[data-hype],[data-save],[data-share],[data-report],[data-follow],[data-action],[data-cmlike],#cform");
  if (!t) return;
  e.preventDefault(); e.stopImmediatePropagation();
  const cid = t.closest(".clip")?.dataset.id;
  const clip = () => clipById(cid), mid = [innerWidth / 2, innerHeight / 2];
  if (t.matches("[data-like]")) return askAccount("aimer ce clip", () => { const c = clip(); if (c && !(c.likes || []).includes(S.session)) toggleLike(c, ...mid); });
  if (t.matches("[data-hype]")) return askAccount("hyper ce clip et le faire monter de rang", () => { const c = clip(); if (c && !(c.hypes || []).some(h => h.u === S.session)) toggleHype(c, ...mid); });
  if (t.matches("[data-follow]")) { const uid = t.dataset.follow; return askAccount(`suivre @${userById(uid).handle}`, () => { if (!isFollowing(S.session, uid)) toggleFollow(uid); }); }
  if (t.matches("[data-save]")) return askAccount("garder ce clip");
  if (t.matches("[data-share]")) { const c = clip(); return c && shareOut(c); }
  if (t.matches("[data-report]")) return askAccount("signaler ce clip");
  if (t.matches("[data-action]")) { const a = t.dataset.action; return askAccount(a === "upload" ? "publier ton clip" : "continuer", a === "upload" ? () => $('#pad [data-action="upload"]')?.click() : null); }
  return askAccount("commenter");
}, true);
addEventListener("dblclick", e => {
  if (!S.guest) return; const sec = e.target.closest("#feed .clip"); if (!sec) return;
  e.stopImmediatePropagation(); const cid = sec.dataset.id;
  askAccount("aimer ce clip", () => { const c = clipById(cid); if (c && !(c.likes || []).includes(S.session)) toggleLike(c, innerWidth / 2, innerHeight / 2); });
}, true);
document.addEventListener("focusin", e => { if (S.guest && e.target.id === "cinput") { e.target.blur(); askAccount("commenter"); } });
// lien partagé (#clip-…) : on ouvre directement ce clip
function openFromHash() {
  const m = location.hash.match(/^#clip-([\w-]+)$/); if (!m) return;
  history.replaceState(null, "", location.pathname + location.search);
  if (clipById(m[1])) return openClip(m[1]);
  // plus ancien que les 500 clips chargés : on va le chercher
  const none = () => toast("Ce clip n'est plus disponible"); if (!cloud?.clip) return none();
  Promise.resolve(cloud.clip(m[1], S.session)).then(async c => { if (!c?.id || c.hidden) return none(); await needUser(c.uid); if (!clipById(c.id)) S.clips.push(c); openClip(c.id); }).catch(none);
}

/* ---- connexion avec Apple ou Google : à activer dans Supabase (Authentication › Providers), les boutons apparaissent seuls ---- */
let OAUTH = null;
async function oauthProviders() {
  if (OAUTH) return OAUTH;
  try { const j = await fetch(`${CFG.supabaseUrl}/auth/v1/settings`, { headers: { apikey: CFG.supabaseAnonKey } }).then(r => r.json()); OAUTH = ["apple", "google"].filter(p => j.external?.[p]); }
  catch (e) { return []; }
  return OAUTH;
}
$("#oauth").onclick = e => {
  const b = e.target.closest("[data-oauth]"); if (!b || !cloud) return;
  $("#liMsg").textContent = ""; cloud.oauth(b.dataset.oauth).catch(err => { $("#liMsg").textContent = errMsg(err); });
};

/* ---- cloud login (email + password) ---- */
/* anti-robot (Cloudflare Turnstile) : inactif tant que turnstileKey est vide dans js/config.js. Presque toujours invisible.
   Ordre à respecter : la clé dans config.js en ligne d'abord, puis « Captcha protection » dans Supabase (sinon plus personne ne se connecte). */
async function captcha() {
  if (!CFG.turnstileKey) return undefined;
  const ko = () => new Error("captcha"), box = $("#liCaptcha"), d = document.createElement("div");
  if (!window.turnstile) await loadScript(["https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"]).catch(() => { throw ko(); });
  box.replaceChildren(d);
  try { return await new Promise((ok, non) => { window.turnstile.render(d, { sitekey: CFG.turnstileKey, theme: "dark", language: "fr", appearance: "interaction-only", callback: ok, "error-callback": () => { non(ko()); return true; }, "timeout-callback": () => non(ko()) }); }); }
  finally { setTimeout(() => box.contains(d) && box.replaceChildren(), 300); }
}
const PASS_MIN = 8;
async function authSubmit(kind) {
  const email = $("#liEmail").value.trim(), pass = $("#liPass").value, msg = $("#liMsg");
  if (!email || !pass) { msg.textContent = "Remplis ton email et ton mot de passe."; return; }
  // à la création seulement : les comptes d'avant ont pu choisir 6 ou 7 caractères et doivent toujours entrer
  if (kind === "signup" && pass.length < PASS_MIN) { msg.textContent = `Choisis un mot de passe d'au moins ${PASS_MIN} caractères.`; $("#liPass").focus(); return; }
  const btns = $$("#loginForm button"); btns.forEach(b => b.disabled = true); msg.textContent = "";
  try {
    if (kind === "signup") {
      const r = await cloud.signUp(email, pass, await captcha());
      if (r.needsConfirm) { msg.textContent = "On t'a envoyé un email. Clique sur le lien de confirmation, puis reviens te connecter ici."; return; }
      return cloudEnter(r.uid);
    }
    return cloudEnter(await cloud.signIn(email, pass, await captcha()));
  } catch (e) { msg.textContent = errMsg(e); }
  finally { btns.forEach(b => b.disabled = false); }
}
/* ---- mot de passe oublié : un email avec un lien, qui rouvre Klutchy sur « Nouveau mot de passe » ---- */
$("#liEye").onclick = () => { const i = $("#liPass"), on = i.type === "password"; i.type = on ? "text" : "password"; $("#liEye").textContent = on ? "Cacher" : "Voir"; $("#liEye").setAttribute("aria-pressed", on); };
$("#liForgot").onclick = async () => {
  const email = $("#liEmail").value.trim(), msg = $("#liMsg"), b = $("#liForgot");
  if (!/^\S+@\S+\.\S+$/.test(email)) { msg.textContent = "Écris d'abord ton email au-dessus, puis touche « Mot de passe oublié »."; $("#liEmail").focus(); return; }
  b.disabled = true; msg.textContent = "";
  // même message que le compte existe ou non : on ne dit pas à un inconnu qui est inscrit
  try { await cloud.forgot(email, await captcha()); msg.textContent = "Si un compte existe avec cet email, un lien vient de partir. Regarde aussi dans les indésirables."; }
  catch (e) { msg.textContent = /rate|429|seconds/i.test(e?.message || "") ? "Trop de demandes. Réessaie dans quelques minutes." : errMsg(e); }
  finally { b.disabled = false; }
};
function checkRecovery() {
  if (cloud?.linkError) { cloud.linkError = false; history.replaceState(null, "", location.pathname + location.search); return toast("Ce lien a expiré. Redemande-en un depuis la connexion."); }
  if (!cloud?.recovery || !S.session) return; cloud.recovery = false; $("#npPass").value = ""; $("#npMsg").textContent = ""; open("newpass"); setTimeout(() => $("#npPass").focus(), 350);
}
$("#npForm").onsubmit = async e => {
  e.preventDefault(); const p = $("#npPass").value, b = $("#npGo"); if (p.length < PASS_MIN) { $("#npMsg").textContent = `${PASS_MIN} caractères minimum.`; return; }
  b.disabled = true;
  try { await cloud.newPassword(p); close("newpass"); toast("Mot de passe changé"); }
  catch (err) { $("#npMsg").textContent = /different|same/i.test(err?.message || "") ? "Choisis un mot de passe différent de l'ancien." : errMsg(err); }
  finally { b.disabled = false; }
};
$("#loginForm").onsubmit = e => { e.preventDefault(); authSubmit("login"); };
$("#liSignup").onclick = () => authSubmit("signup");

/* ---- sync with the server ---- */
const isBlocked = uid => !!uid && (S.blocks?.has(uid) || S.blockedBy?.has(uid));
window.isBlocked = isBlocked;
let lastSync = 0;
async function sync() {
  if (!cloud || !S.session) return;
  const who = S.session, [d] = await Promise.all([cloud.loadAll(who), avecDefi()]), prev = new Map(S.convos.map(c => [c.id, c])), had = new Map(S.clips.map(c => [c.id, c]));
  if (S.session !== who) return; // on a changé de compte pendant le chargement
  // un clip déjà là garde le même objet : ses commentaires chargés restent, et une action en cours s'applique au bon clip
  const clips = d.clips.map(c => { const p = had.get(c.id); return p ? Object.assign(p, c) : c; });
  // les joueurs déjà rencontrés restent, sauf ceux lus sans compte (profil incomplet) ; les listes et les nombres seront redemandés
  const recus = new Set(d.users.map(u => u.id)), gardes = S.users.filter(u => !u.demo && !u.pub && !recus.has(u.id));
  [ABSENT, PROFIL, CHERCHE, CLIP_VU].forEach(m => m.clear()); NB.forEach(n => n.at = 0);
  Object.assign(S, { users: d.users.concat(gardes, DEMO.users), tronque: !!d.tronque, games: d.games, clips: clips.filter(c => c.created <= Date.now() + 6e4 || c.uid !== who).concat(DEMO.visible), prog: clips.filter(c => c.uid === who && c.created > Date.now() + 6e4), follows: d.follows, notifs: d.notifs, saved: { [S.session]: d.saved } });
  S.blocks = new Set(d.blocks || []); S.blockedBy = new Set(d.blockedBy || []); S.priv = d.priv;
  // les comptes bloqués (dans un sens ou dans l'autre) disparaissent : clips, commentaires, notifications, messages
  if (S.blocks.size || S.blockedBy.size) {
    S.clips = S.clips.filter(c => !isBlocked(c.uid)); S.clips.forEach(c => { if (c.cm) c.cm = c.cm.filter(m => !isBlocked(m.u)); });
    S.notifs = S.notifs.filter(n => !isBlocked(n.from)); d.convos.forEach(c => { c.msgs = c.msgs.filter(m => !isBlocked(m.u)); });
  }
  S.convos = d.convos.map(c => { const p = prev.get(c.id); if (p) { c._ready = p._ready; c._q = p._q; } return c; });
  prev.forEach(p => { if (p._ready && !p._done && !S.convos.some(c => c.id === p.id)) S.convos.push(p); }); // still being created
  lastSync = Date.now();
}
// sans perdre ce qu'on est en train d'écrire
function redessineMessages() { const i = $("#msgIn"), val = i?.value, foc = document.activeElement === i; renderConvs(); renderThread(); const n = $("#msgIn"); if (n && val) n.value = val; if (n && foc) n.focus(); }
// des joueurs qui manquaient viennent d'arriver (attente) : l'écran affiché se redessine
function repeindre() {
  const v = S.view;
  if (v === "messages") redessineMessages(); else if (v === "activity") renderActivity(); else if (v === "profile") renderProfile();
  else if (v === "search") renderSearch(); else if (v === "classement") renderRanking(); else window.Social?.repeindre?.(v);
  if (cmClip && $("#comments").classList.contains("open")) renderComments();
}
window.afterSyncApp = () => afterSync();
function afterSync() {
  if (!me()) return;
  window.Mod?.afterSync();
  window.checkInvite?.(); window.checkShare?.(); window.checkRef?.();
  renderMe(); renderBadges(); renderSuggest(); renderTaste(); window.Quests?.poke();
  const v = S.view;
  if (FEEDS.includes(v)) { const els = $$("#feed .clip"); if (!els.length) renderFeed(); else els.forEach(el => { const c = clipById(el.dataset.id); if (c) refreshClip(c); }); }
  else if (v === "messages") redessineMessages();
  else if (v === "activity") renderActivity();
  else if (v === "profile") renderProfile();
  else if (v === "search") renderSearch();
  else if (v === "explore") updateExCta();
  if ($("#comments").classList.contains("open") && cmClip) { const c = clipById(cmClip.id); if (c) { cmClip = c; loadComments(c); } }
}
/* ---- direct ----
   Trois niveaux, du plus léger au plus lourd :
   1. onLive : ce qui te concerne arrive tout seul (notification, message, nouveau clip) et s'ajoute sans rien recharger ;
   2. catchUp : au retour dans l'appli et toutes les 5 minutes, on demande seulement ce qui est arrivé depuis la dernière fois ;
   3. sync : tout recharger. À l'ouverture, puis au plus toutes les 30 minutes (compteurs, profils modifiés). */
let unsub = null, syncT = null, poll = null, catching = false;
const FULL_SYNC = 30 * 60e3;
const resync = () => { clearTimeout(syncT); syncT = setTimeout(() => sync().then(afterSync).catch(e => console.warn(e)), 500); };
const lastAt = l => l.reduce((m, x) => Math.max(m, x.at || x.created || 0), 0);
async function catchUp() {
  if (!cloud || !me() || catching) return;
  if (Date.now() - lastSync > FULL_SYNC || !cloud.since) return resync();
  catching = true;
  try {
    // les heures viennent des lignes du serveur (pas de la montre du téléphone, qui peut être décalée) ; nos propres messages portent la nôtre, on les laisse de côté
    const d = await cloud.since(S.session, { clips: Math.max(0, lastAt(S.clips.filter(c => c.uid !== S.session && !c.demo)) - 35 * 6e4) /* un clip programmé peut sortir avec une date plus ancienne que le dernier vu */, notifs: lastAt(S.notifs), messages: lastAt(S.convos.flatMap(c => c.msgs.filter(m => m.u !== S.session))) });
    for (const t of ["clips", "notifs", "messages"]) for (const r of d[t]) onLive(t, { eventType: "INSERT", new: r });
  } catch (e) { console.warn(e); } finally { catching = false; }
}
// les joueurs qu'on s'apprête à afficher : ceux qu'on n'a pas encore sont demandés ensemble
const asking = new Map();
function needUser(...ids) {
  if (!cloud?.joueurs) return Promise.resolve();
  const l = [...new Set(ids)].filter(id => UUID.test(id || "") && !absent(id) && !S.users.some(u => u.id === id)), neufs = l.filter(id => !asking.has(id));
  if (neufs.length) {
    const p = Promise.resolve(cloud.joueurs(neufs, S.guest)).then(us => { connus(us); const la = new Set(us.map(u => u.id)); neufs.forEach(id => la.has(id) || ABSENT.set(id, Date.now() + 36e5)); })
      .catch(e => { console.warn(e); neufs.forEach(id => ABSENT.set(id, Date.now() + 3e4)); }).finally(() => neufs.forEach(id => asking.delete(id)));
    neufs.forEach(id => asking.set(id, p));
  }
  return Promise.all(l.map(id => asking.get(id)));
}
async function onLive(table, p) {
  const r = p.new || {};
  if (table === "messages") {
    const c = S.convos.find(x => x.id === r.convo_id); if (!c) return resync(); // une nouvelle conversation
    if (isBlocked(r.uid) || c.msgs.some(m => m.id === r.id)) return;
    await needUser(r.uid); if (c.msgs.some(m => m.id === r.id)) return;
    const m = cloud.toMsg(r); c.msgs.push(m); c.msgs.sort((a, b) => a.at - b.at); c.last = Math.max(c.last, m.at);
    if (S.view === "messages") { renderConvs(); if (S.convId === c.id) renderThread(); }
    renderBadges(); return window.Desktop?.rail();
  }
  if (table === "notifs") {
    if (S.notifs.some(n => n.id === r.id) || isBlocked(r.from_id)) return;
    const n = cloud.toNotif(r); S.notifs.unshift(n); S.notifs.sort((a, b) => b.at - a.at); await needUser(n.from);
    const c = n.clipId && clipById(n.clipId);
    if (c && c.uid === S.session && n.at > lastSync - 5000) { // ton clip bouge sous tes yeux
      if (n.type === "like") c.likesBase = (c.likesBase || 0) + 1;
      if (n.type === "hype" && !c.hypes.some(h => h.u === n.from)) c.hypes.push(...(n.text === "super" ? [{ u: n.from, at: n.at, s: 1 }, { u: null, at: n.at }, { u: null, at: n.at }] : [{ u: n.from, at: n.at }]));
      if (n.type === "comment" && !(cmClip === c && $("#comments").classList.contains("open"))) c.nc = (c.nc || 0) + 1;
      refreshClip(c);
    }
    // un rang annoncé : on relit les Hypes de ce clip, pour qu'il s'ouvre au bon rang
    if ((n.type === "rank" || n.type === "find") && c && (TIERS.find(x => x[0] === n.text)?.[2] || 0) > c.hypes.length) { const f = await cloud.clip(c.id, S.session).catch(() => null); if (f?.hypes) { c.hypes = f.hypes; c.reperes = false; refreshClip(c); } }
    if (n.type === "podium") window.Defi?.charge();
    if (n.type === "follow" && n.at > lastSync - 5000) bougeNb(S.session, "a", 1);
    renderBadges(); window.Quests?.poke(); if (S.view === "activity") renderActivity(); return;
  }
  if (table === "clips") {
    if (r.hidden || r.uid === S.session || isBlocked(r.uid) || clipById(r.id)) return;
    await needUser(r.uid); const c = await cloud.clip(r.id, S.session).catch(() => null); if (!c?.id || clipById(c.id)) return;
    if (c.game && !GAME_IDX.has(c.game) && !S.games.some(g => g.id === c.game)) { const g = await cloud.game(c.game).catch(() => null); if (g?.id) S.games.unshift(g); }
    S.clips.unshift(c); FRESH.push(c.id);
    if (S.view === "feed" || S.view === "following") { if (!$("#feed .clip")) return renderFeed(); showNewPill(); }
    return;
  }
  const c = S.convos.find(x => x.id === (r.convo_id || r.id || p.old?.convo_id));
  if (table === "convo_members" && p.eventType === "UPDATE") { if (c) { c.read[r.uid] = Date.parse(r.read_at); if (r.uid === S.session) renderBadges(); } return; }
  if (table === "convo_members" && p.eventType === "DELETE" && !c) return; // la base prévient tout le monde des départs : seuls nos groupes comptent
  if (table === "convos" && c) { c.name = r.name || ""; if (S.view === "messages") { renderConvs(); if (S.convId === c.id) renderThread(); } return; }
  resync();
}
// clips arrivés pendant qu'on regarde : une pastille en haut du fil, et ils passent en tête quand on la touche
const FRESH = [];
function showNewPill() { const n = FRESH.length, el = $("#newPill"); if (!n) return; el.textContent = n > 1 ? `${n} nouveaux clips` : "1 nouveau clip"; el.classList.add("show"); }
const onFocus = () => { majHypes(); catchUp(); };
function startLive() {
  if (!cloud) return; stopLive();
  unsub = cloud.subscribe(S.session, onLive, catchUp); poll = setInterval(() => { if (!document.hidden) catchUp(); }, 5 * 60e3); addEventListener("focus", onFocus);
}
function stopLive() { unsub?.(); unsub = null; cmStop?.(); cmStop = null; clearInterval(poll); removeEventListener("focus", onFocus); }
// Direct économe : Supabase gratuit n'accepte que 200 connexions en direct à la fois. 20 s après que l'appli passe
// en arrière-plan (téléphone verrouillé, autre appli), on ferme toutes ses connexions, sauf pendant un appel vocal ;
// au retour, on rebranche et on rattrape ce qui a changé. Ne compte ainsi que qui a vraiment l'appli sous les yeux.
let liveNapT = null, liveNap = false;
document.addEventListener("visibilitychange", () => {
  if (!cloud || !S.session) return;
  clearTimeout(liveNapT);
  if (document.hidden) liveNapT = setTimeout(() => {
    if (!document.hidden) return;
    if (typeof Voice !== "undefined" && Voice.ch) return;
    stopLive(); window.Social?.sleep(); liveNap = true;
  }, 20000);
  else if (liveNap) { liveNap = false; startLive(); catchUp(); window.Social?.wake(S.view); if (cmClip && $("#comments").classList.contains("open")) openComments(cmClip); }
});
async function cloudEnter(uid) {
  S.session = uid;
  try { await sync(); } catch (e) {
    const snap = netErr(e) && readSnap(uid);
    if (snap) { useSnap(snap); if (me()) return login(uid); }
    toast(errMsg(e)); return showAuth("login");
  }
  if (!me()) return showAuth("profile"); // account exists but no profile yet
  login(uid); startLive(); window.Mod?.afterSync(); window.Perm?.afterLogin(); saveSnap();
}

/* ================= hors connexion =================
   Après chaque chargement réussi, on garde sur l'appareil les 40 derniers clips (et leurs auteurs).
   Sans réseau au démarrage, l'appli s'ouvre avec eux et un bandeau le dit ; elle se recharge seule au retour du réseau. */
const netErr = e => !navigator.onLine || e instanceof TypeError || /fetch|network|load failed|timed out/i.test(e?.message || "");
function saveSnap() {
  clearTimeout(saveSnap.t);
  saveSnap.t = setTimeout(() => {
    try {
      const clips = S.clips.filter(c => !c.demo && !c.hidden).slice(0, 40).map(({ blob, ...c }) => c);
      const ids = new Set([S.session, ...clips.map(c => c.uid), ...clips.flatMap(c => (c.cm || []).map(m => m.u))]);
      localStorage.setItem("rsp.snap", JSON.stringify({ uid: S.session || null, at: Date.now(), users: S.users.filter(u => !u.demo && ids.has(u.id)), games: S.games, clips, follows: S.follows.filter(f => f.from === S.session || f.to === S.session) }));
    } catch (e) {}
  }, 1500);
}
function readSnap(uid) {
  try { const s = JSON.parse(localStorage.getItem("rsp.snap")); return s && (s.uid || null) === (uid || null) && s.clips?.length ? s : null; } catch (e) { return null; }
}
function useSnap(s) {
  Object.assign(S, { users: s.users.concat(DEMO.users), games: s.games || [], clips: s.clips.concat(DEMO.visible), follows: s.follows || [], notifs: [], convos: [] });
  S.blocks = new Set(); S.blockedBy = new Set(); S.offline = true; offBar();
}
function offBar() { $("#offBar")?.classList.toggle("show", !navigator.onLine || !!S.offline); }
addEventListener("offline", offBar);
addEventListener("online", () => { if (S.offline) return location.reload(); offBar(); });

/* ================= boot ================= */
(async function boot() {
  const cloudP = CLOUD ? (window.supabase ? Promise.resolve() : loadScript(SUPABASE_JS)).then(() => import("./cloud.js")).then(m => m.createCloud(CFG)).catch(e => { console.warn(e); return null; }) : Promise.resolve(null);
  const [cat, demoClips, cl] = await Promise.all([fetch("assets/games.json").then(r => r.json()).catch(() => []), DEMO.load(), cloudP]);
  CATALOG = cat; CATALOG.forEach(g => GAME_IDX.set(g.id, g));
  S.users = S.users.filter(u => !u.demo).concat(DEMO.users);
  cloud = cl;
  if (CLOUD && !cloud) toast("Impossible de joindre le serveur. Vérifie ta connexion.");
  if (cloud) {
    cloud.onTokens((ev, s) => { if (s && (ev === "TOKEN_REFRESHED" || ev === "SIGNED_IN")) ACC.tokens(s); });
    let uid = null; try { uid = await cloud.session(); } catch (e) {}
    await (uid ? cloudEnter(uid) : enterGuest()); return checkRecovery();
  }
  const rows = await db.all();
  S.clips = rows.filter(r => r.blob).map(r => ({ ...r, src: URL.createObjectURL(r.blob) })).concat(demoClips);
  if (me()) login(S.session); else showAuth();
})();
// other tabs on this device (another account) can change shared data
addEventListener("storage", e => {
  if (cloud || !e.key || !e.key.startsWith("rsp.")) return; const k = e.key.slice(4); if (k in S && k !== "session") S[k] = store.get(k, S[k]);
  if (!me()) return; renderBadges(); if (S.view === "messages") { renderConvs(); renderThread(); } if (S.view === "activity") renderActivity();
});

/* ================= installable app (PWA) ================= */
const standalone = () => matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
let installPrompt = null;
function renderInstall() { const show = !standalone(); $("#acInstall").classList.toggle("hidden", !show); $("#sideInstall").classList.toggle("hidden", !installPrompt); }
addEventListener("beforeinstallprompt", e => { e.preventDefault(); installPrompt = e; renderInstall(); if (typeof GATED !== "undefined" && GATED) renderGate(); });
addEventListener("appinstalled", () => { installPrompt = null; renderInstall(); toast("Klutchy est installé"); });
async function doInstall() {
  close("account");
  if (installPrompt) { installPrompt.prompt(); const r = await installPrompt.userChoice.catch(() => null); if (r?.outcome === "accepted") installPrompt = null; renderInstall(); }
  else open("install");
}
const sonsRow = () => $("#acSons").setAttribute("aria-checked", store.get("sons", true) !== false);
$("#acSons").onclick = () => { store.set("sons", store.get("sons", true) === false); sonsRow(); }; sonsRow();
$("#acInstall").onclick = doInstall; $("#sideInstall").onclick = doInstall;
renderInstall();
if ("serviceWorker" in navigator && location.protocol !== "file:") (function () {
  /* Nouvelle version : elle s'installe en silence, puis l'appli se recharge quand on la quitte des yeux, jamais pendant
     un envoi, un appel, un brouillon ou une fenêtre ouverte. On cherche une mise à jour au plus une fois par heure. */
  const had = !!navigator.serviceWorker.controller; let ready = false, last = Date.now(), reg = null;
  const busy = () => $(".scrim.open,.comments.open") || upFile || (typeof Voice !== "undefined" && Voice.ch) || $(".up-pill.show") || [...$$("input,textarea")].some(i => i.offsetParent && /text|search|^$/.test(i.type === "textarea" ? "text" : i.type) && i.value) || S.convos.some(c => c._draft);
  navigator.serviceWorker.register("sw.js").then(r => reg = r).catch(() => {});
  navigator.serviceWorker.addEventListener("controllerchange", () => { if (had) ready = true; });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) { if (ready) setTimeout(() => { if (document.hidden && !busy()) location.reload(); }, 3000); }
    else if (Date.now() - last > 36e5) { last = Date.now(); reg?.update().catch(() => {}); }
  });
})();


/* ================= install guide =================
   On a phone, Klutchy works in the browser; installing it (full screen, notifications) is offered, never forced.
   Add ?web=1 to the address to skip the guide while testing. */
const UA = navigator.userAgent;
const isIOS = /iPhone|iPad|iPod/.test(UA) || (navigator.maxTouchPoints > 1 && /Macintosh/.test(UA));
const isAndroid = /Android/.test(UA);
const isPhone = isIOS || isAndroid || /Mobi/.test(UA);
const inAppBrowser = /Instagram|FBAN|FBAV|TikTok|musical_ly|Snapchat|Line\/|Twitter/.test(UA);
function needGate() {
  if (!isPhone || standalone()) return false;
  try { if (new URLSearchParams(location.search).has("web")) sessionStorage.setItem("rsp.web", "1"); if (sessionStorage.getItem("rsp.web")) return false; } catch (e) {}
  return true;
}
function renderGate() {
  const step = (txt, ic, pulse) => `<li><span class="n"></span><span>${txt}</span>${ic ? `<span class="ic ${pulse ? "pulse" : ""}">${ic}</span>` : ""}</li>`;
  const appIcon = `<img src="assets/icons/klutchy-192.png?v=6" alt="" style="width:30px;height:30px;border-radius:8px">`;
  let steps;
  if (inAppBrowser) steps = [step("Touche <b>⋯</b> ou <b>⋮</b> en haut de l'écran", icon("dots"), true), step(`Choisis « <b>Ouvrir dans ${isIOS ? "Safari" : "le navigateur"}</b> »`), step("Suis le guide qui s'affiche là-bas")];
  else if (isIOS) steps = [step(`Touche le bouton <b>Partager</b>${/CriOS|FxiOS|EdgiOS/.test(UA) ? " (en haut à droite)" : " en bas de l'écran"}`, icon("ios-share"), true),
    step("Fais défiler et choisis « <b>Sur l'écran d'accueil</b> »", icon("addsq")), step("Ouvre <b>Klutchy</b> depuis son icône", appIcon)];
  else steps = [step("Touche le menu <b>⋮</b> en haut à droite", icon("kebab"), true), step("Choisis « <b>Installer l'application</b> » ou « <b>Ajouter à l'écran d'accueil</b> »", icon("addsq")), step("Ouvre <b>Klutchy</b> depuis son icône", appIcon)];
  $("#gateSteps").innerHTML = steps.join("");
  const inv = (location.hash.match(/qg=([a-z0-9]+)/i) || [])[1] || (() => { try { return sessionStorage.getItem("rsp.invite"); } catch (e) {} })();
  if (inv && !$("#gateInvite")) {
    $("#gateSteps").insertAdjacentHTML("beforebegin", `<div class="gate-invite" id="gateInvite"><b>Tu es invité dans un QG</b><span>Une fois l'app ouverte : Social → QG → « Rejoindre avec un code »</span><button class="btn sec" id="gateCode">Copier le code ${esc(inv)}</button></div>`);
    $("#gateCode").onclick = () => { navigator.clipboard?.writeText(inv).then(() => toast("Code copié"), () => {}); };
  }
  $$("#gateSteps .n").forEach((n, i) => n.textContent = i + 1);
  $("#gateArrow").classList.toggle("hidden", !(isIOS && /iPhone/.test(UA) && !/CriOS|FxiOS|EdgiOS/.test(UA) && !inAppBrowser));
  $("#gateInstall").classList.toggle("hidden", !installPrompt);
  $("#gateNote").textContent = "Déjà installée ? Ouvre Klutchy depuis ton écran d'accueil.";
}
$("#gateInstall").onclick = async () => { if (!installPrompt) return; installPrompt.prompt(); await installPrompt.userChoice.catch(() => null); installPrompt = null; renderGate(); };
// L'installation n'est plus obligatoire : on regarde d'abord dans le navigateur, puis on la propose
// sans bloquer (après 3 clips regardés), au plus une fois tous les 3 jours. Le guide #gate s'ouvre à la demande.
const GATED = false;
function nudgeInstall() {
  if (!needGate() || VIEWED.size < 3 || nudgeInstall.done) return;
  let last = 0; try { last = +localStorage.getItem("rsp.instNudge") || 0; } catch (e) {}
  if (Date.now() - last < 3 * 864e5) return;
  nudgeInstall.done = true; $("#instCard").classList.remove("hidden");
}
function closeInstCard() { $("#instCard").classList.add("hidden"); try { localStorage.setItem("rsp.instNudge", Date.now()); } catch (e) {} }
$("#instX").onclick = closeInstCard;
$("#instGo").onclick = async () => {
  closeInstCard();
  if (installPrompt) { installPrompt.prompt(); await installPrompt.userChoice.catch(() => null); installPrompt = null; return renderInstall(); }
  renderGate(); $("#gate").classList.remove("hidden");
};
$("#gateLater").onclick = () => $("#gate").classList.add("hidden");
addEventListener("appinstalled", () => { $("#instCard").classList.add("hidden"); $("#gateNote").textContent = "C'est installé ! Ouvre Klutchy depuis ton écran d'accueil."; });

/* computer: QR code to open Klutchy on a phone */
(function () {
  const url = location.origin + location.pathname, local = /localhost|127\.0\.0\.1/.test(location.hostname);
  $("#deskUrl").textContent = local ? "Lien local : il ne marche que sur cet ordinateur. Mets Klutchy en ligne pour scanner le code." : url.replace(/^https?:\/\//, "");
  if (!isDesk()) return; // sur téléphone, il n'est jamais affiché
  loadScript(QR_JS).then(() => { const q = qrcode(0, "M"); q.addData(url); q.make(); $("#qr").innerHTML = q.createSvgTag({ cellSize: 4, margin: 0, scalable: true }); }).catch(() => $("#qr").classList.add("hidden"));
})();

/* ---- glisser vers la droite pour revenir en arrière (profil ouvert depuis le fil, QG, salons, conversations…) ---- */
(function swipeBack() {
  let g = null;
  const blocked = t => t.closest("input,textarea,select,video,.bar,.scrim,.comments,.dock,[data-noswipe]") ||
    [...function* () { for (let e = t; e && e !== document.body; e = e.parentElement) yield e; }()].some(e => e.scrollWidth > e.clientWidth + 4 && /auto|scroll/.test(getComputedStyle(e).overflowX));
  const backBtn = cur => [...cur.querySelectorAll('[aria-label="Retour"]')].find(b => b.offsetParent && !b.matches("[data-pback]"));
  document.addEventListener("touchstart", e => {
    g = null; if (isDesk() || e.touches.length > 1 || $(".scrim.open,.comments.open")) return;
    // un clip ouvert seul (depuis un profil, une grille…) : glisser vers la droite, même sur la vidéo, ramène d'où on vient
    const single = S.view === "single", cur = viewEl(S.view);
    if (!cur || !cur.contains(e.target) || (single ? e.target.closest(".bar,[data-seek],.acts,.more-menu,[data-noswipe]") : blocked(e.target))) return;
    const st = S.view === "profile" && NAV.stack.length ? NAV.stack[NAV.stack.length - 1] : null, btn = st ? null : single ? $("#filterClear") : backBtn(cur);
    if (!st && !btn) return;
    g = { x: e.touches[0].clientX, y: e.touches[0].clientY, t: Date.now(), cur, st, btn, live: false, dx: 0, els: [] };
  }, { passive: true });
  document.addEventListener("touchmove", e => {
    if (!g) return; const dx = e.touches[0].clientX - g.x, dy = e.touches[0].clientY - g.y;
    if (!g.live) {
      if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return;
      if (dx <= 0 || Math.abs(dy) * 1.2 > dx) { g = null; return; }
      g.live = true; g.t = Date.now(); g.x += 10;
      const to = g.st ? viewEl(g.st.v) : null;
      if (to && to !== g.cur) { g.els = navShowUnder(to, g.st.v); if (FEEDS.includes(g.st.v)) to.scrollTop = g.st.top; }
      g.cur.classList.add("nav-top"); g.w = g.cur.offsetWidth; // mesuré une fois : aucune lecture de mise en page pendant le geste
    }
    // écouteur passif : le navigateur défile sans attendre le script ; touch-action:pan-y (recadrage.css) empêche déjà
    // le défilement horizontal natif, plus besoin de preventDefault
    g.dx = Math.max(0, e.touches[0].clientX - g.x); const p = g.dx / g.w;
    g.cur.style.transform = `translateX(${g.dx}px)`; g.els.forEach(el => el.style.transform = `translateX(${-26 * (1 - p)}%)`);
  }, { passive: true });
  const end = () => {
    if (!g) return; const k = g; g = null; if (!k.live) return;
    const w = k.cur.offsetWidth, v = k.dx / Math.max(1, Date.now() - k.t), go = k.dx > w * .33 || (k.dx > 50 && v > .45);
    if (go && k.st) { k.els.forEach(el => el.classList.remove("nav-under")); return goBack(k.dx); }
    if (go) { // page avec un bouton Retour : on finit de la faire sortir, puis la page d'avant arrive par la gauche
      const a = k.cur.animate([{ transform: `translateX(${k.dx}px)` }, { transform: "translateX(100%)" }], { duration: 200, easing: "cubic-bezier(.2,.7,.3,1)", fill: "forwards" });
      navDone(a, 200, () => {
        NAV.anim = "back"; const before = S.view; k.btn.click();
        k.cur.classList.remove("nav-top"); a.cancel(); k.cur.style.transform = "";
        if (NAV.anim === "back" || S.view === before) { NAV.anim = ""; viewEl(S.view).animate([{ transform: "translateX(-30%)", opacity: .4 }, { transform: "none", opacity: 1 }], { duration: 380, easing: NAV_EASE }); }
      });
      return;
    }
    const p = k.dx / w, o = { duration: 280, easing: NAV_EASE };
    k.cur.style.transform = ""; k.els.forEach(el => el.style.transform = "");
    k.els.forEach(el => el.animate([{ transform: `translateX(${-26 * (1 - p)}%)` }, { transform: "translateX(-26%)" }], o));
    const a = k.cur.animate([{ transform: `translateX(${k.dx}px)` }, { transform: "none" }], o);
    navDone(a, o.duration, () => navTidy([...k.els, k.cur]));
  };
  document.addEventListener("touchend", end); document.addEventListener("touchcancel", end);
})();

/* ---- glisser à gauche ou à droite, comme sur TikTok :
   Abonnements ⇄ Explorer ⇄ Pour toi, QG ⇄ Messages ⇄ Notifs, onglets du profil et des objectifs ;
   depuis Pour toi, glisser vers la gauche ouvre le profil du créateur (on revient en glissant vers la droite) ---- */
(function swipeTabs() {
  let g = null;
  const TOP = ["following", "explore", "feed"], INBOX = ["hubs", "messages", "activity", "lobbies"], KEEP = {};
  const hscroll = t => { for (let e = t; e && e !== document.body; e = e.parentElement) if (e.scrollWidth > e.clientWidth + 4 && /auto|scroll/.test(getComputedStyle(e).overflowX)) return true; return false; };
  const blocked = t => t.closest("input,textarea,select,.bar,[data-seek],.scrim,.comments,.dock,.topbar,.seg,[data-noswipe]") || hscroll(t);
  const hasBack = cur => [...cur.querySelectorAll('[aria-label="Retour"]')].some(b => b.offsetParent && !b.matches("[data-pback]"));
  const tabs = () => {
    if (TOP.includes(S.view)) return TOP.map(v => $(`#topbar > [data-view="${v}"]`));
    if (INBOX.includes(S.view)) return INBOX.map(v => $(`#seg > [data-view="${v}"]`)).filter(Boolean);
    if (S.view === "profile") return $$("#profile .ptabs [data-ptab]");
    if (S.view === "quests") return $$(".q-per [data-qper]");
    return [];
  };
  const panes = cur => {
    if (INBOX.includes(S.view)) return ["#activity", "#msgs", "#hubsPane"].map(q => $(q)).filter(e => e && !e.classList.contains("hidden"));
    const t = (S.view === "profile" || S.view === "quests") && cur.querySelector(".ptabs");
    if (t) { const a = []; for (let e = t.nextElementSibling; e; e = e.nextElementSibling) a.push(e); return a; }
    return [cur];
  };
  // la traînée de lumière sous l'onglet actif suit le doigt
  const bar = () => TOP.includes(S.view) ? $(`#topbar > [data-view="${S.view === "explore" ? "explore" : S.view}"].on`) : viewEl(S.view)?.querySelector(".ptabs button.on");
  // changer d'onglet du haut garde la place dans chaque fil (on retrouve le clip qu'on regardait)
  const go = b => {
    if (!b.dataset.view) return b.click();
    if (FEEDS.includes(S.view)) KEEP[S.view] = $("#feed").scrollTop;
    setView(b.dataset.view);
    if (FEEDS.includes(S.view) && KEEP[S.view]) $("#feed").scrollTop = KEEP[S.view];
  };
  document.addEventListener("touchstart", e => {
    g = null; if (isDesk() || e.touches.length > 1 || $(".scrim.open,.comments.open")) return;
    const cur = viewEl(S.view); if (!cur || !cur.contains(e.target) || blocked(e.target)) return;
    const sub = INBOX.includes(S.view) && hasBack(cur);
    const list = sub ? [] : tabs(), i = list.findIndex(b => b?.classList.contains("on"));
    const clip = ["feed", "results", "single"].includes(S.view) ? e.target.closest(".clip") : null;
    const back = (S.view === "profile" && NAV.stack.length) || S.view === "single" || hasBack(cur); // vers la droite, c'est le retour arrière qui prend le geste
    const prev = !back && i > 0 ? list[i - 1] : null, next = i >= 0 && i < list.length - 1 ? list[i + 1] : null;
    const uid = clip && !next ? clipById(clip.dataset.id)?.uid : null;
    if (!prev && !next && !uid) return;
    g = { x: e.touches[0].clientX, y: e.touches[0].clientY, t: Date.now(), cur, prev, next, uid, back, live: false, dx: 0, on: list[i] || null };
  }, { passive: true });
  document.addEventListener("touchmove", e => {
    if (!g) return; const dx = e.touches[0].clientX - g.x, dy = e.touches[0].clientY - g.y;
    if (!g.live) {
      if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return;
      if (Math.abs(dy) * 1.3 > Math.abs(dx) || (dx > 0 && g.back)) { g = null; return; }
      g.live = true; g.t = Date.now(); g.x += Math.sign(dx) * 10;
      g.moving = dx < 0 && !g.next ? [g.cur] : panes(g.cur); // vers le profil du créateur, c'est toute la page qui part
      // tout ce qu'il faut mesurer, une seule fois, avant d'écrire le moindre style : pas de mise en page forcée à chaque mouvement
      g.w = g.cur.offsetWidth;
      const L = b => b ? b.getBoundingClientRect().left : 0, l0 = L(g.on);
      g.dNext = g.on && g.next ? L(g.next) - l0 : 0; g.dPrev = g.on && g.prev ? L(g.prev) - l0 : 0;
      document.body.classList.add("sw-drag");
    }
    g.dx = e.touches[0].clientX - g.x;
    const ok = g.dx < 0 ? (g.next || g.uid) : g.prev, f = ok ? .45 : .12;
    const op = ok ? 1 - Math.min(.35, Math.abs(g.dx) / g.w * .5) : 1;
    g.moving.forEach(m => { m.style.transform = `translateX(${g.dx * f}px)`; m.style.opacity = op; });
    const nb = g.dx < 0 ? g.next : g.prev, d = g.dx < 0 ? g.dNext : g.dPrev;
    if (g.on && nb) g.on.style.setProperty("--sx", `${Math.round(d * Math.min(1, Math.abs(g.dx) / (g.w * .6)))}px`);
  }, { passive: true });
  const end = () => {
    if (!g) return; const k = g; g = null; if (!k.live) return;
    const w = k.cur.offsetWidth, sp = Math.abs(k.dx) / Math.max(1, Date.now() - k.t), far = Math.abs(k.dx) > w * .22 || (Math.abs(k.dx) > 40 && sp > .4);
    const target = k.dx < 0 ? (k.next || (k.uid ? "profile" : null)) : k.prev;
    const froms = k.moving.map(m => { const f = { transform: m.style.transform || "none", opacity: m.style.opacity || 1 }; m.style.transform = ""; m.style.opacity = ""; return f; });
    const oldLeft = k.on?.getBoundingClientRect().left, sx = parseFloat(k.on?.style.getPropertyValue("--sx")) || 0;
    document.body.classList.remove("sw-drag");
    if (!far || !target) { k.on?.style.removeProperty("--sx"); k.moving.forEach((m, j) => m.animate([froms[j], { transform: "none", opacity: 1 }], { duration: 260, easing: NAV_EASE })); return; }
    k.on?.style.removeProperty("--sx");
    if (target === "profile") return openProfile(k.uid);
    go(target);
    // la traînée part d'où le doigt l'a laissée et glisse jusqu'au nouvel onglet
    const nb = bar();
    if (nb && oldLeft != null && !reducedMotion()) {
      document.body.classList.add("sw-drag"); nb.style.setProperty("--sx", `${oldLeft + sx - nb.getBoundingClientRect().left}px`); void nb.offsetWidth;
      document.body.classList.remove("sw-drag"); nb.style.removeProperty("--sx");
    }
    try { navigator.vibrate?.(6); } catch (e) {}
    if (reducedMotion()) return;
    const shown = viewEl(S.view), s = k.dx < 0 ? 1 : -1;
    shown.classList.remove("anim", "view-in"); shown.getAnimations().forEach(a => a.id === "vin" && a.cancel());
    panes(shown).forEach(m => m.animate([{ transform: `translateX(${s * 32}%)`, opacity: .25 }, { transform: "none", opacity: 1 }], { duration: 340, easing: NAV_EASE }));
  };
  document.addEventListener("touchend", end); document.addEventListener("touchcancel", end);
})();

/* ---- en haut de « Pour toi », tirer vers le bas : une comète de lumière descend, on relâche, le fil se remélange ---- */
(function pullRefresh() {
  const feed = $("#feed"), ind = document.createElement("div");
  ind.className = "ptr"; ind.setAttribute("aria-hidden", "true"); ind.innerHTML = '<i class="loader"></i>';
  $("#app").appendChild(ind);
  let g = null, busy = false;
  const TRIG = 78;
  const set = (d, anim) => { const p = Math.min(1, d / TRIG); ind.style.transition = anim ? "transform .3s var(--ease),opacity .3s" : "none"; ind.style.opacity = d > 4 ? Math.min(1, p * 1.3) : 0;
    ind.style.transform = `translate(-50%, ${Math.min(d, TRIG + 30) * .9}px) rotate(${d * 3}deg) scale(${.6 + .4 * p})`; ind.classList.toggle("ready", d >= TRIG); };
  feed.addEventListener("touchstart", e => {
    g = null; if (busy || S.view !== "feed" || isDesk() || e.touches.length > 1 || feed.scrollTop > 2 || e.target.closest("[data-seek],.bar")) return;
    g = { y: e.touches[0].clientY, x: e.touches[0].clientX, d: 0, live: false };
  }, { passive: true });
  feed.addEventListener("touchmove", e => {
    if (!g) return; const dy = e.touches[0].clientY - g.y, dx = e.touches[0].clientX - g.x;
    if (!g.live) { if (Math.abs(dy) < 8 && Math.abs(dx) < 8) return; if (dy <= 0 || Math.abs(dx) > dy) { g = null; return; } g.live = true; g.y += 8; }
    // passif : le fil défile sans attendre le script ; tout en haut, overscroll-behavior-y:none (recadrage.css) coupe le rebond natif
    g.d = Math.max(0, e.touches[0].clientY - g.y) * .55; // le fil résiste un peu, comme un élastique
    feed.style.transform = `translateY(${g.d * .55}px)`; set(g.d);
  }, { passive: true });
  const end = () => {
    if (!g) return; const k = g; g = null; if (!k.live) return;
    feed.style.transition = "transform .35s var(--ease)"; feed.style.transform = ""; setTimeout(() => feed.style.transition = "", 360);
    if (k.d < TRIG) return set(0, true);
    busy = true; ind.classList.add("spin"); set(TRIG, true);
    try { navigator.vibrate?.(8); } catch (e) {}
    const done = () => { freshFeed(); renderFeed(); ind.classList.remove("spin"); set(0, true); busy = false; };
    // on va aussi chercher les nouveaux clips sur le serveur (une seconde au plus, sinon on remélange ce qu'on a)
    Promise.race([cloud ? sync().catch(() => {}) : Promise.resolve(), new Promise(r => setTimeout(r, 1000))]).then(() => setTimeout(done, 250));
  };
  feed.addEventListener("touchend", end); feed.addEventListener("touchcancel", end);
})();

(function profileLongPress() {
  const b = $('#pad .pb[data-view="me"]'), side = $("#meCard"); let t = null, fired = 0;
  const start = () => { clearTimeout(t); t = setTimeout(() => { if (!cloud || !S.session) return; fired = Date.now(); try { navigator.vibrate?.(12); } catch (e) {} openAccounts(); }, 480); };
  const stop = () => clearTimeout(t);
  [b, side].forEach(el => { if (!el) return; el.addEventListener("pointerdown", start); ["pointerup", "pointerleave", "pointercancel"].forEach(ev => el.addEventListener(ev, stop));
    el.addEventListener("click", e => { if (Date.now() - fired < 700) { e.stopPropagation(); e.preventDefault(); } }, true);
    el.addEventListener("contextmenu", e => e.preventDefault()); });
})();

