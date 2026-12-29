/* Klutchy — montée de rang d'un clip. L'écusson du rang d'avant se fissure, éclate, et celui du nouveau rang sort en tournant :
   un vrai rendu 3D (Blender, outils/rangs-3d), rangé dans une planche de 48 images par montée (assets/ranks/montee_*.webp, chargée à la demande).
   Autour, dessiné ici : le coin de la carte qui casse et tombe, le cadre d'émail qui se remplit, la lumière. Puis l'écusson se pose sur la plaque.
   Vue une seule fois par rang sur ses propres clips (rsp.rkSeen), à l'ouverture du clip ; et tout de suite pour celui dont la Hype
   fait passer le rang. Un toucher la passe. Muette. */
(() => {
  const E = { rare: ["#4da3ff", "#2f7fe0", "#e6ebf2", 6], epique: ["#b97bff", "#8a4ce0", "#e6ebf2", 7], legendaire: ["#ffd23f", "#e0a326", "#fff1b8", 8] };
  const FEUILLE = ["#ffd23f", "#ff7ab8", "#ffe98a", "#6fdcff", "#ff9f2a", "#ffd23f", "#ffe98a"];
  const p = (t, a, b) => Math.min(1, Math.max(0, (t - a) / (b - a))), out = x => 1 - (1 - x) ** 3, back = x => 1 + 2.4 * (x - 1) ** 3 + 1.4 * (x - 1) ** 2;
  const calme = () => matchMedia("(prefers-reduced-motion:reduce)").matches;
  const vus = () => store.get("rkSeen", {}) || {};
  const noter = (c, i) => { if (c.uid !== S.session) return; const v = vus(); if ((v[c.id] || 0) < i) { v[c.id] = i; store.set("rkSeen", v); } };
  const classe = (sec, i) => TIERS.forEach((x, k) => sec.classList.toggle("t-" + x[0], k === i));

  /* la planche d'une montée : 8 × 6 images carrées, 30 par seconde ; le choc est à la 15e */
  const PL = { img: 30, choc: 14 / 30, n: 48, col: 8 }, planches = {};
  const planche = k => planches[k] ||= new Promise((ok, ko) => { const i = new Image(); i.onload = () => i.decode().catch(() => {}).then(() => ok(i)); i.onerror = () => { delete planches[k]; ko(new Error("planche")); }; i.src = `assets/ranks/montee_${k}.webp?v=1`; });
  async function monte(sec, c, de, a) {
    // sans la planche (réseau coupé ou trop lent), on montre le nouveau rang sans animation ; elle se jouera la prochaine fois
    const im = calme() ? null : await Promise.race([planche(TIERS[a][0]).catch(() => null), new Promise(r => setTimeout(r, 3500, null))]);
    if (!sec.isConnected) return; if (!im && !calme()) { sec.classList.remove("rk-anim"); return classe(sec, a); }
    if (im && active !== sec) { sec.classList.remove("rk-anim"); return classe(sec, a); }
    if (sec._rk) sec._rk(); noter(c, a);
    if (calme()) { classe(sec, a); return; }
    const pl = sec.querySelector(".player"), A = TIERS[de], N = TIERS[a], eA = E[A[0]], eN = E[N[0]], leg = N[0] === "legendaire", mine = c.uid === S.session;
    const W = sec.clientWidth, H = sec.clientHeight, L = pl.offsetLeft, T = pl.offsetTop, w = pl.offsetWidth, h = pl.offsetHeight, R = L + w, B = T + h, CX = L + w / 2, CY = T + h * .42, C = 46;
    const fond = getComputedStyle(sec.querySelector(".rk-frame")).getPropertyValue("--fond").trim() || "#0a0b0d";
    const fx = document.createElement("div"); fx.className = "rk-fx"; fx.setAttribute("role", "status"); fx.setAttribute("aria-label", `Clip passé ${N[1]}`);
    fx.innerHTML = `<canvas></canvas><canvas class="rx-pin"></canvas><div class="rx-t rx-n">${N[2] - 1} Hypes</div><div class="rx-t rx-nom${leg ? " long" : ""}"><small>${mine ? "Ton clip passe" : (c.hypes || []).some(x => x.u === S.session) ? "Grâce à toi, il passe" : "Ce clip passe"}</small><b style="color:${eN[0]}">${N[1]}</b></div>`;
    const cv = fx.firstChild, X = cv.getContext("2d"), pin = fx.querySelector(".rx-pin"), P = pin.getContext("2d"), cnt = fx.querySelector(".rx-n"), nom = fx.querySelector(".rx-nom");
    const TP = Math.min(w * 1.12, 460), cote = im.naturalWidth / PL.col; pin.width = pin.height = cote; pin.style.width = pin.style.height = TP + "px"; let derniere = -1;
    const D = Math.min(2, devicePixelRatio || 1); cv.width = W * D; cv.height = H * D; X.scale(D, D);
    cnt.style.cssText = nom.style.cssText = `left:${L}px;width:${w}px;top:${CY + TP * .34}px`;
    const DEB = .22, HIT = DEB + PL.choc, FIN = leg ? 2.9 : 2.1, bout = FIN + .5;
    // coins déjà coupés avant et après : en haut à gauche dès Rare, en bas à droite dès Épique
    const cut = i => [i > 0 ? C : 0, i > 1 ? C : 0], c0 = cut(de), c1 = cut(a);
    const poly = (ca, cb, i = 0) => { const k = i * .414; X.moveTo(L + (ca ? ca + k : i), T + i); X.lineTo(R - i, T + i); X.lineTo(R - i, B - (cb ? cb + k : i)); X.lineTo(R - (cb ? cb + k : i), B - i); X.lineTo(L + i, B - i); X.lineTo(L + i, T + (ca ? ca + k : i)); X.closePath(); };
    const cadre = (nomR, ca, cb, f) => { // f : part du tour déjà émaillée
      const e = E[nomR]; if (!e || f <= 0) return; const y = T - 160 + f * (h + 320); X.save();
      if (f < 1) { X.beginPath(); X.moveTo(0, 0); X.lineTo(W, 0); X.lineTo(W, y - 150); X.lineTo(0, y + 20); X.clip(); }
      X.beginPath(); poly(ca, cb); poly(ca, cb, e[3]); X.clip("evenodd");
      X.fillStyle = e[0]; X.fillRect(L, T, w, h);
      if (nomR === "legendaire") { X.translate(CX, CY); X.rotate(-.42); for (let i = -30; i < 30; i++) { X.fillStyle = FEUILLE[((i % 7) + 7) % 7]; X.fillRect(-w - h, i * 30, 2 * (w + h), 31); } }
      else { X.fillStyle = e[1]; X.fillRect(L, T, 10, h); X.fillRect(L, B - 10, w, 10); }
      X.restore();
      if (f < 1) { X.save(); X.beginPath(); poly(ca, cb); poly(ca, cb, e[3] + 3); X.clip("evenodd"); X.fillStyle = "#fff"; X.beginPath(); X.moveTo(0, y + 20); X.lineTo(W, y - 150); X.lineTo(W, y - 172); X.lineTo(0, y - 2); X.fill(); X.restore(); }
      else { X.lineWidth = 1.5; X.strokeStyle = e[2]; X.beginPath(); poly(ca, cb, .7); X.stroke(); }
    };
    const coin = (q, haut) => { if (q <= 0 || q >= 1) return; const s = haut ? -1 : 1, x = haut ? L + 15 : R - 15, y = haut ? T + 15 : B - 15; X.save(); X.translate(x + s * 16 * q, y + q * q * (haut ? h * 1.1 : 260) - 46 * q); X.rotate(s * q * 3.4); X.beginPath(); if (haut) { X.moveTo(-15, -15); X.lineTo(C - 15, -15); X.lineTo(-15, C - 15); } else { X.moveTo(15, 15); X.lineTo(15 - C, 15); X.lineTo(15, 15 - C); } X.closePath(); X.fillStyle = "#23262c"; X.fill(); X.lineWidth = 4; X.strokeStyle = eA ? eA[0] : "#c4c7cf"; X.stroke(); X.restore(); };
    const bd = sec.querySelector(".rk-badge"); let vers = null, choc = false, raf = 0, t0 = 0;
    const finir = () => { cancelAnimationFrame(raf); if (!sec._rk) return; sec._rk = null; fx.remove(); classe(sec, a); sec.classList.remove("rk-anim", "rk-rend"); sec.classList.add("rk-fin"); setTimeout(() => sec.classList.remove("rk-fin"), 400); };
    const dessine = t => {
      const hit = t >= HIT, dt = t - HIT, [ca, cb] = hit ? c1 : c0;
      if (hit && !choc) { choc = true; try { navigator.vibrate?.([10, 40, 18]); } catch (e) {} pl.animate([{ transform: "none" }, { transform: "translateY(6px)" }, { transform: "translateY(-3px)" }, { transform: "none" }], { duration: 260, easing: "ease-out" }); }
      X.clearRect(0, 0, W, H);
      X.fillStyle = fond; if (ca) { X.beginPath(); X.moveTo(L - 1, T - 1); X.lineTo(L + ca, T - 1); X.lineTo(L - 1, T + ca); X.fill(); } if (cb) { X.beginPath(); X.moveTo(R + 1, B + 1); X.lineTo(R - cb, B + 1); X.lineTo(R + 1, B - cb); X.fill(); }
      const dim = .86 * p(t, .02, .25) * (1 - p(t, FIN, FIN + .35)), eclair = hit ? .42 * Math.exp(-dt * 12) : 0;
      X.save(); X.beginPath(); poly(ca, cb); X.clip(); X.fillStyle = `rgba(5,6,8,${dim})`; X.fillRect(L, T, w, h); if (eclair > .01) { X.fillStyle = `rgba(255,255,255,${eclair})`; X.fillRect(L, T, w, h); }
      // la lumière du nouveau rang derrière l'écusson, et pour le légendaire des rayons qui tournent lentement
      const lum = (hit ? Math.min(1, .55 + .45 * Math.exp(-dt * 3)) : .35 * p(t, DEB, HIT) ** 2) * (1 - p(t, FIN - .1, FIN + .25));
      if (lum > .01) {
        const g = X.createRadialGradient(CX, CY, 0, CX, CY, TP * (hit ? .62 : .4)); g.addColorStop(0, eN[0] + "b0"); g.addColorStop(.35, eN[1] + "55"); g.addColorStop(1, eN[1] + "00"); X.globalAlpha = lum;
        if (leg && hit) { X.save(); X.translate(CX, CY); X.rotate(dt * .22); const g2 = X.createRadialGradient(0, 0, 0, 0, 0, h * .7 * out(p(dt, 0, .5)) + 1); g2.addColorStop(0, "#ffe9a058"); g2.addColorStop(1, "#ffc62e00"); X.fillStyle = g2; for (let i = 0; i < 12; i++) { const z = i * Math.PI / 6, e = i % 2 ? .03 : .075; X.beginPath(); X.moveTo(0, 0); X.lineTo(Math.cos(z - e) * h, Math.sin(z - e) * h); X.lineTo(Math.cos(z + e) * h, Math.sin(z + e) * h); X.fill(); } X.restore(); }
        X.fillStyle = g; X.fillRect(L, T, w, h); X.globalAlpha = 1;
      }
      X.restore();
      if (!hit) cadre(A[0], ...c0, 1);
      else { if (eA && !leg && dt < .75) { X.save(); X.beginPath(); poly(...c1); X.clip(); cadre(A[0], ...c0, 1); X.restore(); } cadre(N[0], ...c1, leg ? p(t, HIT + .35, HIT + .95) : out(p(t, HIT + .02, HIT + .75))); if (c1[0] !== c0[0]) coin(p(dt, 0, .75), true); if (c1[1] !== c0[1]) coin(p(dt, 0, .75), false); }
      // l'écusson : il arrive, la planche se joue, puis il file se poser sur la plaque
      const vol = p(t, FIN, FIN + .42), f = vol < .5 ? 4 * vol ** 3 : 1 - (-2 * vol + 2) ** 3 / 2, n = Math.max(0, Math.min(PL.n - 1, Math.floor((t - DEB) * PL.img)));
      if (n !== derniere) { derniere = n; P.clearRect(0, 0, cote, cote); P.drawImage(im, (n % PL.col) * cote, (n / PL.col | 0) * cote, cote, cote, 0, 0, cote, cote); }
      if (vol > 0 && !vers) vers = [bd.offsetLeft + pl.offsetLeft + 19 - CX, bd.offsetTop + pl.offsetTop + 17 - CY];
      pin.style.opacity = t > .02 && vol < 1 ? Math.min(1, t / .12) : 0;
      pin.style.transform = `translate(${CX - TP / 2 + f * (vers ? vers[0] : 0)}px,${CY - TP / 2 + f * (vers ? vers[1] : 0)}px) scale(${(1.35 - .35 * out(p(t, 0, .22))) * (1 - f * (1 - 88 / TP))})`;
      cnt.style.opacity = hit ? 0 : p(t, .2, .35);
      const m = leg ? p(t, HIT + .72, HIT + .9) : p(t, HIT + .06, HIT + .24); nom.style.opacity = m * (1 - p(t, FIN - .05, FIN + .12)); nom.style.transform = `translateX(${(1 - out(m)) * 70}px) scale(${1 + .35 * (1 - out(m))})`;
      if (t > FIN) sec.classList.add("rk-rend");
    };
    const pas = now => { t0 ||= now; const t = (now - t0) / 1000; if (!sec.isConnected || t >= bout) return finir(); dessine(t); raf = requestAnimationFrame(pas); };
    classe(sec, de); sec.classList.add("rk-anim"); sec.appendChild(fx); sec._rk = finir; ["pointerdown", "pointerup"].forEach(ev => fx.addEventListener(ev, e => e.stopPropagation())); /* passer l'animation ne met pas la vidéo en pause */ fx.addEventListener("click", e => { e.stopPropagation(); finir(); }); fx._dessine = dessine;
    raf = requestAnimationFrame(pas);
  }

  /* un clip à toi s'affiche : s'il a changé de rang depuis la dernière fois, l'animation se joue, une seule fois */
  function vu(sec) {
    const c = clipById(sec.dataset.id); if (!c || c.uid !== S.session) return; const i = TIERS.indexOf(tierOf(c)), v = vus()[c.id] || 0;
    if (i <= v) return; if (calme()) return noter(c, i);
    classe(sec, v); sec.classList.add("rk-anim"); // le nouveau cadre ne se montre pas avant l'animation
    planche(TIERS[i][0]).catch(() => {});
    setTimeout(() => { const n = TIERS.indexOf(tierOf(c)); if (sec._rk) return; if (sec.isConnected && active === sec && !$(".scrim.open") && n > v) monte(sec, c, v, n); else { sec.classList.remove("rk-anim"); classe(sec, n); } }, 550);
  }
  /* le rang change pendant qu'on regarde (sa propre Hype, ou une Hype reçue) */
  function change(sec, c, de, a) {
    if (c.uid === S.session && a <= (vus()[c.id] || 0)) return classe(sec, a);
    if (active !== sec) return classe(sec, a);
    planche(TIERS[a][0]).catch(() => {}); classe(sec, de); setTimeout(() => { const n = TIERS.indexOf(tierOf(c)); if (sec.isConnected && active === sec && n > de) monte(sec, c, de, n); else classe(sec, n); }, 600);
  }

  /* ---- « Repéré par » : les 3 premiers à avoir hypé. Jamais sur la vidéo : dans la fiche de rang (toucher la plaque)
     et dans l'onglet Hypés du profil. Une trouvaille = un clip hypé parmi les 3 premiers et devenu Épique ou Légendaire. ---- */
  const premiers = c => (c.hypes || []).filter(h => h.u).sort((x, y) => x.at - y.at || (x.u < y.u ? -1 : 1)).slice(0, 3).map(h => h.u);
  const trouve = (c, uid) => (c.hypes || []).length >= TIERS[2][2] && !!(HY.get(uid)?.m.get(c.id) || (c.demo || !cloud) && premiers(c).includes(uid)); // HY : chargé avec l'onglet Hypés (app.js)
  const trouvailles = uid => S.clips.filter(c => c.uid !== uid && !c.demo && trouve(c, uid)).length;
  function reperes(c) {
    const l = premiers(c).map(userById).filter(u => u && u !== GONE && !isBlocked(u.id)), sup = (c.hypes || []).filter(h => h.s).map(h => userById(h.u)).filter(u => u && u !== GONE && !isBlocked(u.id));
    const qui = us => us.map(u => `<button data-user="${u.id}">${avatar(u, 22)}<span>@${esc(u.handle)}</span></button>`).join("");
    return (l.length ? `<div class="rp-qui"><small>Repéré par</small>${qui(l)}</div>` : "") + (sup.length ? `<div class="rp-qui"><small>Super Hype</small>${qui(sup.slice(0, 3))}</div>` : "");
  }
  function notif(n) {
    const t = TIERS.find(x => x[0] === n.text) || TIERS[1], c = n.clipId ? clipById(n.clipId) : null;
    const txt = n.type === "rank" ? `Ton clip est passé <b>${t[1]}</b>. Touche pour voir ce qui change.` : `Le clip que tu as repéré est passé <b>${t[1]}</b>. Tu étais dans les 3 premiers.`;
    return `<div class="nrow t-${n.type} ${n.read ? "" : "unread"}" data-n="${n.id}"><span class="rk-av">${rkIcon(t[0])}</span><span class="txt">${txt}<time>${ago(n.at)}</time></span>${c ? `<span class="thumb">${thumbMedia(c)}</span>` : ""}</div>`;
  }

  /* ---- Super Hype : rester appuyé sur le bouton Hype. Il se remplit, puis trois écussons s'encastrent (js/fx3d.js) ---- */
  function superFX(sec, fin = () => {}) {
    const b = sec?.querySelector("[data-hype]"); if (!b || calme() || !window.fx3d) return fin();
    const r = b.getBoundingClientRect(); fx3d.burst(r.left + r.width / 2, r.top + r.height / 2, "super", fin); try { navigator.vibrate?.([14, 146, 16, 144, 30]); } catch (e) {}
  }
  async function superHype(c, direct) {
    if (c.uid === S.session) return toast("Tu ne peux pas hyper ton propre clip");
    if ((c.hypes || []).some(h => h.u === S.session && h.s)) return toast("Tu as déjà mis une Super Hype sur ce clip");
    if (!superLeft()) return toast("Pas de Super Hype. Like 30 clips dans la semaine pour en gagner une");
    // appuyer jusqu'au bout vaut confirmation ; depuis le menu « ⋯ », on demande
    if (!direct && !await ask("Mettre ta Super Hype ?", "Elle compte pour 3 Hypes. Elle est dépensée pour de bon : tu ne pourras pas la reprendre.", "Super Hype")) return;
    const av = c.hypes || [], at = Date.now(); Q.inv.super_hype--;
    c.hypes = [...av.filter(h => h.u !== S.session), { u: S.session, at: av.find(h => h.u === S.session)?.at || at, s: 1 }, { u: null, at }, { u: null, at }]; learn(c, 6);
    store.set("superVu", 9); superFX($(`#feed .clip[data-id="${c.id}"]`), () => refreshClip(c)); // le rang monte quand l'écusson a frappé la plaque
    try { await cloud.superHype(c.id); window.Quests?.poke(); } catch (e) { c.hypes = av; Q.inv.super_hype++; refreshClip(c); toast(/no_super/.test(e.message) ? "Tu n'as plus de Super Hype" : errMsg(e)); }
  }
  window.superLeft = () => (typeof Q !== "undefined" && Q.inv?.super_hype) || 0;
  $("#feed").addEventListener("click", e => { const b = e.target.closest("[data-super]"); if (!b) return; const c = clipById(b.closest(".clip")?.dataset.id); b.closest(".more-wrap")?.classList.remove("open"); b.closest(".acts")?.classList.remove("more"); if (c) superHype(c); });
  /* l'appui long : 180 ms de marge (un toucher reste une Hype), puis 620 ms de charge */
  let ap = null, bloque = 0;
  const lacher = () => { if (!ap) return; clearTimeout(ap.t); clearTimeout(ap.t2); ap.b.classList.remove("charge"); ap = null; };
  $("#feed").addEventListener("pointerdown", e => {
    const b = e.target.closest("[data-hype]"); if (!b || e.button > 0) return; const c = clipById(b.closest(".clip")?.dataset.id); if (!c || c.uid === S.session || S.guest) return; lacher(); astuce(null);
    ap = { b, x: e.clientX, y: e.clientY, id: e.pointerId };
    ap.t = setTimeout(() => {
      if (!peutSuper(c)) { bloque = performance.now(); lacher(); return toast((c.hypes || []).some(h => h.u === S.session && h.s) ? "Ta Super Hype est déjà sur ce clip" : "Rester appuyé met une Super Hype (×3). Aime 30 clips cette semaine pour en gagner une"); }
      b.classList.add("charge"); try { navigator.vibrate?.(8); } catch (x) {}
      ap.t2 = setTimeout(() => { bloque = performance.now(); lacher(); superHype(c, true); }, 620);
    }, 180);
  });
  addEventListener("pointermove", e => { if (ap && e.pointerId === ap.id && Math.hypot(e.clientX - ap.x, e.clientY - ap.y) > 14) lacher(); }, { passive: true });
  ["pointerup", "pointercancel"].forEach(ev => addEventListener(ev, () => { if (ap?.b.classList.contains("charge")) bloque = performance.now(); lacher(); }));
  $("#feed").addEventListener("click", e => { if (e.target.closest("[data-hype]") && performance.now() - bloque < 500) { e.stopImmediatePropagation(); e.preventDefault(); } }, true);
  $("#feed").addEventListener("contextmenu", e => { if (e.target.closest("[data-hype]")) e.preventDefault(); });
  /* on l'apprend sur le bouton lui-même : une bulle et le bouton qui se remplit tout seul, trois fois au plus, tant que le geste n'a pas été fait */
  function astuce(sec) {
    $$(".sx-aide").forEach(x => x.remove()); $$(".hyp.demo").forEach(x => x.classList.remove("demo")); const b = sec?.querySelector("[data-hype].a-super"), n = store.get("superVu", 0) || 0; if (!b || n >= 3) return;
    store.set("superVu", n + 1); const el = document.createElement("span"); el.className = "sx-aide"; el.setAttribute("role", "status"); el.innerHTML = "Reste appuyé : <b>Super Hype ×3</b>"; b.closest(".acts").appendChild(el); b.classList.add("demo");
    setTimeout(() => { if (el.isConnected) { el.classList.add("out"); b.classList.remove("demo"); setTimeout(() => el.remove(), 220); } }, 4200);
  }
  let dite = false; const proposer = sec => { if (dite || !sec?.querySelector("[data-hype].a-super")) return; setTimeout(() => { if (active === sec && !dite && !document.querySelector(".scrim.open")) { dite = true; astuce(sec); } }, 1600); };
  window.Rangs = { monte, vu, change, reperes, trouve, trouvailles, notif, superHype, superFX, proposer };
})();
