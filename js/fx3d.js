// Effets « Éclipse » par-dessus l'appli, dessinés en 2D (plus de Three.js) : la lumière remplace les confettis.
// - like : un anneau de lumière rouge s'ouvre, quelques étincelles
// - like-big (double toucher) : un grand cœur de lumière, anneau et étincelles
// - hype : une comète fait le tour, l'étincelle à 4 branches s'allume en or, éclats et reflet
// - spark : petit éclat blanc (objectif, abonnement…)
// - rankUp(nom, couleur) : écran bref « Clip passé Épique » avec l'anneau d'éclipse
const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
const cv = document.getElementById("fx");
const ctx = cv?.getContext("2d");
const TAU = Math.PI * 2;
const outCubic = t => 1 - Math.pow(1 - t, 3), outBack = t => 1 + 2.4 * Math.pow(t - 1, 3) + 1.4 * Math.pow(t - 1, 2);
const clamp = t => Math.max(0, Math.min(1, t));
let W = 0, H = 0, dpr = 1, items = [], raf = 0, last = 0;

function resize() {
  if (!cv) return; const r = cv.getBoundingClientRect(); dpr = Math.min(devicePixelRatio || 1, 2);
  W = r.width; H = r.height; cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
}
resize(); addEventListener("resize", resize);

// ---------- pinceaux ----------
function ellipse(x, y, rx, ry, rot, a0, a1, passes, alpha) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
  for (const [w, col, blur] of passes) { ctx.beginPath(); ctx.ellipse(0, 0, Math.max(.1, rx), Math.max(.1, ry), 0, a0, a1); ctx.lineWidth = w; ctx.strokeStyle = col(alpha); ctx.shadowColor = col(Math.min(1, alpha * 1.2)); ctx.shadowBlur = blur; ctx.stroke(); }
  ctx.restore();
}
const P = {
  like: [[7, a => `rgba(255,60,80,${.4 * a})`, 22], [3, a => `rgba(255,140,155,${.75 * a})`, 10], [1.3, a => `rgba(255,255,255,${.95 * a})`, 4]],
  hype: [[8, a => `rgba(255,120,40,${.38 * a})`, 24], [5, a => `rgba(90,140,255,${.45 * a})`, 16], [2.4, a => `rgba(255,215,150,${.8 * a})`, 8], [1.2, a => `rgba(255,255,255,${a})`, 3]],
  white: [[5, a => `rgba(160,190,255,${.35 * a})`, 16], [1.4, a => `rgba(255,255,255,${.95 * a})`, 4]],
};
function star(x, y, s, core, glow, alpha, rot = 0) {
  if (s <= .2) return;
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.globalAlpha = alpha;
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, s * 1.6); g.addColorStop(0, glow.replace("A", ".55")); g.addColorStop(1, glow.replace("A", "0"));
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, s * 1.6, 0, TAU); ctx.fill();
  ctx.fillStyle = core; ctx.shadowColor = glow.replace("A", "1"); ctx.shadowBlur = s * .8;
  ctx.beginPath(); ctx.moveTo(0, -s); ctx.quadraticCurveTo(0, 0, s, 0); ctx.quadraticCurveTo(0, 0, 0, s); ctx.quadraticCurveTo(0, 0, -s, 0); ctx.quadraticCurveTo(0, 0, 0, -s); ctx.fill();
  ctx.restore();
}
function heart(x, y, s, alpha) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s / 24, s / 24); ctx.translate(-12, -12); ctx.globalAlpha = alpha;
  const p = new Path2D("M12 21s-8-4.9-9.8-9.9C1 7.6 3.3 3.8 7 3.8c2.1 0 3.7 1.2 5 2.9 1.3-1.7 2.9-2.9 5-2.9 3.7 0 6 3.8 4.8 7.3C20 16.1 12 21 12 21z");
  ctx.fillStyle = "rgba(255,60,80,.35)"; ctx.shadowColor = "rgba(255,60,80,1)"; ctx.shadowBlur = 30; ctx.fill(p);
  ctx.lineJoin = "round"; ctx.lineWidth = 1.6; ctx.strokeStyle = "#fff"; ctx.shadowBlur = 12; ctx.stroke(p);
  ctx.restore();
}
function sparks(x, y, n, spread, col, glow, size = 5) {
  return Array.from({ length: n }, (_, i) => { const a = (i / n) * TAU + Math.random() * .5, d = spread * (.55 + Math.random() * .6);
    return { x, y, dx: Math.cos(a) * d, dy: Math.sin(a) * d * .8 - spread * .15, s: size * (.6 + Math.random() * .8), col, glow, delay: Math.random() * .08, rot: Math.random() * .6 }; });
}
function drawSparks(list, t, life) {
  for (const p of list) { const u = clamp((t - p.delay) / life); if (u <= 0 || u >= 1) continue; const e = outCubic(u), tw = .6 + .4 * Math.sin(u * 18);
    star(p.x + p.dx * e, p.y + p.dy * e + 14 * u * u, p.s * (1 - u * .6), p.col, p.glow, (1 - u) * tw, p.rot); }
}

// ---------- effets ----------
const KINDS = {
  like(x, y) {
    const sp = sparks(x, y, 8, 62, "#fff", "rgba(255,77,94,A)");
    return { life: .75, draw(t) {
      const u = clamp(t / .55), e = outCubic(u);
      ellipse(x, y, 12 + 50 * e, (12 + 50 * e) * .4, -.26, 0, TAU, P.like, 1 - u);
      if (t < .2) star(x, y, 14 * (1 - t / .2) + 4, "#fff", "rgba(255,120,140,A)", 1 - t / .2);
      drawSparks(sp, t, .65);
    } };
  },
  "like-big"(x, y) {
    const sp = sparks(x, y, 12, 120, "#fff", "rgba(255,77,94,A)", 7);
    return { life: 1.05, draw(t) {
      const a = clamp(t / .22), s = 96 * (a < 1 ? outBack(a) : 1) * (1 + .06 * Math.max(0, t - .22)), fade = t < .6 ? 1 : 1 - clamp((t - .6) / .4);
      heart(x, y - 30 * clamp((t - .5) / .5), s, fade);
      const u = clamp((t - .08) / .7), e = outCubic(u);
      ellipse(x, y + 6, 30 + 120 * e, (30 + 120 * e) * .36, -.22, 0, TAU, P.like, 1 - u);
      drawSparks(sp, t - .05, .8);
    } };
  },
  hype(x, y) {
    const sp = sparks(x, y, 14, 96, "#fff7df", "rgba(255,190,90,A)", 7), RX = 46, RY = 17, ROT = -.32;
    return { life: 1.15, draw(t) {
      // la comète fait un tour et demi autour du bouton
      const c = clamp(t / .62), head = -Math.PI / 2 + outCubic(c) * TAU * 1.35, tail = 2.4 * (1 - c * .5);
      if (c < 1) for (let k = 0; k < 6; k++) { const a1 = head - tail * k / 6, a0 = head - tail * (k + 1) / 6; ellipse(x, y, RX, RY, ROT, a0, a1, P.hype, (1 - k / 6) * (c < .85 ? 1 : (1 - c) / .15)); }
      if (c < 1) { ctx.save(); ctx.translate(x, y); ctx.rotate(ROT); star(RX * Math.cos(head), RY * Math.sin(head), 7, "#fff", "rgba(255,200,120,A)", 1); ctx.restore(); }
      // l'anneau complet s'ouvre et s'éteint
      const r = clamp((t - .45) / .6), re = outCubic(r);
      if (r > 0) ellipse(x, y, RX * (1 + re * 1.1), RY * (1 + re * 1.1), ROT, 0, TAU, P.hype, 1 - r);
      // l'étincelle s'allume, avec un reflet horizontal
      const f = clamp((t - .4) / .55);
      if (f > 0 && f < 1) {
        const s = 34 * (f < .3 ? outBack(f / .3) : 1 - (f - .3) / .7 * .9);
        ctx.save(); ctx.globalAlpha = (1 - f) * .9; const g = ctx.createLinearGradient(x - 130, 0, x + 130, 0);
        g.addColorStop(0, "rgba(91,140,255,0)"); g.addColorStop(.4, "rgba(255,220,170,.8)"); g.addColorStop(.5, "#fff"); g.addColorStop(.6, "rgba(255,220,170,.8)"); g.addColorStop(1, "rgba(255,138,61,0)");
        ctx.fillStyle = g; ctx.fillRect(x - 130, y - 1, 260, 2); ctx.restore();
        star(x, y, s, "#fff", "rgba(255,190,90,A)", 1 - f * .7);
      }
      drawSparks(sp, t - .45, .65);
    } };
  },
  spark(x, y) {
    const sp = sparks(x, y, 7, 46, "#fff", "rgba(170,195,255,A)", 5);
    return { life: .7, draw(t) { const u = clamp(t / .5); ellipse(x, y, 10 + 34 * outCubic(u), (10 + 34 * outCubic(u)) * .4, -.26, 0, TAU, P.white, 1 - u); if (t < .3) star(x, y, 16 * (1 - t / .3) + 3, "#fff", "rgba(170,195,255,A)", 1 - t / .3); drawSparks(sp, t, .6); } };
  },
};

function tick(now) {
  const dt = Math.min(.05, (now - last) / 1000); last = now;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H); ctx.globalCompositeOperation = "lighter";
  items = items.filter(it => { it.t += dt; if (it.t >= it.life) return false; ctx.save(); it.draw(it.t); ctx.restore(); return true; });
  if (items.length) raf = requestAnimationFrame(tick); else { ctx.clearRect(0, 0, W, H); raf = 0; }
}
function burst(x, y, kind = "like") {
  if (reduce || !ctx) return;
  if (!W) resize();
  const r = cv.getBoundingClientRect(); x -= r.left; y -= r.top;
  const it = (KINDS[kind] || KINDS.like)(x, y); it.t = 0; items.push(it);
  if (!raf) { last = performance.now(); raf = requestAnimationFrame(tick); }
}

// écran bref quand un clip monte de rang : l'anneau d'éclipse dans la couleur du rang
function rankUp(name, color) {
  const host = cv?.parentElement || document.body;
  const el = document.createElement("div"); el.className = "rankup-fx"; el.setAttribute("role", "status");
  el.style.setProperty("--rc", color || "#ffb020");
  // le pin du rang d'avant apparaît, la Hype en fait tomber un coin, et il devient le pin du nouveau rang
  const rk = { "Rare": "rare", "Épique": "epique", "Légendaire": "legendaire" }[name];
  const was = { rare: "commun", epique: "rare", legendaire: "epique" }[rk];
  const pin = (id, cls) => `<svg class="ru-rk ${cls}" aria-hidden="true"><use href="#rk-${id}"/></svg>`;
  el.innerHTML = `<div class="ru-stage ru-${rk || "x"}"><i class="ru-ring"></i>${rk ? pin(was, "ru-old") + pin(rk, "ru-new") + (rk !== "legendaire" ? pin("cut-" + rk, "ru-cut") : "") : ""}<i class="ru-star"></i></div><small>Clip passé</small><b></b>`;
  el.querySelector("b").textContent = name;
  host.appendChild(el);
  const r = el.querySelector(".ru-stage").getBoundingClientRect();
  if (!reduce) setTimeout(() => burst(r.left + r.width * .78, r.top + r.height * .42, "spark"), 420);
  setTimeout(() => el.classList.add("out"), 1500); setTimeout(() => el.remove(), 2000);
  window.rankSound?.(rk);
  try { navigator.vibrate?.([10, 40, 18]); } catch (e) {}
}

window.fx3d = { burst, rankUp };
