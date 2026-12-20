// L'écusson qu'on peut toucher (20 décembre 2026) : écran de connexion et page « Installe Klutchy » (tout .ecu-tour).
// 72 vues rendues dans Blender (un tour complet, 5° chacune : outils/ecusson-blender, mode --tour), rangées dans
// la planche assets/brand/ecusson-tour.webp (12 colonnes × 6 lignes de 400 px). On affiche la vue qui suit le doigt.
// - glisser à gauche ou à droite le fait tourner, 1:1 avec le doigt ; il suit aussi un peu le doigt, avec résistance ;
// - au lâcher, il garde la vitesse du doigt, puis un ressort le ramène toujours de face (le logo se montre de face) ;
// - un toucher le fait sauter d'un tour complet, du côté touché ;
// - il fait un tour à l'arrivée sur l'écran, puis, s'il reste seul, il frémit de temps en temps pour inviter à le toucher.
// Ressorts façon Apple (réponse / amortissement), pas de bibliothèque.
(() => {
  const N = 72, COLS = 12, PAS = 360 / N;
  const calme = matchMedia("(prefers-reduced-motion: reduce)");
  const planches = {};                  // une seule planche chargée, partagée par tous les écussons
  const planche = src => planches[src] || (planches[src] = new Promise((ok, ko) => {
    const im = new Image(); im.decoding = "async"; im.onload = () => ok(im); im.onerror = ko; im.src = src;
  }));
  document.querySelectorAll(".ecu-tour").forEach(ecusson);

function ecusson(box) {
  const cv = box.querySelector("canvas"), ctx = cv.getContext("2d");
  let F = 400;                          // côté d'une vue, lu sur la planche
  let img = null, vu = false, raf = 0, last = 0, drawn = -1;
  let th = 0, w = 0, tgt = 0;           // angle (degrés), vitesse, cible
  let x = 0, vx = 0, y = 0, vy = 0;     // décalage qui suit le doigt
  let s = 1, vs = 0, st = 1;            // échelle (enfoncé au toucher)
  let drag = null, hist = [], repos = performance.now();
  let rep = { r: .45, z: .8 };          // ressort du retour de face

  const ressort = (p, v, cible, r, z, dt) => {
    const k = (2 * Math.PI / r) ** 2, c = 4 * Math.PI * z / r;
    v += (-k * (p - cible) - c * v) * dt;
    return [p + v * dt, v];
  };
  const elastique = (d, dim = 46) => d * dim * .55 / (dim + .55 * Math.abs(d));

  function taille() {
    const px = Math.round(box.clientWidth * Math.min(devicePixelRatio || 1, 2.5));
    if (px && cv.width !== px) { cv.width = cv.height = px; drawn = -1; }
  }
  function dessine() {
    box.style.transform = `translate(${x.toFixed(2)}px,${y.toFixed(2)}px) scale(${s.toFixed(4)})`;
    if (!img) return;
    const i = ((Math.round(th / PAS) % N) + N) % N;
    if (i === drawn) return;
    drawn = i;
    ctx.clearRect(0, 0, cv.width, cv.height);
    ctx.drawImage(img, (i % COLS) * F, Math.floor(i / COLS) * F, F, F, 0, 0, cv.width, cv.height);
  }
  function lance() { if (!raf) { last = performance.now(); raf = requestAnimationFrame(pas); } }
  function pas(t) {
    let dt = Math.min(.05, (t - last) / 1000); last = t;
    const h = 1 / 240;
    for (; dt > 0; dt -= h) {
      const d = Math.min(h, dt);
      if (!drag) {
        [th, w] = ressort(th, w, tgt, rep.r, calme.matches ? 1 : rep.z, d);
        [x, vx] = ressort(x, vx, 0, .4, 1, d);
        [y, vy] = ressort(y, vy, 0, .4, 1, d);
      }
      [s, vs] = ressort(s, vs, st, .22, calme.matches ? 1 : .6, d);
    }
    dessine();
    const fini = !drag && Math.abs(th - tgt) < .2 && Math.abs(w) < 2 && Math.abs(x) + Math.abs(y) < .2 && Math.abs(s - st) < .001 && Math.abs(vs) < .01;
    if (fini) {
      th = tgt = ((tgt % 360) + 360) % 360; w = x = y = vx = vy = vs = 0; s = st;
      dessine(); raf = 0; repos = performance.now(); return;
    }
    raf = requestAnimationFrame(pas);
  }
  // un tour complet, dans un sens ou dans l'autre
  function tour(sens, vitesse = 760, r = .85, z = .74) {
    rep = { r, z };
    tgt = (Math.round(th / 360) + sens) * 360;
    w = sens * vitesse;
    lance();
  }

  box.addEventListener("pointerdown", e => {
    if (e.button > 0) return;
    try { box.setPointerCapture(e.pointerId); } catch (_) {}
    drag = { x0: e.clientX, y0: e.clientY, th0: th, t0: performance.now(), bouge: false };
    hist = [{ t: performance.now(), th }];
    w = 0; st = .94;                     // réponse immédiate : il s'enfonce dès que le doigt se pose
    lance();
  });
  box.addEventListener("pointermove", e => {
    if (!drag) return;
    const dx = e.clientX - drag.x0, dy = e.clientY - drag.y0;
    if (!drag.bouge && Math.hypot(dx, dy) > 8) drag.bouge = true;
    if (!drag.bouge) return;
    th = drag.th0 + dx * .8;             // un tour pour 450 px de doigt
    x = elastique(dx * .35); y = elastique(dy * .35);
    const t = performance.now();
    hist.push({ t, th }); while (hist.length > 2 && t - hist[0].t > 90) hist.shift();
  });
  const lache = e => {
    if (!drag) return;
    const d = drag; drag = null; st = 1;
    if (!d.bouge) {                      // un toucher : un tour complet du côté touché, petit saut
      const r = box.getBoundingClientRect();
      tour(e.clientX < r.left + r.width / 2 ? -1 : 1);
      vs = 1.6;
    } else {                             // un lancer : il garde la vitesse du doigt et retombe de face
      const a = hist[0], b = hist[hist.length - 1];
      const v = b.t > a.t ? (b.th - a.th) / ((b.t - a.t) / 1000) : 0;
      const projete = th + (v / 1000) * .998 / (1 - .998);
      rep = { r: .5, z: .8 };
      tgt = Math.round(projete / 360) * 360;
      w = v;
    }
    repos = performance.now();
    lance();
  };
  box.addEventListener("pointerup", lache);
  box.addEventListener("pointercancel", lache);

  // chargement de la planche à la première apparition, puis un tour d'arrivée
  new IntersectionObserver(es => {
    const visible = es.some(e => e.isIntersecting);
    if (!visible) return;
    taille();
    if (!img) {
      planche(box.dataset.planche).then(im => {
        img = im; F = im.naturalWidth / COLS; drawn = -1; dessine(); box.classList.add("pret");
        if (!calme.matches) setTimeout(() => tour(1, 600, .95, .78), 250);
      }, () => {});
    } else if (!calme.matches && !vu) tour(1, 600, .95, .78);
    vu = true;
  }).observe(box);
  addEventListener("resize", () => { taille(); dessine(); });

  // seul trop longtemps : un petit frémissement, pour montrer qu'il se touche
  setInterval(() => {
    if (!img || drag || raf || calme.matches || document.hidden || !box.offsetParent) return;
    if (performance.now() - repos < 7000) return;
    rep = { r: .5, z: .45 }; w = (Math.random() < .5 ? -1 : 1) * 160; tgt = Math.round(th / 360) * 360;
    lance();
  }, 1000);
}
})();
