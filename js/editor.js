/* Klutchy — montage vidéo avant publication, directement sur l'appareil (rien ne part ailleurs).
   - Couper : « Couper ici » sépare le morceau au niveau de la tête de lecture ; on supprime les morceaux en trop.
   - Raccourcir : on tire les poignées du morceau sélectionné.
   - Musique : n'importe quel fichier audio, avec son point de départ, et le volume du clip et de la musique.
   Le rendu se fait en temps réel (canvas + MediaRecorder), puis la vidéo repasse en MP4 si besoin.
   Script classique chargé après app.js. */
"use strict";

const ED = { orig: null, url: "", dur: 0, segs: [], sel: 0, hist: [], music: null, musicUrl: "", musicDur: 0, musicStart: 0, volClip: 1, volMusic: .8, edited: false, rendering: false, own: false };
const edV = () => $("#edV"), edA = () => $("#edA");
const tfmt = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
const keptLen = () => ED.segs.reduce((n, [a, b]) => n + (b - a), 0);
const MIN_SEG = .3;

/* ---- appelé par app.js quand une vidéo est choisie dans Publier ---- */
window.Editor = {
  onFile(f) {
    if (ED.own) return; // c'est la vidéo montée qui revient : on garde le montage
    ED.orig = f; ED.edited = false; ED.segs = []; ED.hist = []; ED.dur = 0; ED.sel = 0;
    clearMusic();
    $("#upTools").style.display = "";
    $("#upEditInfo").textContent = "";
  },
  reset() { ED.orig = null; ED.edited = false; $("#upTools").style.display = "none"; clearMusic(); },
};

/* ---- son : passe par Web Audio pour régler les volumes (même sur iPhone) ---- */
let AC = null, gClip = null, gMusic = null, srcV = null, srcA = null;
function audioGraph() {
  if (AC) { AC.resume?.(); return; }
  try {
    AC = new (window.AudioContext || window.webkitAudioContext)();
    srcV = AC.createMediaElementSource(edV()); srcA = AC.createMediaElementSource(edA());
    gClip = AC.createGain(); gMusic = AC.createGain();
    srcV.connect(gClip); srcA.connect(gMusic); gClip.connect(AC.destination); gMusic.connect(AC.destination);
    setVols();
  } catch (e) { console.warn(e); AC = null; }
}
function setVols() {
  if (gClip) gClip.gain.value = ED.volClip; else edV().volume = ED.volClip;
  if (gMusic) gMusic.gain.value = ED.volMusic; else edA().volume = ED.volMusic;
}

/* ---- ouvrir l'éditeur ---- */
async function openEditor() {
  if (!ED.orig) return;
  const v = edV();
  if (ED.url) URL.revokeObjectURL(ED.url);
  ED.url = URL.createObjectURL(ED.orig); v.src = ED.url; v.muted = false;
  open("editor"); $("#edRender").classList.add("hidden"); $("#edMain").classList.remove("hidden");
  await new Promise(r => v.readyState >= 1 ? r() : v.addEventListener("loadedmetadata", r, { once: true }));
  if (!ED.dur || Math.abs(ED.dur - v.duration) > .05) { ED.dur = v.duration || 0; if (!ED.segs.length) ED.segs = [[0, ED.dur]]; }
  v.currentTime = ED.segs[0][0];
  drawTimeline(); thumbs(); drawMusic();
}
function closeEditor() { pause(); close("editor"); }

/* ---- lecture de l'aperçu : on saute les morceaux supprimés, la musique suit ---- */
let raf = 0;
function editedTime(t) { let n = 0; for (const [a, b] of ED.segs) { if (t >= b) n += b - a; else { if (t > a) n += t - a; break; } } return n; }
function play() {
  audioGraph();
  const v = edV(), t = v.currentTime;
  if (!ED.segs.some(([a, b]) => t >= a && t < b - .05)) v.currentTime = (ED.segs.find(([a]) => a > t) || ED.segs[0])[0];
  v.play().catch(() => {}); syncMusic(true);
  cancelAnimationFrame(raf); raf = requestAnimationFrame(tick);
  $("#edPlay").innerHTML = `<svg viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>`;
}
function pause() { edV()?.pause(); edA()?.pause(); cancelAnimationFrame(raf); const p = $("#edPlay"); if (p) p.innerHTML = icon("play"); }
function tick() {
  const v = edV(), t = v.currentTime, i = ED.segs.findIndex(([a, b]) => t >= a - .05 && t < b);
  if (i < 0) { const next = ED.segs.find(([a]) => a > t); if (next) { v.currentTime = next[0]; syncMusic(true); } else { v.currentTime = ED.segs[0][0]; syncMusic(true); } }
  else syncMusic(false);
  drawHead();
  if (!v.paused) raf = requestAnimationFrame(tick);
}
function syncMusic(force) {
  const a = edA(); if (!ED.music) return;
  const want = ED.musicStart + editedTime(edV().currentTime);
  if (want >= ED.musicDur) { a.pause(); return; }
  if (force || Math.abs(a.currentTime - want) > .25) a.currentTime = want;
  if (edV().paused) a.pause(); else if (a.paused) a.play().catch(() => {});
}

/* ---- frise ---- */
function drawTimeline() {
  const tl = $("#edSegs"), D = ED.dur || 1; let html = "", prev = 0;
  ED.segs.forEach(([a, b], i) => {
    if (a > prev + .01) html += `<i class="ed-cut" style="left:${prev / D * 100}%;width:${(a - prev) / D * 100}%"></i>`;
    html += `<div class="ed-seg${i === ED.sel ? " on" : ""}" data-seg="${i}" style="left:${a / D * 100}%;width:${(b - a) / D * 100}%">${i === ED.sel ? `<span class="ed-h l" data-h="l"></span><span class="ed-h r" data-h="r"></span>` : ""}</div>`;
    prev = b;
  });
  if (prev < D - .01) html += `<i class="ed-cut" style="left:${prev / D * 100}%;width:${(D - prev) / D * 100}%"></i>`;
  tl.innerHTML = html;
  $("#edDur").textContent = tfmt(keptLen());
  $("#edDel").disabled = ED.segs.length < 2; $("#edUndo").disabled = !ED.hist.length;
  drawHead();
}
function drawHead() {
  const v = edV(); $("#edHead").style.left = (v.currentTime / (ED.dur || 1) * 100) + "%";
  $("#edT").textContent = tfmt(editedTime(v.currentTime));
}
async function thumbs() {
  const cv = $("#edThumbs"), W = cv.clientWidth || 600, H = cv.clientHeight || 56, n = Math.max(6, Math.round(W / 50));
  cv.width = W * 2; cv.height = H * 2; const ctx = cv.getContext("2d"); ctx.fillStyle = "#111"; ctx.fillRect(0, 0, cv.width, cv.height);
  const tv = document.createElement("video"); tv.muted = true; tv.playsInline = true; tv.preload = "auto"; tv.src = ED.url;
  await new Promise(r => tv.readyState >= 1 ? r() : tv.addEventListener("loadedmetadata", r, { once: true }));
  const w = cv.width / n;
  for (let i = 0; i < n; i++) {
    tv.currentTime = Math.min(ED.dur - .05, (i + .5) / n * ED.dur);
    await new Promise(r => { tv.addEventListener("seeked", r, { once: true }); setTimeout(r, 1500); });
    try { const s = Math.max(w / tv.videoWidth, cv.height / tv.videoHeight), dw = tv.videoWidth * s, dh = tv.videoHeight * s; ctx.save(); ctx.beginPath(); ctx.rect(i * w, 0, w, cv.height); ctx.clip(); ctx.drawImage(tv, i * w + (w - dw) / 2, (cv.height - dh) / 2, dw, dh); ctx.restore(); } catch (e) {}
    if (!$("#editor").classList.contains("open")) break;
  }
  tv.removeAttribute("src"); tv.load();
}
const snap = () => ED.hist.push(JSON.stringify(ED.segs));
function tAt(e) { const r = $("#edTl").getBoundingClientRect(); return Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * ED.dur; }
// toucher la frise : déplace la tête de lecture et choisit le morceau ; tirer une poignée : raccourcit le morceau
$("#edTl").addEventListener("pointerdown", e => {
  const h = e.target.closest("[data-h]"), v = edV(); pause();
  if (h) {
    e.preventDefault(); snap(); const i = ED.sel, side = h.dataset.h, el = $("#edTl"); el.setPointerCapture(e.pointerId);
    const lo = side === "l" ? (ED.segs[i - 1]?.[1] ?? 0) : ED.segs[i][0] + MIN_SEG, hi = side === "l" ? ED.segs[i][1] - MIN_SEG : (ED.segs[i + 1]?.[0] ?? ED.dur);
    const move = ev => { const t = Math.max(lo, Math.min(hi, tAt(ev))); ED.segs[i][side === "l" ? 0 : 1] = t; v.currentTime = t; drawTimeline(); };
    const up = () => { el.removeEventListener("pointermove", move); el.removeEventListener("pointerup", up); el.removeEventListener("pointercancel", up); };
    el.addEventListener("pointermove", move); el.addEventListener("pointerup", up); el.addEventListener("pointercancel", up);
    return;
  }
  const scrub = ev => { const t = tAt(ev); v.currentTime = t; const i = ED.segs.findIndex(([a, b]) => t >= a && t <= b); if (i >= 0 && i !== ED.sel) { ED.sel = i; drawTimeline(); } else drawHead(); };
  scrub(e); const el = $("#edTl"); el.setPointerCapture(e.pointerId);
  const up = () => { el.removeEventListener("pointermove", scrub); el.removeEventListener("pointerup", up); el.removeEventListener("pointercancel", up); };
  el.addEventListener("pointermove", scrub); el.addEventListener("pointerup", up); el.addEventListener("pointercancel", up);
});
$("#edSplit").onclick = () => {
  const t = edV().currentTime, i = ED.segs.findIndex(([a, b]) => t > a + MIN_SEG && t < b - MIN_SEG);
  if (i < 0) return toast("Place la tête de lecture au milieu d'un morceau");
  snap(); const [a, b] = ED.segs[i]; ED.segs.splice(i, 1, [a, t], [t, b]); ED.sel = i + 1; drawTimeline(); toast("Coupé : sélectionne un morceau pour le supprimer");
};
$("#edDel").onclick = () => {
  if (ED.segs.length < 2) return; snap(); ED.segs.splice(ED.sel, 1); ED.sel = Math.min(ED.sel, ED.segs.length - 1);
  edV().currentTime = ED.segs[ED.sel][0]; drawTimeline();
};
$("#edUndo").onclick = () => { const s = ED.hist.pop(); if (!s) return; ED.segs = JSON.parse(s); ED.sel = Math.min(ED.sel, ED.segs.length - 1); drawTimeline(); };
$("#edReset").onclick = () => { snap(); ED.segs = [[0, ED.dur]]; ED.sel = 0; clearMusic(); drawTimeline(); drawMusic(); };
$("#edPlay").onclick = () => edV().paused ? play() : pause();
edV().addEventListener("click", () => edV().paused ? play() : pause());

/* ---- musique ---- */
function clearMusic() {
  if (ED.musicUrl) URL.revokeObjectURL(ED.musicUrl);
  ED.music = null; ED.musicUrl = ""; ED.musicDur = 0; ED.musicStart = 0;
  const a = edA(); if (a) { a.pause(); a.removeAttribute("src"); a.load(); }
  drawMusic();
}
function drawMusic() {
  const on = !!ED.music;
  $("#edMusicName").textContent = on ? ED.music.name.replace(/\.[^.]+$/, "") : "Aucune musique";
  $("#edMusicDel").classList.toggle("hidden", !on); $("#edMusicOpts").classList.toggle("hidden", !on);
  $("#edMusicStart").max = Math.max(0, Math.floor(ED.musicDur - 1)); $("#edMusicStart").value = Math.floor(ED.musicStart);
  $("#edMusicStartT").textContent = tfmt(ED.musicStart);
  $("#edVolClip").value = Math.round(ED.volClip * 100); $("#edVolMusic").value = Math.round(ED.volMusic * 100);
}
$("#edMusicFile").onchange = async e => {
  const f = e.target.files[0]; e.target.value = ""; if (!f) return;
  if (!f.type.startsWith("audio/") && !/\.(mp3|m4a|aac|wav|ogg|opus|flac)$/i.test(f.name)) return toast("Choisis un fichier audio");
  clearMusic(); ED.music = f; ED.musicUrl = URL.createObjectURL(f); const a = edA(); a.src = ED.musicUrl;
  await new Promise(r => { a.addEventListener("loadedmetadata", r, { once: true }); a.addEventListener("error", r, { once: true }); });
  if (!a.duration || !isFinite(a.duration)) { clearMusic(); return toast("Ce fichier audio n'est pas lisible sur cet appareil"); }
  ED.musicDur = a.duration; if (ED.volClip === 1) ED.volClip = .5; setVols(); drawMusic(); toast("Musique ajoutée");
};
$("#edMusicDel").onclick = () => { clearMusic(); ED.volClip = 1; setVols(); drawMusic(); };
$("#edMusicStart").oninput = e => { ED.musicStart = +e.target.value; $("#edMusicStartT").textContent = tfmt(ED.musicStart); syncMusic(true); };
$("#edVolClip").oninput = e => { ED.volClip = e.target.value / 100; setVols(); };
$("#edVolMusic").oninput = e => { ED.volMusic = e.target.value / 100; setVols(); };

/* ---- rendu final ---- */
const pickMime = () => ["video/mp4;codecs=avc1.42E01E,mp4a.40.2", "video/mp4", "video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"].find(m => window.MediaRecorder?.isTypeSupported?.(m)) || "";
const untouched = () => ED.segs.length === 1 && ED.segs[0][0] < .05 && ED.segs[0][1] > ED.dur - .05 && !ED.music && ED.volClip === 1;
async function render() {
  if (untouched()) { closeEditor(); return; }
  audioGraph(); // créé pendant le toucher, sinon l'iPhone garde le son coupé
  if (keptLen() > 7 * 60) return toast("Le montage dépasse 7 minutes");
  pause();
  $("#edMain").classList.add("hidden"); $("#edRender").classList.remove("hidden"); ED.rendering = true;
  const bar = $("#edRender .q-bar i"), lab = $("#edRenderT"), setP = (p, t) => { bar.style.width = Math.round(p * 100) + "%"; if (t) lab.textContent = t; };
  setP(0, "Montage en cours…");
  try {
    let out;
    // juste raccourci, sans musique : rapide, sans lecture en temps réel
    const mod = await import("./compress.js").catch(() => null);
    if (ED.segs.length === 1 && !ED.music && ED.volClip === 1 && mod?.canCompress()) {
      out = (await mod.compress(ED.orig, p => setP(p), { trim: { start: ED.segs[0][0], end: ED.segs[0][1] } })).file;
    } else {
      out = await recordEdit(p => setP(p * (mod?.canCompress() ? .7 : 1)));
      if (!/mp4/.test(out.type) && mod?.canCompress()) { setP(.7, "Conversion en MP4…"); out = (await mod.compress(out, p => setP(.7 + p * .3))).file; }
    }
    ED.edited = true; ED.own = true; setFile(out); ED.own = false;
    $("#upEditInfo").textContent = `Monté · ${tfmt(keptLen())}${ED.music ? " · avec musique" : ""}`;
    toast("Montage prêt"); close("editor");
  } catch (e) {
    console.warn(e); toast(e.message === "no_recorder" ? "Le montage n'est pas possible sur ce navigateur" : "Le montage a échoué, réessaie");
    $("#edMain").classList.remove("hidden"); $("#edRender").classList.add("hidden");
  } finally { ED.rendering = false; }
}
async function recordEdit(onProgress) {
  const mime = pickMime(); if (!mime || !HTMLCanvasElement.prototype.captureStream) throw new Error("no_recorder");
  audioGraph();
  const v = edV(), a = edA(), vw = v.videoWidth, vh = v.videoHeight, k = Math.min(1, 1280 / Math.max(vw, vh));
  const W = Math.round(vw * k / 2) * 2, H = Math.round(vh * k / 2) * 2;
  const cv = document.createElement("canvas"); cv.width = W; cv.height = H; const ctx = cv.getContext("2d");
  const vs = cv.captureStream(30), tracks = [...vs.getVideoTracks()];
  let dest = null;
  if (AC) { dest = AC.createMediaStreamDestination(); gClip.connect(dest); gMusic.connect(dest); gClip.disconnect(AC.destination); gMusic.disconnect(AC.destination); tracks.push(...dest.stream.getAudioTracks()); }
  const rec = new MediaRecorder(new MediaStream(tracks), { mimeType: mime, videoBitsPerSecond: 6_000_000, audioBitsPerSecond: 160_000 });
  const chunks = []; rec.ondataavailable = e => e.data.size && chunks.push(e.data);
  const stopped = new Promise(r => rec.onstop = r);
  const total = keptLen(); let doneLen = 0, drawing = true;
  const draw = () => { if (!drawing) return; ctx.drawImage(v, 0, 0, W, H); requestAnimationFrame(draw); };
  try {
    v.pause(); a.pause();
    for (let i = 0; i < ED.segs.length; i++) {
      const [s, e] = ED.segs[i];
      v.currentTime = s; await new Promise(r => { v.addEventListener("seeked", r, { once: true }); setTimeout(r, 3000); });
      ctx.drawImage(v, 0, 0, W, H);
      if (ED.music) { const mt = ED.musicStart + doneLen; if (mt < ED.musicDur) { a.currentTime = mt; } }
      if (rec.state === "inactive") { rec.start(250); requestAnimationFrame(draw); } else rec.resume();
      await v.play();
      if (ED.music && ED.musicStart + doneLen < ED.musicDur) a.play().catch(() => {});
      await new Promise(res => {
        const watch = () => { onProgress(Math.min(1, (doneLen + Math.max(0, v.currentTime - s)) / total)); if (v.currentTime >= e - .03 || v.ended) return res(); requestAnimationFrame(watch); };
        watch();
      });
      v.pause(); a.pause(); rec.pause(); doneLen += e - s;
    }
  } finally {
    drawing = false; if (rec.state !== "inactive") rec.stop();
    if (AC && dest) { gClip.disconnect(dest); gMusic.disconnect(dest); gClip.connect(AC.destination); gMusic.connect(AC.destination); }
  }
  await stopped;
  const type = mime.split(";")[0], ext = type === "video/mp4" ? "mp4" : "webm";
  return new File(chunks, `klutchy-montage.${ext}`, { type });
}
$("#edDone").onclick = () => { if (!ED.rendering) render(); };
$("#edCancel").onclick = () => { if (!ED.rendering) closeEditor(); };
$("#upEdit").onclick = () => openEditor();
document.addEventListener("visibilitychange", () => { if (document.hidden && ED.rendering) toast("Garde Klutchy ouvert pendant le montage"); });
