/* Klutchy — montage vidéo avant publication, directement sur l'appareil (rien ne part ailleurs).
   - Couper : « Couper ici » sépare le morceau au niveau de la tête de lecture ; on supprime les morceaux en trop.
   - Raccourcir : on tire les poignées du morceau sélectionné.
   - Musique : n'importe quel fichier audio, avec son point de départ, et le volume du clip et de la musique.
   Le son se choisit directement dans Publier (comme sur TikTok) et n'est mixé qu'au moment de publier :
   l'éditeur ne fabrique donc que la version coupée. Rendu en temps réel (canvas + MediaRecorder), puis MP4 si besoin.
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
    // la bibliothèque de sons se prépare pendant qu'on remplit Publier (la recherche prend quelques secondes)
    if (!ED.own) setTimeout(() => { if (!SND.list.length && !SND.loading) sndLoad(); }, 800);
    if (ED.own) return; // c'est la vidéo montée qui revient : on garde le montage
    ED.orig = f; ED.edited = false; ED.segs = []; ED.hist = []; ED.dur = 0; ED.sel = 0;
    clearMusic(); ED.volClip = 1;
    $("#upTools").style.display = "";
    $("#upEditInfo").textContent = "";
    drawSound();
  },
  reset() { ED.orig = null; ED.edited = false; $("#upTools").style.display = "none"; clearMusic(); ED.volClip = 1; drawSound(); },
  busy: () => ED.rendering,
  prime() { audioGraph(); },              // à appeler pendant le toucher sur « Publier » (sinon l'iPhone coupe le son)
  sound() { stopSound(); return ED.music ? { file: ED.music, start: ED.musicStart, volClip: ED.volClip, volMusic: ED.volMusic, meta: ED.musicMeta || null } : null; },
  bake,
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
  ED.musicMeta = null;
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
const canMix = () => !!(pickMime() && HTMLCanvasElement.prototype.captureStream);
async function loadMusic(f) {
  if (!f) return false;
  if (!/^(audio|video)\//.test(f.type) && !/\.(mp3|m4a|aac|wav|ogg|opus|flac|mp4|mov)$/i.test(f.name)) { toast("Choisis un son ou une vidéo"); return false; }
  if (!canMix()) { toast("Ajouter un son n'est pas possible sur ce navigateur"); return false; }
  stopSound(); clearMusic(); ED.music = f; ED.musicUrl = URL.createObjectURL(f); const a = edA(); a.src = ED.musicUrl;
  await new Promise(r => { a.addEventListener("loadedmetadata", r, { once: true }); a.addEventListener("error", r, { once: true }); setTimeout(r, 6000); });
  if (!a.duration || !isFinite(a.duration)) { clearMusic(); drawSound(); toast("Ce son n'est pas lisible sur cet appareil"); return false; }
  ED.musicDur = a.duration; if (ED.volClip === 1) ED.volClip = .5; setVols(); drawMusic(); drawSound();
  return true;
}
$("#edMusicFile").onchange = async e => { const f = e.target.files[0]; e.target.value = ""; if (await loadMusic(f)) toast("Son ajouté"); };
$("#edMusicDel").onclick = () => { clearMusic(); ED.volClip = 1; setVols(); drawMusic(); drawSound(); };
$("#edMusicStart").oninput = e => { ED.musicStart = +e.target.value; $("#edMusicStartT").textContent = tfmt(ED.musicStart); syncMusic(true); };
$("#edVolClip").oninput = e => { ED.volClip = e.target.value / 100; setVols(); };
$("#edVolMusic").oninput = e => { ED.volMusic = e.target.value / 100; setVols(); };

/* ---- le son directement dans Publier, façon TikTok : on choisit, on écoute sur la vidéo, on règle, c'est tout ---- */
let upA = null, soundRaf = 0;
const pv = () => $("#pv");
function drawSound() {
  const on = !!ED.music, box = $("#upSound"); if (!box) return;
  box.classList.toggle("hidden", !on); $("#upSoundAdd").classList.toggle("hidden", on);
  if (!on) return stopSound();
  $("#usName").textContent = ED.musicMeta ? `${ED.musicMeta.t} · ${ED.musicMeta.a}` : ED.music.name.replace(/\.[^.]+$/, "") || "Son";
  const st = $("#usStart"); st.max = Math.max(0, Math.floor((ED.musicDur - 1) * 2) / 2); st.value = ED.musicStart;
  $("#usStartT").textContent = tfmt(ED.musicStart);
  $("#usVolClip").value = Math.round(ED.volClip * 100); $("#usVolMusic").value = Math.round(ED.volMusic * 100);
}
function soundTick() {
  const v = pv(); if (!upA || !v) return;
  const want = ED.musicStart + v.currentTime;
  if (want >= ED.musicDur) upA.pause();
  else { if (Math.abs(upA.currentTime - want) > .25) upA.currentTime = want; if (v.paused) upA.pause(); else if (upA.paused) upA.play().catch(() => {}); }
  soundRaf = requestAnimationFrame(soundTick);
}
function playSound() {
  const v = pv(); if (!ED.music || !v?.src) return;
  if (!upA) { upA = new Audio(); upA.playsInline = true; }
  if (upA.dataset.u !== ED.musicUrl) { upA.src = ED.musicUrl; upA.dataset.u = ED.musicUrl; }
  upA.volume = ED.volMusic; v.volume = ED.volClip; v.muted = ED.volClip === 0;
  v.currentTime = 0; v.play().catch(() => {}); upA.currentTime = ED.musicStart; upA.play().catch(() => {});
  cancelAnimationFrame(soundRaf); soundRaf = requestAnimationFrame(soundTick);
  $("#usPlay").classList.add("on"); $("#usPlay").innerHTML = `<svg viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>`;
}
function stopSound() {
  cancelAnimationFrame(soundRaf); upA?.pause(); const v = pv(); if (v) v.muted = true;
  const b = $("#usPlay"); if (b) { b.classList.remove("on"); b.innerHTML = icon("play"); }
}
const soundOn = () => $("#usPlay")?.classList.contains("on");
const pickSound = async e => { const f = e.target.files[0]; e.target.value = ""; if (await loadMusic(f)) { playSound(); toast("Son ajouté : règle le départ et les volumes"); } };
$("#sndFile").onchange = e => { close("sounds"); pickSound(e); };
$("#usPlay").onclick = () => soundOn() ? stopSound() : playSound();
$("#usDel").onclick = () => { stopSound(); clearMusic(); ED.volClip = 1; drawSound(); };
$("#usStart").oninput = e => { ED.musicStart = +e.target.value; $("#usStartT").textContent = tfmt(ED.musicStart); if (soundOn()) { pv().currentTime = 0; upA.currentTime = ED.musicStart; } };
$("#usStart").onchange = () => { if (!soundOn()) playSound(); };
$("#usVolClip").oninput = e => { ED.volClip = e.target.value / 100; setVols(); const v = pv(); v.volume = ED.volClip; if (soundOn()) v.muted = ED.volClip === 0; };
$("#usVolMusic").oninput = e => { ED.volMusic = e.target.value / 100; setVols(); if (upA) upA.volume = ED.volMusic; };
// le curseur de couverture met la vidéo en pause : on coupe aussi l'écoute
$("#cpRange").addEventListener("input", stopSound);

/* ---- au moment de publier : on mixe le son dans la vidéo (coupée ou non), en arrière-plan ---- */
async function bake(src, snd, onProgress) {
  ED.rendering = true;
  const keep = { segs: ED.segs, dur: ED.dur, url: ED.url };
  const v = edV(), a = edA(), url = URL.createObjectURL(src), murl = URL.createObjectURL(snd.file);
  try {
    v.muted = false; v.src = url; a.src = murl;
    await Promise.all([v, a].map(el => new Promise(r => el.readyState >= 1 ? r() : (el.addEventListener("loadedmetadata", r, { once: true }), el.addEventListener("error", r, { once: true })))));
    if (!v.duration || !isFinite(v.duration)) throw new Error("bad_video");
    Object.assign(ED, { segs: [[0, v.duration]], music: snd.file, musicDur: a.duration || 0, musicStart: snd.start, volClip: snd.volClip, volMusic: snd.volMusic });
    audioGraph(); setVols();
    const mod = await import("./compress.js").catch(() => null);
    let out = await recordEdit(p => onProgress(p * (mod?.canCompress() ? .7 : 1)), true);
    if (!/mp4/.test(out.type) && mod?.canCompress()) out = (await mod.compress(out, p => onProgress(.7 + p * .3))).file;
    return out;
  } finally {
    ED.segs = keep.segs; ED.dur = keep.dur; ED.rendering = false;
    v.removeAttribute("src"); v.load(); a.pause(); a.removeAttribute("src"); a.load();
    URL.revokeObjectURL(url); URL.revokeObjectURL(murl);
    if (ED.musicUrl) a.src = ED.musicUrl;
  }
}

/* ---- rendu final ---- */
const pickMime = () => ["video/mp4;codecs=avc1.42E01E,mp4a.40.2", "video/mp4", "video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"].find(m => window.MediaRecorder?.isTypeSupported?.(m)) || "";
const untouched = () => ED.segs.length === 1 && ED.segs[0][0] < .05 && ED.segs[0][1] > ED.dur - .05;
async function render() {
  if (untouched()) {
    if (ED.edited) { ED.edited = false; ED.own = true; setFile(ED.orig); ED.own = false; $("#upEditInfo").textContent = ""; }
    drawSound(); closeEditor(); return;
  }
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
    if (ED.segs.length === 1 && mod?.canCompress()) {
      out = (await mod.compress(ED.orig, p => setP(p), { trim: { start: ED.segs[0][0], end: ED.segs[0][1] } })).file;
    } else {
      out = await recordEdit(p => setP(p * (mod?.canCompress() ? .7 : 1)), false);
      if (!/mp4/.test(out.type) && mod?.canCompress()) { setP(.7, "Conversion en MP4…"); out = (await mod.compress(out, p => setP(.7 + p * .3))).file; }
    }
    ED.edited = true; ED.own = true; setFile(out); ED.own = false;
    $("#upEditInfo").textContent = `Coupé · ${tfmt(keptLen())}`;
    drawSound(); toast(ED.music ? "Coupes prêtes : le son sera ajouté en publiant" : "Montage prêt"); close("editor");
  } catch (e) {
    console.warn(e); toast(e.message === "no_recorder" ? "Le montage n'est pas possible sur ce navigateur" : "Le montage a échoué, réessaie");
    $("#edMain").classList.remove("hidden"); $("#edRender").classList.add("hidden");
  } finally { ED.rendering = false; }
}
async function recordEdit(onProgress, withMusic) {
  const mime = pickMime(); if (!mime || !HTMLCanvasElement.prototype.captureStream) throw new Error("no_recorder");
  audioGraph();
  const v = edV(), a = edA(), vw = v.videoWidth, vh = v.videoHeight, k = Math.min(1, 1280 / Math.max(vw, vh));
  const W = Math.round(vw * k / 2) * 2, H = Math.round(vh * k / 2) * 2;
  const cv = document.createElement("canvas"); cv.width = W; cv.height = H; const ctx = cv.getContext("2d");
  const vs = cv.captureStream(30), tracks = [...vs.getVideoTracks()];
  let dest = null;
  const music = withMusic && ED.music;
  if (AC && !withMusic) gClip.gain.value = 1; // les coupes seules gardent le son d'origine : le mélange se fait en publiant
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
      if (music) { const mt = ED.musicStart + doneLen; if (mt < ED.musicDur && Math.abs(a.currentTime - mt) > .05) { a.currentTime = mt; await new Promise(r => { a.addEventListener("seeked", r, { once: true }); setTimeout(r, 3000); }); } }
      if (rec.state === "inactive") { rec.start(250); requestAnimationFrame(draw); } else rec.resume();
      await v.play();
      if (music && ED.musicStart + doneLen < ED.musicDur) a.play().catch(() => {});
      await new Promise(res => {
        const watch = () => { onProgress(Math.min(1, (doneLen + Math.max(0, v.currentTime - s)) / total)); if (v.currentTime >= e - .03 || v.ended) return res(); requestAnimationFrame(watch); };
        watch();
      });
      v.pause(); a.pause(); rec.pause(); doneLen += e - s;
    }
  } finally {
    drawing = false; if (rec.state !== "inactive") rec.stop();
    if (AC && dest) { gClip.disconnect(dest); gMusic.disconnect(dest); gClip.connect(AC.destination); gMusic.connect(AC.destination); }
    setVols();
  }
  await stopped;
  const type = mime.split(";")[0], ext = type === "video/mp4" ? "mp4" : "webm";
  return new File(chunks, `klutchy-montage.${ext}`, { type });
}
$("#edDone").onclick = () => { if (!ED.rendering) render(); };
$("#edCancel").onclick = () => { if (!ED.rendering) closeEditor(); };
$("#upEdit").onclick = () => { stopSound(); openEditor(); };
document.addEventListener("visibilitychange", () => { if (document.hidden && ED.rendering) toast("Garde Klutchy ouvert pendant le montage"); });
// fermer Publier (glissé, bouton, Échap) coupe l'écoute du son
new MutationObserver(() => { if (!$("#upload").classList.contains("open")) stopSound(); }).observe($("#upload"), { attributes: true, attributeFilter: ["class"] });

/* ---- bibliothèque de sons, façon TikTok : musiques libres de droits cherchées dans Openverse ----
   Seules les licences CC0 et CC BY sont proposées : on a le droit de les mettre sur une vidéo,
   à condition de créditer l'artiste (le crédit s'affiche sur le clip). Les fichiers viennent de Jamendo
   (mp3l.jamendo.com autorise le téléchargement depuis l'appli) : rien n'est stocké chez nous. */
const OV = "https://api.openverse.org/v1/audio/";
const MOODS = [["", "Tendances"], ["epic", "Épique"], ["electronic", "Électro"], ["hip hop", "Hip-hop"], ["rock", "Rock"], ["chill", "Chill"], ["ambient", "Ambiance"], ["funny", "Drôle"], ["piano", "Piano"]];
const SND = { q: "", mood: "", page: 1, pages: 1, list: [], loading: false, prev: null, playing: null, req: 0 };
const sndAudio = r => { const m = /trackid=(\d+)/.exec(r.url || ""); return /jamendo\.com/.test(r.url || "") && m ? `https://mp3l.jamendo.com/?trackid=${m[1]}&format=mp31` : r.url; };
const licName = r => r.license === "cc0" ? "CC0" : `CC ${String(r.license).toUpperCase()} ${r.license_version || ""}`.trim();
async function sndLoad(more) {
  const my = ++SND.req; if (!more) { SND.page = 1; SND.list = []; } SND.loading = true; drawSnd();
  const u = new URL(OV), q = (SND.q || SND.mood).trim();
  const p = { license: "cc0,by", category: "music", page_size: "20", page: String(SND.page) }; if (q) p.q = q;
  u.search = new URLSearchParams(p);
  try {
    const r = await fetch(u); if (my !== SND.req) return;
    if (r.status === 429) throw new Error("Trop de recherches d'un coup, réessaie dans une minute");
    if (!r.ok) throw new Error("La bibliothèque de sons ne répond pas, réessaie");
    const d = await r.json(); if (my !== SND.req) return;
    SND.pages = d.page_count || 1;
    SND.list = SND.list.concat((d.results || []).filter(x => x.url && (x.license === "cc0" || x.license === "by")));
    SND.err = "";
  } catch (e) { if (my === SND.req) SND.err = e.message; }
  if (my === SND.req) { SND.loading = false; drawSnd(); }
}
function drawSnd() {
  $("#sndMoods").innerHTML = MOODS.map(([k, l]) => `<button type="button" class="chip ${!SND.q && SND.mood === k ? "on" : ""}" data-mood="${k}">${l}</button>`).join("");
  const rows = SND.list.map((r, i) => `<div class="snd-row${SND.playing === i ? " on" : ""}">
      <button type="button" class="snd-play" data-sprev="${i}" aria-label="Écouter" ${r.thumbnail ? `style="background-image:url('${esc(r.thumbnail)}')"` : ""}><i>${icon(SND.playing === i ? "muted" : "play")}</i></button>
      <span class="snd-t"><b>${esc(r.title || "Sans titre")}</b><small>${esc(r.creator || "Artiste inconnu")} · ${r.duration ? tfmt(r.duration / 1000) : "?"} · ${licName(r)}</small></span>
      <button type="button" class="btn sm primary" data-suse="${i}">Utiliser</button></div>`).join("");
  $("#sndList").innerHTML = rows
    + (SND.loading ? `<div class="snd-wait"><span class="loader"></span></div>` : "")
    + (!SND.loading && SND.err ? `<p class="none">${esc(SND.err)}</p>` : "")
    + (!SND.loading && !SND.err && !SND.list.length ? `<p class="none">Aucune musique trouvée. Essaie un mot en anglais (epic, chill, rock…).</p>` : "")
    + (!SND.loading && SND.list.length && SND.page < SND.pages ? `<button type="button" class="btn sec block" data-smore>Plus de musiques</button>` : "");
}
function sndStop() { SND.prev?.pause(); if (SND.playing != null) { SND.playing = null; drawSnd(); } }
function openSounds() {
  stopSound(); open("sounds");
  if (!SND.list.length && !SND.loading) sndLoad(); else drawSnd();
}
async function useSound(i, btn) {
  const r = SND.list[i]; if (!r) return;
  sndStop(); btn.disabled = true; btn.innerHTML = `<span class="loader sm"></span>`;
  try {
    const res = await fetch(sndAudio(r)); if (!res.ok) throw new Error();
    const blob = await res.blob(), name = (r.title || "son").replace(/[\\/:*?"<>|]/g, "") + ".mp3";
    if (await loadMusic(new File([blob], name, { type: blob.type && blob.type.startsWith("audio/") ? blob.type : "audio/mpeg" }))) {
      ED.musicMeta = { t: String(r.title || "Sans titre").slice(0, 80), a: String(r.creator || "Artiste inconnu").slice(0, 60), l: licName(r), u: String(r.foreign_landing_url || r.url).slice(0, 200) };
      drawSound(); close("sounds"); playSound(); toast("Son ajouté : règle le départ et les volumes");
    }
  } catch (e) { toast("Impossible de récupérer ce son, essaie-en un autre"); }
  finally { btn.disabled = false; btn.textContent = "Utiliser"; }
}
$("#sndForm").onsubmit = e => { e.preventDefault(); SND.q = $("#sndQ").value.trim(); sndLoad(); $("#sndQ").blur(); };
$("#sndQ").addEventListener("input", () => { clearTimeout(SND.t); SND.t = setTimeout(() => { SND.q = $("#sndQ").value.trim(); sndLoad(); }, 450); });
$("#sounds").addEventListener("click", e => {
  let t;
  if ((t = e.target.closest("[data-mood]"))) { SND.mood = t.dataset.mood; SND.q = ""; $("#sndQ").value = ""; sndStop(); return sndLoad(); }
  if (e.target.closest("[data-smore]")) { SND.page++; return sndLoad(true); }
  if ((t = e.target.closest("[data-suse]"))) return useSound(+t.dataset.suse, t);
  if ((t = e.target.closest("[data-sprev]"))) {
    const i = +t.dataset.sprev; if (SND.playing === i) return sndStop();
    SND.prev ||= new Audio(); SND.prev.src = sndAudio(SND.list[i]); SND.prev.currentTime = 0; SND.prev.play().catch(() => toast("Lecture impossible"));
    SND.prev.onended = sndStop; SND.playing = i; return drawSnd();
  }
});
document.addEventListener("click", e => { if (e.target.closest("[data-sounds]")) openSounds(); });
new MutationObserver(() => { if (!$("#sounds").classList.contains("open")) sndStop(); }).observe($("#sounds"), { attributes: true, attributeFilter: ["class"] });
