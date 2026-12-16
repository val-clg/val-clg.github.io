// Défilement doux sur ordinateur avec Lenis (molette et pavé tactile).
// Sur téléphone, on garde le défilement natif : il est déjà fluide au doigt, et le fil « Pour toi »
// repose sur le scroll-snap du navigateur, que Lenis ne gère pas. Le fil n'est donc jamais confié à Lenis.
import Lenis from "https://cdn.jsdelivr.net/npm/lenis@1.3.30/+esm";

const desk = matchMedia("(min-width:1024px) and (min-height:560px) and (pointer:fine)");
const SEL = ".page,.activity";
const inst = new Map();

function attach(el) {
  if (inst.has(el)) return;
  // wrapper = content = la page elle-même : chaque page garde sa propre barre de défilement
  const l = new Lenis({ wrapper: el, content: el, autoRaf: false, lerp: 0.12, wheelMultiplier: 0.9, allowNestedScroll: true, anchors: true });
  inst.set(el, l);
  // la page peut avoir été mesurée cachée, ou son contenu a changé (clips chargés, images) :
  // on remesure au début de chaque geste de molette, avant que Lenis ne le traite
  el.addEventListener("wheel", () => { if (!l.isScrolling) l.resize(); }, { capture: true, passive: true });
}
function detachAll() { inst.forEach(l => l.destroy()); inst.clear(); }
function setup() { if (desk.matches) document.querySelectorAll(SEL).forEach(attach); else detachAll(); }

// une seule boucle d'animation pour toutes les pages
function raf(t) { inst.forEach(l => l.raf(t)); requestAnimationFrame(raf); }
requestAnimationFrame(raf);

setup();
desk.addEventListener("change", setup);
// les pages créées plus tard (QG, lobbies…) sont prises en compte au fil de l'eau
let queued = false;
new MutationObserver(() => { if (!desk.matches || queued) return; queued = true; requestAnimationFrame(() => { queued = false; document.querySelectorAll(SEL).forEach(attach); }); })
  .observe(document.querySelector(".app") || document.body, { childList: true, subtree: true });

// à chaque changement d'écran : on arrête l'élan en cours, pour que la page arrive là où l'appli l'a placée
window.smoothScroll = { reset() { inst.forEach(l => l.reset ? l.reset() : l.scrollTo(l.targetScroll, { immediate: true })); } };
