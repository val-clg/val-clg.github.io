/* Ouverture de Klutchy, à chaque lancement (1,2 s) : le K tombe dans l'écusson et s'encastre, puis l'écusson grandit et
   s'ouvre sur l'appli. Les trois images viennent de Blender (outils/ecusson-blender, mode --pieces).
   Tout le mouvement est en transform et opacity, lancé d'un coup : il reste fluide pendant que l'appli se charge derrière.
   Au tout premier lancement sur l'appareil, la vidéo de fabrication (assets/intro-logo.mp4) passe avant. Un toucher passe tout.
   Chargé avant app.js, sans rien lui demander. */
(function () {
  const sp = document.getElementById("splash"), v = document.getElementById("splashVid"), $1 = s => sp.querySelector(s);
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let first = false, again = false;
  try { first = localStorage.getItem("rsp.splashSeen") !== "1"; again = sessionStorage.getItem("rsp.splash") === "1"; localStorage.setItem("rsp.splashSeen", "1"); sessionStorage.setItem("rsp.splash", "1"); } catch (e) {}
  if (again) return sp.remove(); // simple rechargement pendant la même session
  const ecu = $1(".sp-ecu"), creux = $1(".sp-creux"), k = $1(".sp-k"), plein = $1(".sp-plein"), onde = $1(".sp-onde"), voile = $1(".sp-voile");
  const go = (el, frames, o) => el.animate(frames, { fill: "both", ...o });
  const CHOC = 400, OUVRE = 800, ATTENTE = 1500, DUREE = 420;
  let state = 0, timer = 0;

  function encastre() {
    if (state) return; state = 1; sp.classList.add("joue");
    const t0 = performance.now();
    // le K arrive d'au-dessus de l'écran, déjà opaque : noir sur noir, un fondu le rendait illisible
    const haut = innerHeight / 2 + ecu.offsetWidth * .75;
    go(k, [{ transform: `translateY(${-haut}px) rotate(-14deg) scale(2)` }, { transform: "none" }], { delay: 60, duration: CHOC - 60, easing: "cubic-bezier(.5,0,.85,.55)" }); k.style.opacity = 1;
    // au choc, l'image complète (vraies ombres du K posé) remplace les deux pièces, et tout l'écusson encaisse
    go(plein, [{ opacity: 0 }, { opacity: 1 }], { delay: CHOC, duration: 1 });
    go(k, [{ visibility: "visible" }, { visibility: "hidden" }], { delay: CHOC + 40, duration: 1 });
    go(ecu, [{ transform: "scale(.94)", easing: "cubic-bezier(.22,1,.36,1)" }, { transform: "scale(1)" }], { duration: 300 });
    ecu.animate([{ transform: "none" }, { transform: "translateY(3.5%) scale(.93)", offset: .22, easing: "cubic-bezier(.2,.8,.3,1)" }, { transform: "translateY(-1%) scale(1.025)", offset: .6, easing: "ease-in-out" }, { transform: "none" }], { delay: CHOC, duration: 340 });
    go(onde, [{ transform: "scale(1)", opacity: .9 }, { transform: "scale(1.5)", opacity: 0 }], { delay: CHOC, duration: 380, easing: "cubic-bezier(.16,.8,.3,1)", fill: "forwards" });
    // on s'ouvre sur un vrai clip s'il est prêt, sinon au plus tard 0,7 s après
    const wait = () => { const t = performance.now() - t0; if (t >= ATTENTE || (t >= OUVRE && document.querySelector("#feed .clip, #auth:not(.hidden)"))) return ouvre(); timer = setTimeout(wait, t < OUVRE ? OUVRE - t : 60); };
    wait();
  }
  function ouvre() {
    if (state === 2) return; state = 2; clearTimeout(timer); sp.classList.add("joue", "passe");
    const done = () => sp.remove();
    if (calm) { go(sp, [{ opacity: 1 }, { opacity: 0 }], { duration: 200 }).onfinish = done; return setTimeout(done, 400); }
    // le trou du voile a la forme de l'écusson : on l'agrandit jusqu'à ce qu'il dépasse les quatre coins de l'écran
    const u = ecu.offsetWidth || 270, S = 1.45 * Math.max(innerWidth / 2 / (.2 * u), innerHeight / 2 / (.3 * u)), o = { duration: DUREE, easing: "cubic-bezier(.65,0,.8,.35)" };
    [creux, k].forEach(e => e.remove()); plein.getAnimations().forEach(a => a.cancel()); plein.style.opacity = 1;
    go(plein, [{ opacity: 1 }, { opacity: 0 }], { duration: DUREE * .5, easing: "ease-in" });
    go($1(".sp-cadre"), [{ opacity: 1 }, { opacity: 1 }], { duration: 1 });
    go(ecu, [{ transform: "scale(1)" }, { transform: `scale(${S})` }], o);
    go(voile, [{ transform: "scale(1)" }, { transform: `scale(${S})` }], o).onfinish = done;
    setTimeout(done, DUREE + 400); // si l'appli passe en arrière-plan pendant le mouvement
  }
  sp.addEventListener("pointerdown", ouvre);

  if (calm) { sp.classList.add("joue"); plein.style.opacity = 1; v.remove(); return setTimeout(ouvre, 600); }
  // les images sont en cache après la première fois ; sinon on n'attend pas plus de 0,4 s
  const pret = () => Promise.race([Promise.all([creux, k, plein].map(i => i.decode().catch(() => {}))), new Promise(r => setTimeout(r, 400))]);
  if (!first) { v.remove(); return pret().then(encastre); }
  // premier lancement : la vidéo finit sur l'écusson terminé, on enchaîne sur l'ouverture
  const apres = () => { if (state) return; state = 1; clearTimeout(timer); sp.classList.add("joue"); plein.style.opacity = 1; go(v, [{ opacity: 1 }, { opacity: 0 }], { duration: 250 }).onfinish = () => v.remove(); timer = setTimeout(ouvre, 450); };
  timer = setTimeout(() => { v.remove(); encastre(); }, 1500); // vidéo pas prête (réseau lent, économie d'énergie)
  v.addEventListener("playing", () => { clearTimeout(timer); timer = setTimeout(apres, 4400); }, { once: true });
  v.addEventListener("ended", apres);
  v.addEventListener("error", () => { clearTimeout(timer); v.remove(); encastre(); });
  v.play()?.catch(() => {});
})();
