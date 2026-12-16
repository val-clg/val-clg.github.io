// Écusson Klutchy en 3D : construction partagée par l'icône, le logo, les maquettes et l'animation.
// Badge en chrome violet, K en chrome blanc avec un liseré sombre, trame de billes irisées.
export const GEO = {"ecu": [[99.12536204646933, 32.283655940774544], [232.0, 32.283655940774544], [190.57029593108206, 186.90141646851933], [156.87463795353068, 213.47634405922545], [23.999999999999986, 213.47634405922545], [65.42970406891791, 58.858583531480676]], "k": [[84.10958500880918, 61.274486039726696], [116.14445226815131, 61.274486039726696], [102.93873409618371, 110.55889720794534], [162.96464287795902, 61.274486039726696], [207.32061292935583, 61.274486039726696], [136.35893151304788, 119.18366916238361], [174.30631749943683, 184.48551396027332], [129.95034744804005, 184.48551396027332], [97.98658978169587, 129.04055139602733], [83.13015683823232, 184.48551396027332], [51.095289578890196, 184.48551396027332]], "points": [[59.33413086267454, 196.56502650150338, 1.2178161893650103], [69.6017165227201, 196.56502650150338, 1.6114069730000897], [79.86930218276564, 196.56502650150338, 2.004997756635169], [101.14165298611752, 155.49468386132116, 1.1390980326379945], [103.52425453031373, 165.76226952136673, 1.6507660513635989], [95.63927041446436, 176.02985518141227, 1.7688432864541215], [98.02187195866055, 186.2974408414578, 2.2805113051797257], [90.13688784281119, 196.56502650150338, 2.3985885402702483], [105.9068560745099, 176.02985518141227, 2.162434070089201], [108.28945761870611, 186.2974408414578, 2.6741020888148053], [100.40447350285675, 196.56502650150338, 2.792179323905328], [116.17444173455546, 176.02985518141227, 2.55602485372428], [118.55704327875166, 186.2974408414578, 3.0676928724498844], [110.67205916290231, 196.56502650150338, 3.185770107540407], [120.93964482294787, 196.56502650150338, 3.5793608911754875], [153.21676076960608, 114.42434122113897, 1.453970659546058], [155.59936231380226, 124.69192688118451, 1.9656386782716624], [131.2072304829934, 196.56502650150338, 3.972951674810567], [171.369330545501, 104.1567555610934, 1.7294842080906134], [163.48434642965162, 114.42434122113897, 1.8475614431811387], [165.8669479738478, 124.69192688118451, 2.3592294619067418], [157.98196385799844, 134.95951254123008, 2.4773066969972657], [141.47481614303896, 196.56502650150338, 4.366542458445648], [179.25431466135035, 93.88916990104786, 1.6114069730000908], [181.63691620554653, 104.1567555610934, 2.123074991725694], [173.75193208969716, 114.42434122113897, 2.241152226816218], [176.13453363389334, 124.69192688118451, 2.7528202455418214], [168.24954951804403, 134.95951254123008, 2.870897480632345], [170.6321510622402, 145.22709820127562, 3.382565499357948], [197.40688443724525, 83.62158424100231, 1.8869205215446463], [189.5219003213959, 93.88916990104786, 2.0049977566351704], [191.90450186559212, 104.1567555610934, 2.5166657753607735], [184.0195177497427, 114.42434122113897, 2.6347430104512974], [186.40211929393894, 124.69192688118451, 3.1464110291769005], [178.51713517808957, 134.95951254123008, 3.264488264267424], [180.89973672228575, 145.22709820127562, 3.776156282993027], [173.0147526064364, 155.49468386132116, 3.894233518083552], [175.39735415063262, 165.76226952136673, 4.4059015368091545], [210.79425112474775, 52.818827260865646, 1.1390980326379945], [205.29186855309462, 73.35399858095676, 1.7688432864541215], [207.6744700972908, 83.62158424100231, 2.2805113051797257], [199.78948598144143, 93.88916990104786, 2.3985885402702496], [202.17208752563766, 104.1567555610934, 2.9102565589958527], [194.2871034097883, 114.42434122113897, 3.0283337940863766], [188.78472083813512, 134.95951254123008, 3.658079047902503], [183.28233826648193, 155.49468386132116, 4.287824301718631]], "k_contour": [[80.27295006891437, 56.274486039726696], [122.66057913235734, 56.274486039726696], [111.06570112900195, 97.95126432752383], [161.17498493603722, 56.274486039726696], [221.3558091664461, 56.274486039726696], [142.82550561620263, 120.36013956714969], [182.99477298786928, 189.48551396027332], [127.06145737162726, 189.48551396027332], [99.68916012012299, 142.00498891533894], [86.96679177812713, 189.48551396027332], [44.579162714684166, 189.48551396027332]]};

export function creerEcusson(THREE, renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);

  const faitStudio = (champ, champI, blanc = 1) => {
    const es = new THREE.Scene(); es.background = new THREE.Color(blanc < 1 ? "#5c1c9e" : "#05040a");
    const panel = (c, i, w, h, pos) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(i * blanc), side: THREE.DoubleSide })); m.position.set(...pos); m.lookAt(0, 0, 0); es.add(m); };
    panel("#ffffff", 10, 2.2, 10, [-6, 0.5, 3]);
    panel("#ffffff", 5, 1.0, 10, [6, -0.5, 2.5]);
    panel("#ffffff", 9, 10, 1.2, [0, 6, 2]);
    panel("#9146ff", 6, 12, 3.5, [0, -6, 1.5]);
    panel("#c9a8ff", 5, 3, 10, [5.5, 1, -1]);
    panel("#ffffff", 16, 2.6, 1.1, [-3, 3.8, 5.5]);
    panel("#b388ff", 6, 1.2, 4.5, [3.8, 1.5, 5.5]);
    panel("#6a2cff", 5, 4, 1.4, [0.5, -3.8, 5.5]);
    const bande = (c, i, w, h, pos, rz) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(c === champ ? i : i * Math.max(blanc, 0.8)), side: THREE.DoubleSide })); m.position.set(...pos); m.lookAt(0, 0, 0); m.rotateZ(rz); es.add(m); };
    bande(champ, champI, 9, 11, [-4.4, 3.3, 4.2], 0.6);
    bande("#0a0614", 1, 1.3, 12, [-4.6, 3.4, 4.0], 0.6);
    bande(blanc < 1 ? "#e9dcff" : "#ffffff", blanc < 1 ? 3.2 : 14, 0.5, 12, [-3.6, 2.6, 3.95], 0.6);
    bande("#ffffff", 8, 0.16, 12, [-5.7, 4.3, 3.95], 0.6);
    bande("#9146ff", 5, 0.8, 12, [-2.6, 1.9, 3.95], 0.6);
    const gc = document.createElement("canvas"); gc.width = 8; gc.height = 256; const gx = gc.getContext("2d"); const g = gx.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, "#ffffff"); g.addColorStop(0.4, "#d9c9ff"); g.addColorStop(0.47, "#9a74f0"); g.addColorStop(0.5, "#1c0d3a"); g.addColorStop(0.75, "#07050d"); g.addColorStop(1, "#5a2ad0");
    gx.fillStyle = g; gx.fillRect(0, 0, 8, 256); const gt = new THREE.CanvasTexture(gc); gt.colorSpace = THREE.SRGBColorSpace;
    const dome = new THREE.Mesh(new THREE.PlaneGeometry(16, 16), new THREE.MeshBasicMaterial({ map: gt, color: new THREE.Color(1.5 * blanc, 1.5 * blanc, 1.6 * blanc), side: THREE.DoubleSide }));
    dome.position.set(0, 0, 8); dome.lookAt(0, 0, 0); es.add(dome);
    return pmrem.fromScene(es, 0.012).texture;
  };
  const studio = faitStudio("#e4e4ea", 1.0);
  const studioSombre = faitStudio("#1a0638", 1.0, 0.4);

  const studioIrise = (() => {
    const es = new THREE.Scene(); es.background = new THREE.Color("#120626");
    const c = document.createElement("canvas"); c.width = 512; c.height = 8; const x = c.getContext("2d");
    const g = x.createLinearGradient(0, 0, 512, 0);
    ["#ff4fd8", "#9146ff", "#3fd0ff", "#5dffb0", "#ffe35a", "#ff7a3d", "#ff4fd8"].forEach((col, i, t) => g.addColorStop(i / (t.length - 1), col));
    x.fillStyle = g; x.fillRect(0, 0, 512, 8);
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    es.add(new THREE.Mesh(new THREE.CylinderGeometry(7, 7, 5, 64, 1, true), new THREE.MeshBasicMaterial({ map: tex, color: new THREE.Color(2.2, 2.2, 2.2), side: THREE.DoubleSide })));
    const haut = new THREE.Mesh(new THREE.PlaneGeometry(6, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 6, 6), side: THREE.DoubleSide }));
    haut.position.set(-2, 6, 3); haut.lookAt(0, 0, 0); es.add(haut);
    return pmrem.fromScene(es, 0.01).texture;
  })();

  const corps = new THREE.MeshPhysicalMaterial({ envMap: studioSombre, color: "#d2a6ff", metalness: 1, roughness: 0.035, clearcoat: 1, clearcoatRoughness: 0.015, iridescence: 0.15, iridescenceIOR: 1.35, iridescenceThicknessRange: [200, 750], envMapIntensity: 1.3 });
  corps.envMapRotation = new THREE.Euler(0.12, 0.34, 0);
  const miroir = new THREE.MeshPhysicalMaterial({ envMap: studio, color: "#ffffff", metalness: 1, roughness: 0.02, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 1.7 });
  miroir.envMapRotation = new THREE.Euler(0, 0, 0);
  const irise = new THREE.MeshPhysicalMaterial({ envMap: studioIrise, color: "#ffffff", metalness: 1, roughness: 0.03, clearcoat: 1, clearcoatRoughness: 0.02, iridescence: 1, iridescenceIOR: 2.4, iridescenceThicknessRange: [380, 1250], envMapIntensity: 1.9 });
  irise.envMapRotation = new THREE.Euler(0, 0, 0);
  const sombre = new THREE.MeshPhysicalMaterial({ color: "#07060a", metalness: 0, roughness: 0.55, envMap: studio, envMapIntensity: 0.12 });

  const P = ([x, y]) => new THREE.Vector2((x - 128) / 100, (128 - y) / 100);
  const forme = (pts) => new THREE.Shape(pts.map(P));
  const biseau = (depth, size, seg = 5) => ({ depth, bevelEnabled: true, bevelThickness: size, bevelSize: size * 0.85, bevelSegments: seg, curveSegments: 48 });

  const badge = new THREE.Group();
  const ecu = new THREE.Mesh(new THREE.ExtrudeGeometry(forme(GEO.ecu), biseau(0.16, 0.05)), corps);
  badge.add(ecu);
  const devant = 0.21;
  const kGroupe = new THREE.Group();
  const K = new THREE.Mesh(new THREE.ExtrudeGeometry(forme(GEO.k), biseau(0.1, 0.035)), miroir); K.position.z = devant - 0.02;
  const lis = new THREE.Mesh(new THREE.ExtrudeGeometry(forme(GEO.k_contour), { depth: 0.02, bevelEnabled: false }), sombre); lis.position.z = devant - 0.005;
  kGroupe.add(K, lis); badge.add(kGroupe);
  const bille = new THREE.SphereGeometry(1, 32, 16);
  const billes = [];
  for (const [x, y, r] of GEO.points) {
    const v = P([x, y]);
    const m = new THREE.Mesh(bille, irise);
    m.position.set(v.x, v.y, devant);
    m.userData.echelle = [r / 100 * 1.05, r / 100 * 1.05, r / 100 * 0.55];
    m.scale.set(...m.userData.echelle);
    badge.add(m); billes.push(m);
  }
  const box = new THREE.Box3().setFromObject(badge); const c = box.getCenter(new THREE.Vector3());
  badge.children.forEach((o) => o.position.sub(new THREE.Vector3(c.x, c.y, 0)));
  const pivot = new THREE.Group(); pivot.add(badge);
  // taille du badge à plat (unités 3D) pour cadrer
  const taille = box.getSize(new THREE.Vector3());
  return { pivot, badge, kGroupe, K, billes, corps, miroir, irise, taille };
}

// fond : le noir de l'appli avec un halo violet
export function fondHalo(THREE, w, h, cx, cy, r, force = 0.55) {
  const c = document.createElement("canvas"); c.width = w; c.height = h; const x = c.getContext("2d");
  x.fillStyle = "#0b0a0e"; x.fillRect(0, 0, w, h);
  const g = x.createRadialGradient(cx, cy, 0, cx, cy, r);
  g.addColorStop(0, `rgba(145,70,255,${force})`); g.addColorStop(0.45, `rgba(145,70,255,${force * 0.3})`); g.addColorStop(1, "rgba(145,70,255,0)");
  x.fillStyle = g; x.fillRect(0, 0, w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export function lumieres(THREE, scene) {
  const key = new THREE.DirectionalLight("#ffffff", 1.4); key.position.set(-3, 5, 5); scene.add(key);
  const rim = new THREE.DirectionalLight("#9146ff", 2.0); rim.position.set(4, -1, -3); scene.add(rim);
  return { key, rim };
}
