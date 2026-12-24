// L'écusson Klutchy en vraie 3D (24 décembre 2026) : écran de connexion et page « Installe Klutchy » (tout .ecu-tour).
// Three.js, chargé par js/ecusson-tour.js seulement quand l'écusson est à l'écran. Même dessin que le logo (GEO).
// - glisser le fait tourner dans tous les sens, 1:1 avec le doigt ; au lâcher il garde son élan, puis revient de face ;
// - un toucher le démonte : le K et les billes sautent, puis se remettent en place un par un ;
// - la lumière suit le doigt (ou la souris) : les reflets glissent sur le métal et l'émail.
// L'image ne se redessine que s'il bouge. Sans WebGL, l'image fixe reste affichée.
import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.min.js";
export const GEO = {"ecu": [[99.12536204646933, 32.283655940774544], [232.0, 32.283655940774544], [190.57029593108206, 186.90141646851933], [156.87463795353068, 213.47634405922545], [23.999999999999986, 213.47634405922545], [65.42970406891791, 58.858583531480676]], "k": [[84.10958500880918, 61.274486039726696], [116.14445226815131, 61.274486039726696], [102.93873409618371, 110.55889720794534], [162.96464287795902, 61.274486039726696], [207.32061292935583, 61.274486039726696], [136.35893151304788, 119.18366916238361], [174.30631749943683, 184.48551396027332], [129.95034744804005, 184.48551396027332], [97.98658978169587, 129.04055139602733], [83.13015683823232, 184.48551396027332], [51.095289578890196, 184.48551396027332]], "points": [[59.33413086267454, 196.56502650150338, 1.2178161893650103], [69.6017165227201, 196.56502650150338, 1.6114069730000897], [79.86930218276564, 196.56502650150338, 2.004997756635169], [101.14165298611752, 155.49468386132116, 1.1390980326379945], [103.52425453031373, 165.76226952136673, 1.6507660513635989], [95.63927041446436, 176.02985518141227, 1.7688432864541215], [98.02187195866055, 186.2974408414578, 2.2805113051797257], [90.13688784281119, 196.56502650150338, 2.3985885402702483], [105.9068560745099, 176.02985518141227, 2.162434070089201], [108.28945761870611, 186.2974408414578, 2.6741020888148053], [100.40447350285675, 196.56502650150338, 2.792179323905328], [116.17444173455546, 176.02985518141227, 2.55602485372428], [118.55704327875166, 186.2974408414578, 3.0676928724498844], [110.67205916290231, 196.56502650150338, 3.185770107540407], [120.93964482294787, 196.56502650150338, 3.5793608911754875], [153.21676076960608, 114.42434122113897, 1.453970659546058], [155.59936231380226, 124.69192688118451, 1.9656386782716624], [131.2072304829934, 196.56502650150338, 3.972951674810567], [171.369330545501, 104.1567555610934, 1.7294842080906134], [163.48434642965162, 114.42434122113897, 1.8475614431811387], [165.8669479738478, 124.69192688118451, 2.3592294619067418], [157.98196385799844, 134.95951254123008, 2.4773066969972657], [141.47481614303896, 196.56502650150338, 4.366542458445648], [179.25431466135035, 93.88916990104786, 1.6114069730000908], [181.63691620554653, 104.1567555610934, 2.123074991725694], [173.75193208969716, 114.42434122113897, 2.241152226816218], [176.13453363389334, 124.69192688118451, 2.7528202455418214], [168.24954951804403, 134.95951254123008, 2.870897480632345], [170.6321510622402, 145.22709820127562, 3.382565499357948], [197.40688443724525, 83.62158424100231, 1.8869205215446463], [189.5219003213959, 93.88916990104786, 2.0049977566351704], [191.90450186559212, 104.1567555610934, 2.5166657753607735], [184.0195177497427, 114.42434122113897, 2.6347430104512974], [186.40211929393894, 124.69192688118451, 3.1464110291769005], [178.51713517808957, 134.95951254123008, 3.264488264267424], [180.89973672228575, 145.22709820127562, 3.776156282993027], [173.0147526064364, 155.49468386132116, 3.894233518083552], [175.39735415063262, 165.76226952136673, 4.4059015368091545], [210.79425112474775, 52.818827260865646, 1.1390980326379945], [205.29186855309462, 73.35399858095676, 1.7688432864541215], [207.6744700972908, 83.62158424100231, 2.2805113051797257], [199.78948598144143, 93.88916990104786, 2.3985885402702496], [202.17208752563766, 104.1567555610934, 2.9102565589958527], [194.2871034097883, 114.42434122113897, 3.0283337940863766], [188.78472083813512, 134.95951254123008, 3.658079047902503], [183.28233826648193, 155.49468386132116, 4.287824301718631]], "k_contour": [[80.27295006891437, 56.274486039726696], [122.66057913235734, 56.274486039726696], [111.06570112900195, 97.95126432752383], [161.17498493603722, 56.274486039726696], [221.3558091664461, 56.274486039726696], [142.82550561620263, 120.36013956714969], [182.99477298786928, 189.48551396027332], [127.06145737162726, 189.48551396027332], [99.68916012012299, 142.00498891533894], [86.96679177812713, 189.48551396027332], [44.579162714684166, 189.48551396027332]]};
const calme = matchMedia("(prefers-reduced-motion: reduce)");
const P = p => [(p[0] - 128) / 100, (128 - p[1]) / 100];
const xs = GEO.ecu.map(p => P(p)[0]), ys = GEO.ecu.map(p => P(p)[1]), CX = (Math.min(...xs) + Math.max(...xs)) / 2, CY = (Math.min(...ys) + Math.max(...ys)) / 2;
const Q = p => { const [x, y] = P(p); return [x - CX, y - CY]; };
// contour décalé vers l'intérieur, bords parallèles
function retrait(poly, d) {
  const n = poly.length, aire = poly.reduce((s, a, i) => { const b = poly[(i + 1) % n]; return s + a[0] * b[1] - b[0] * a[1]; }, 0), k = aire > 0 ? 1 : -1;
  const l = poly.map((a, i) => { const b = poly[(i + 1) % n], L = Math.hypot(b[0] - a[0], b[1] - a[1]), tx = (b[0] - a[0]) / L, ty = (b[1] - a[1]) / L; return [a[0] - ty * d * k, a[1] + tx * d * k, tx, ty]; });
  return l.map((c, i) => { const p = l[(i + n - 1) % n], den = p[2] * c[3] - p[3] * c[2], u = ((c[0] - p[0]) * c[3] - (c[1] - p[1]) * c[2]) / den; return [p[0] + p[2] * u, p[1] + p[3] * u]; });
}
const forme = (pts, trou) => { const s = new THREE.Shape(pts.map(p => new THREE.Vector2(...p))); if (trou) s.holes.push(new THREE.Path(trou.map(p => new THREE.Vector2(...p)))); return s; };
const bloc = (pts, z0, z1, b, trou, seg = 4) => { const g = new THREE.ExtrudeGeometry(forme(retrait(pts, b * .9), trou && retrait(trou, -b * .9)), { depth: z1 - z0 - 2 * b, bevelEnabled: b > 0, bevelThickness: b, bevelSize: b * .9, bevelSegments: seg, curveSegments: 12 }); g.translate(0, 0, z0 + b); return g; };

// studio sombre à longues boîtes de lumière : c'est lui qui donne les reflets
function studio(renderer) {
  const s = new THREE.Scene(); s.background = new THREE.Color("#15120b");
  const pan = (c, f, w, h, pos) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(f), side: THREE.DoubleSide })); m.position.set(...pos); m.lookAt(0, 0, 0); s.add(m); };
  pan("#ffffff", 9, 1.6, 9, [-5, 1.5, 4]); pan("#ffffff", 5, .9, 9, [5.4, 0, 3]); pan("#ffffff", 7, 9, 1.6, [0, 6, 2]); pan("#ffe9a8", 2.4, 9, 3, [0, -6, 2]);
  
  // devant : un dégradé en biais, pour que les faces plates (K, émail) aient un reflet qui glisse dès qu'il bouge
  const c = document.createElement("canvas"); c.width = c.height = 256; const x = c.getContext("2d"), g = x.createLinearGradient(20, 10, 236, 246);
  [[0, "#fff"], [.26, "#c9c9c9"], [.4, "#5a5a5a"], [.47, "#1a1a1a"], [.52, "#070707"], [.585, "#070707"], [.6, "#ffffff"], [.625, "#ffffff"], [.64, "#0a0a0a"], [.8, "#101010"], [1, "#3a3a3a"]].forEach(([p, k]) => g.addColorStop(p, k)); x.fillStyle = g; x.fillRect(0, 0, 256, 256);
  const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; const av = new THREE.Mesh(new THREE.PlaneGeometry(5.4, 5.4), new THREE.MeshBasicMaterial({ map: tx, color: new THREE.Color(2.6, 2.6, 2.6), side: THREE.DoubleSide })); av.position.z = 7; av.scale.x = -1; s.add(av);
  pan("#fff4d0", 4, 4, 8, [0, 0, -7]);
  const pm = new THREE.PMREMGenerator(renderer), t = pm.fromScene(s, .006).texture; pm.dispose(); return t;
}

export function monter(box) {
  const cv = document.createElement("canvas"), R = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true, powerPreference: "low-power" });
  R.toneMapping = THREE.NeutralToneMapping; R.toneMappingExposure = 1.02; R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap;
  const S = new THREE.Scene(); S.environment = studio(R);
  const cam = new THREE.PerspectiveCamera(24, 1, .1, 40); cam.position.z = 6.1;
  const lum = new THREE.DirectionalLight("#ffffff", 2.1); lum.position.set(-2, 3, 5); lum.castShadow = true; lum.shadow.mapSize.set(1024, 1024); Object.assign(lum.shadow.camera, { left: -1.5, right: 1.5, top: 1.5, bottom: -1.5, near: 1, far: 12 }); lum.shadow.radius = 5; lum.shadow.bias = -.002; S.add(lum);
  const mt = o => new THREE.MeshPhysicalMaterial(o);
  const or = mt({ color: "#ffd470", metalness: 1, roughness: .16, envMapIntensity: 1.5 }), laiton = mt({ color: "#8a6420", metalness: 1, roughness: .36 }), email = mt({ color: "#ffbe0a", roughness: .5, clearcoat: 1, clearcoatRoughness: .04, envMapIntensity: .5 }), laque = mt({ color: "#08080a", roughness: .34, clearcoat: 1, clearcoatRoughness: .02, envMapIntensity: 1.35 }), brun = mt({ color: "#5a3a10", metalness: .7, roughness: .4 });
  const badge = new THREE.Group(), K = new THREE.Group(); S.add(badge); badge.add(K);
  const met = (g, m, par, z = 0) => { const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = true; o.position.z = z; par.add(o); return o; };
  const E = GEO.ecu.map(Q), kp = GEO.k.map(Q), kc = GEO.k_contour.map(Q);
  met(bloc(E, -.15, .07, .03), laiton, badge); met(bloc(E, .05, .14, .016, retrait(E, .045)), or, badge); met(bloc(retrait(E, .04), .03, .105, 0), email, badge);
  met(bloc(kc, .1, .125, .005), brun, K); met(bloc(kp, .1, .27, .04, null, 6), laque, K);
  // les billes : une seule géométrie répétée
  const pts = GEO.points.map(([x, y, r]) => { const [a, b] = Q([x, y]); return { a, b, r: r / 100 * 1.05, z: 0, v: 0, d: Math.hypot(a, b) }; });
  const billes = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 20, 12), laque, pts.length); billes.castShadow = true; billes.frustumCulled = false; badge.add(billes);
  const M = new THREE.Matrix4(), poseBilles = () => { pts.forEach((p, i) => { M.makeScale(p.r, p.r, p.r * .62); M.setPosition(p.a * (1 + p.z * .4), p.b * (1 + p.z * .4), .105 + p.z); billes.setMatrixAt(i, M); }); billes.instanceMatrix.needsUpdate = true; };
  poseBilles();

  let ry = 0, rx = 0, wy = 0, wx = 0, cy = 0, cx = 0, kz = 0, kv = 0, kt = 0, s = 1, vs = 0, st = 1, lx = -.35, lyy = .5, tlx = lx, tly = lyy;
  let raf = 0, last = 0, drag = null, hist = [], repos = performance.now(), dehors = 0;
  const sp = (p, v, but, r, z, dt) => { const k = (2 * Math.PI / r) ** 2, c = 4 * Math.PI * z / r; v += (-k * (p - but) - c * v) * dt; return [p + v * dt, v]; };
  const mou = (d, lim) => d * lim / (lim + Math.abs(d)); // résistance vers le haut et le bas
  function taille() { const n = box.clientWidth; if (!n) return; R.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); R.setSize(n, n, false); }
  function dessine() { badge.rotation.set(rx, ry, 0); badge.scale.setScalar(s); K.position.z = kz; K.rotation.set(kz * -.25, kz * .35, 0); lum.position.set(lx * 6, lyy * 6, 4.6); S.environmentRotation.set((lyy - .5) * .3, (lx + .35) * .4, 0); R.render(S, cam); }
  function lance() { if (!raf) { last = performance.now(); raf = requestAnimationFrame(pas); } }
  function pas(t) {
    let dt = Math.min(.05, (t - last) / 1000); last = t; const z = calme.matches ? 1 : 0, h = 1 / 240, elan = Math.abs(wy) > 7;
    for (; dt > 0; dt -= h) {
      const d = Math.min(h, dt);
      if (!drag) { if (elan) { wy *= Math.exp(-1.5 * d); ry += wy * d; cy = Math.round((ry + wy * .12) / (2 * Math.PI)) * 2 * Math.PI; } else [ry, wy] = sp(ry, wy, cy, .75, z || .62, d); [rx, wx] = sp(rx, wx, cx, .7, z || .6, d); }
      [s, vs] = sp(s, vs, st, .24, z || .55, d); [kz, kv] = sp(kz, kv, kt, .56, z || .5, d); if (kz < 0) { kz = 0; kv = Math.abs(kv) * .25; }
      for (const p of pts) { [p.z, p.v] = sp(p.z, p.v, 0, .55 + p.d * .22, .7, d); if (p.z < 0) { p.z = 0; p.v = Math.abs(p.v) * .3; } }
      const q = 1 - Math.exp(-7 * d); lx += (tlx - lx) * q; lyy += (tly - lyy) * q;
    }
    poseBilles(); dessine();
    const fini = !drag && Math.abs(ry - cy) < .002 && Math.abs(wy) < .01 && Math.abs(rx - cx) < .002 && Math.abs(wx) < .01 && Math.abs(s - st) < .001 && kz + Math.abs(kv) < .004 && pts.every(p => p.z + Math.abs(p.v) < .004) && Math.abs(tlx - lx) + Math.abs(tly - lyy) < .004;
    if (fini) { ry = cy = 0; wy = wx = 0; raf = 0; repos = t; return; }
    raf = requestAnimationFrame(pas);
  }
  const demonte = () => { if (calme.matches) return; kv = 11; pts.forEach(p => p.v = 7 + Math.random() * 7); vs = -1.6; lance(); };
  const versLum = e => { const r = box.getBoundingClientRect(); tlx = Math.max(-1, Math.min(1, (e.clientX - r.left) / r.width * 2 - 1)); tly = Math.max(-1, Math.min(1, 1 - (e.clientY - r.top) / r.height * 2)); };
  box.addEventListener("pointerdown", e => { if (e.button > 0) return; try { box.setPointerCapture(e.pointerId); } catch (_) {} const n = performance.now(); drag = { x: e.clientX, y: e.clientY, ry, rx, bouge: false }; hist = [{ t: n, ry, rx }]; wy = wx = 0; st = .95; versLum(e); lance(); });
  box.addEventListener("pointermove", e => {
    if (!drag) { if (e.pointerType === "mouse" && !calme.matches) { versLum(e); cy = Math.round(cy / (2 * Math.PI)) * 2 * Math.PI + tlx * .3; cx = -tly * .22; dehors = 0; lance(); } return; }
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y; if (!drag.bouge && Math.hypot(dx, dy) > 7) drag.bouge = true; if (!drag.bouge) return;
    versLum(e); const k = 2.6 / Math.max(120, box.clientWidth); ry = drag.ry + dx * k * 1.4; rx = mou(drag.rx + dy * k, 1.5);
    const n = performance.now(); hist.push({ t: n, ry, rx }); while (hist.length > 2 && n - hist[0].t > 90) hist.shift();
  });
  const lache = () => {
    if (!drag) return; const d = drag; drag = null; st = 1; cx = 0; tlx = -.35; tly = .5;
    if (!d.bouge) { cy = Math.round(ry / (2 * Math.PI)) * 2 * Math.PI; demonte(); }
    else { const a = hist[0], b = hist.at(-1), dt = (b.t - a.t) / 1000; if (dt > 0 && performance.now() - b.t < 80) { wy = Math.max(-26, Math.min(26, (b.ry - a.ry) / dt)); wx = (b.rx - a.rx) / dt * .4; } cy = Math.round((ry + wy * .12) / (2 * Math.PI)) * 2 * Math.PI; }
    lance();
  };
  box.addEventListener("pointerup", lache); box.addEventListener("pointercancel", lache);
  box.addEventListener("pointerleave", () => { if (drag) return; cy = Math.round(cy / (2 * Math.PI)) * 2 * Math.PI; cx = 0; tlx = -.35; tly = .5; lance(); });
  new ResizeObserver(() => { taille(); dessine(); }).observe(box);
  cv.addEventListener("webglcontextlost", e => { e.preventDefault(); box.classList.remove("pret"); }); cv.addEventListener("webglcontextrestored", () => { box.classList.add("pret"); dessine(); });
  // arrivée : un tour, puis le K se pose
  taille(); if (!calme.matches) { ry = -2.6; wy = 4; kz = .9; pts.forEach(p => p.z = .5 + Math.random() * .8); poseBilles(); }
  box.append(cv); dessine(); requestAnimationFrame(() => { box.classList.add("pret"); lance(); });
  // seul trop longtemps : la lumière passe dessus et il se balance un peu, pour montrer qu'il se touche
  setInterval(() => { if (drag || raf || calme.matches || document.hidden || !box.offsetParent || performance.now() - repos < 5200) return; wy = (Math.random() < .5 ? -1 : 1) * 2.6; wx = .8; tlx = .8; setTimeout(() => { tlx = -.35; lance(); }, 900); lance(); }, 1000);
  return { demonte };
}
