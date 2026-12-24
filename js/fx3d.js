// Effets du j'aime, de la Hype et de la Super Hype (24 décembre 2026) : de vrais objets 3D rendus dans Blender
// (outils/objets-3d), rangés en planches de vues (assets/fx), et quelques éclats pleins. Aucun son.
// - like : un petit cœur saute du bouton, tourne et retombe dedans
// - like-big (double toucher) : le cœur gonfle sous le doigt puis file dans le bouton
// - hype : l'écusson jaune saute du bouton, tourne, et va frapper la plaque du rang : c'est elle qu'on fait monter
// - super : trois écussons s'encastrent l'un dans l'autre, puis frappent la plaque
// - spark : petite gerbe d'éclats (objectif, abonnement…)
// La montée de rang est dans js/rangs.js.
const reduce = matchMedia("(prefers-reduced-motion: reduce)");
const cv = document.getElementById("fx"), ctx = cv?.getContext("2d"), TAU = Math.PI * 2;
const lim = (t, a = 0, b = 1) => Math.max(0, Math.min(1, (t - a) / (b - a)));
const sort = t => 1 - (1 - t) ** 3, entre = t => t * t * t, doux = t => t < .5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2;
const ressort = t => t <= 0 ? 0 : 1 - Math.exp(-7.5 * t) * Math.cos(t * 13); // dépasse un peu puis se cale (0 à 1 s)
let W = 0, H = 0, dpr = 1, items = [], raf = 0, last = 0;
function resize() { if (!cv) return; dpr = Math.min(devicePixelRatio || 1, 2); W = innerWidth; H = innerHeight; cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
addEventListener("resize", () => { W = 0; });

const PL = { coeur: [24, 6], ecusson: [36, 6] }, img = {};
const planche = k => img[k] ||= (() => { const i = new Image(); i.src = `assets/fx/${k}.webp?v=1`; i.decode?.().then(() => i.ok = true, () => { delete img[k]; }); return i; })();
// une vue de l'objet : tour = fraction de tour (0 : de face)
function objet(k, x, y, taille, tour = 0, rot = 0, a = 1) {
  const i = planche(k); if (!i.ok || taille < 1 || a <= 0) return; const [n, col] = PL[k], c = i.naturalWidth / col, v = ((Math.round(tour * n) % n) + n) % n;
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.globalAlpha = a; ctx.drawImage(i, (v % col) * c, Math.floor(v / col) * c, c, c, -taille / 2, -taille / 2, taille, taille); ctx.restore();
}
// éclats pleins, en biais comme les boutons : ils partent vite, tournent et retombent
const COUL = { like: ["#ff4d6a", "#ff4d6a", "#ffffff"], hype: ["#ffd23f", "#ffd23f", "#ffffff", "#0a0b0d"], blanc: ["#ffffff", "#ffffff", "#ffd23f"] };
const eclats = (n, force, coul, t = 7, haut = 0) => Array.from({ length: n }, (_, i) => { const a = (i + Math.random() * .7) / n * TAU, f = force * (.55 + Math.random() * .6); return { vx: Math.cos(a) * f, vy: Math.sin(a) * f - haut, r: Math.random() * TAU, vr: (Math.random() - .5) * 16, t: t * (.6 + Math.random() * .8), c: coul[i % coul.length] }; });
function gerbe(l, x, y, t, vie) {
  if (t <= 0 || t >= vie) return; const k = (1 - Math.exp(-5 * t)) / 5;
  for (const p of l) { const s = p.t * (1 - lim(t, vie * .45, vie)); if (s < .4) continue; ctx.save(); ctx.translate(x + p.vx * k, y + p.vy * k + 260 * t * t); ctx.rotate(p.r + p.vr * t); ctx.fillStyle = p.c; ctx.beginPath(); ctx.moveTo(-s * .5, -s * .5); ctx.lineTo(s, -s * .5); ctx.lineTo(s * .5, s * .5); ctx.lineTo(-s, s * .5); ctx.fill(); ctx.restore(); }
}
// contour d'écusson qui s'ouvre au moment du choc
function onde(x, y, r, ep, coul, a) {
  if (a <= 0 || ep <= .2) return; ctx.save(); ctx.translate(x, y); ctx.transform(1, 0, -.16, 1, 0, 0); ctx.globalAlpha = a; ctx.lineWidth = ep; ctx.strokeStyle = coul; ctx.beginPath(); const c = r * .48;
  ctx.moveTo(-r + c, -r); ctx.lineTo(r, -r); ctx.lineTo(r, r - c); ctx.lineTo(r - c, r); ctx.lineTo(-r, r); ctx.lineTo(-r, -r + c); ctx.closePath(); ctx.stroke(); ctx.restore();
}
const arc = (a, b, k, h) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k - Math.sin(Math.PI * k) * h];
const secoue = (el, f = 1) => el?.animate([{ transform: "none" }, { transform: `scale(${1 + .28 * f})`, offset: .28 }, { transform: `scale(${1 - .07 * f})`, offset: .62 }, { transform: "none" }], { duration: 340, easing: "ease-out" });
const milieu = el => { if (!el?.isConnected) return null; const r = el.getBoundingClientRect(); return r.width ? [r.left + r.width / 2, r.top + r.height / 2] : null; };
const dansClip = s => document.querySelector(`#feed .clip.on ${s}`);

const KINDS = {
  like(x, y) {
    const e = eclats(6, 190, COUL.like, 5, 60), sens = Math.random() < .5 ? -1 : 1; let pose = false;
    return { vie: .72, draw(t) {
      const k = lim(t, 0, .5), h = Math.sin(Math.PI * k) * 58; if (k < 1) objet("coeur", x + sens * 9 * Math.sin(Math.PI * k), y - h, 58 * Math.min(1, .35 + ressort(t * 1.6) * .65) * (1 - .55 * lim(t, .38, .5)), sens * sort(k), 0);
      else { if (!pose) { pose = true; secoue(dansClip("[data-like] .ic"), .8); } gerbe(e, x, y, t - .5, .22); }
    } };
  },
  "like-big"(x, y) {
    const e = eclats(10, 330, COUL.like, 8, 40), inc = (Math.random() - .5) * .5, cible = () => dansClip("[data-like] .ic"); let but = null, pose = false;
    return { vie: 1.0, draw(t) {
      const v = lim(t, .5, .82); if (v > 0 && !but) but = milieu(cible()) || [x, y - 120];
      const [px, py] = v > 0 ? arc([x, y], but, entre(v) * .35 + doux(v) * .65, 46) : [x, y]; gerbe(e, x, y, t - .07, .6);
      if (v < 1) objet("coeur", px, py, 168 * ressort(t * 1.15) * (1 - .8 * doux(v)), -.32 * (1 - sort(lim(t, 0, .42))) + .9 * entre(v), inc * (1 - v), 1);
      else if (!pose) { pose = true; secoue(cible(), 1.1); }
    } };
  },
  hype(x, y) {
    const e = eclats(9, 260, COUL.hype, 6), cible = () => dansClip(".rk-badge"); let but = null, pose = false;
    return { vie: 1.02, draw(t) {
      const m = sort(lim(t, 0, .3)), v = lim(t, .36, .72); if (v > 0 && !but) but = milieu(dansClip(".rk-badge .rk-ic")) || [x, y - 260];
      const haut = [x, y - 118 * m], [px, py] = v > 0 ? arc(haut, but, entre(v) * .6 + v * .4, 26) : haut;
      if (v < 1) objet("ecusson", px, py, (104 * Math.min(1, .3 + ressort(t * 1.4) * .7)) * (1 - .6 * entre(v)), sort(lim(t, 0, .4)) + entre(v), 0);
      else { const q = t - .72; if (!pose) { pose = true; secoue(cible(), .55); } onde(but[0], but[1], 18 + 34 * sort(lim(q, 0, .28)), 5 * (1 - lim(q, 0, .28)), "#ffd23f", 1); gerbe(e, but[0], but[1], q, .3); }
    } };
  },
  super(x, y) {
    const e1 = eclats(8, 300, COUL.hype, 7), e2 = eclats(8, 340, COUL.hype, 8), e3 = eclats(18, 460, COUL.hype, 10), e4 = eclats(16, 380, COUL.hype, 8), carte = document.querySelector("#feed .clip.on .player"), r = carte?.getBoundingClientRect() || { left: 0, width: W, top: 0, height: H };
    const C = [r.left + r.width / 2, r.top + r.height * .44], T = Math.min(r.width * .56, 230), CH = [.34, .5, .66]; let coups = 0, but = null, pose = false;
    const cogne = f => carte?.animate([{ transform: "none" }, { transform: `translate(${f}px,${f * .6}px)` }, { transform: `translate(${-f * .5}px,${-f * .3}px)` }, { transform: "none" }], { duration: 190, easing: "ease-out" });
    return { vie: 1.62, draw(t) {
      const v = lim(t, 1.0, 1.34); if (v > 0 && !but) but = milieu(dansClip(".rk-badge .rk-ic")) || [C[0], C[1] - 200];
      const dim = .5 * lim(t, 0, .18) * (1 - lim(t, .98, 1.2)); if (dim > .01) { ctx.fillStyle = `rgba(5,6,8,${dim})`; ctx.fillRect(r.left, r.top, r.width, r.height); }
      while (coups < 3 && t >= CH[coups]) { cogne([3, 5, 9][coups]); coups++; }
      [e1, e2, e3].forEach((e, i) => { const q = t - CH[i]; if (q > 0) { onde(C[0], C[1], T * (.3 + (.35 + i * .22) * sort(lim(q, 0, .4))), (6 + i * 3) * (1 - lim(q, 0, .4)), i === 1 ? "#ffffff" : "#ffd23f", 1); gerbe(e, C[0], C[1], q, .55); } });
      // le premier arrive au centre ; les deux autres viennent des côtés et s'encastrent dedans
      const dep = [[x, y], [r.left - 60, C[1] + 130], [r.left + r.width + 60, C[1] - 150]];
      for (let i = 2; i >= 0; i--) { const k = lim(t, CH[i] - .26, CH[i]); if (k <= 0 || k >= 1) continue; const [px, py] = arc(dep[i], C, entre(k) * .5 + k * .5, i ? 0 : 60); objet("ecusson", px, py, T * (.46 + .2 * k), (i === 1 ? -1 : 1) * (1 - k) * .8, 0); }
      if (coups && v < 1) { const g = .62 + .19 * (coups - 1), q = t - CH[coups - 1], [px, py] = v > 0 ? arc(C, but, entre(v) * .6 + v * .4, 40) : C;
        objet("ecusson", px, py, T * (g + .2 * Math.exp(-q * 9) * Math.cos(q * 26)) * (1 - .82 * entre(v)), entre(v), 0); }
      if (v >= 1) { const q = t - 1.34; if (!pose) { pose = true; secoue(dansClip(".rk-badge"), 1); } onde(but[0], but[1], 20 + 62 * sort(lim(q, 0, .28)), 8 * (1 - lim(q, 0, .28)), "#ffd23f", 1); gerbe(e4, but[0], but[1], q, .28); }
    } };
  },
  spark(x, y) { const e = eclats(9, 230, COUL.blanc, 6, 50); return { vie: .5, draw(t) { gerbe(e, x, y, t, .5); } }; },
};
function tick(now) {
  const dt = Math.min(.04, (now - last) / 1000); last = now; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
  items = items.filter(it => { it.t += dt; if (it.t >= it.vie) { it.fin?.(); return false; } it.draw(it.t); return true; });
  if (items.length) raf = requestAnimationFrame(tick); else { ctx.clearRect(0, 0, W, H); raf = 0; }
}
function burst(x, y, kind = "like", fin) {
  if (reduce.matches || !ctx) return fin?.(); if (!W) resize();
  const it = (KINDS[kind] || KINDS.like)(x, y); it.t = 0; it.fin = fin; items.push(it); if (!raf) { last = performance.now(); raf = requestAnimationFrame(tick); }
}
// les planches se chargent quand l'appli est au calme, pour que le premier j'aime soit déjà en 3D
(window.requestIdleCallback || (f => setTimeout(f, 2500)))(() => { if (!reduce.matches) Object.keys(PL).forEach(planche); });
window.fx3d = { burst };
