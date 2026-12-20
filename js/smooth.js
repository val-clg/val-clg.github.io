// Défilement doux sur ordinateur avec Lenis (molette et pavé tactile).
// Sur téléphone, on garde le défilement natif : il est déjà fluide au doigt (Lenis ne lisse pas le toucher
// par défaut, et son syncTouch est instable sur iPhone). Le fil « Pour toi » repose sur le scroll-snap du
// navigateur, que Lenis ne gère pas : il n'est jamais confié à Lenis.
// Les fils de discussion (#tbody, .hchat) restent natifs aussi : l'appli les recale en bas à chaque message,
// et un élan Lenis en cours les tirerait en arrière.
import Lenis from "https://cdn.jsdelivr.net/npm/lenis@1.3.30/+esm";

const desk = matchMedia("(min-width:1024px) and (min-height:560px) and (pointer:fine)");
// tout ce qui défile sur ordinateur : pages, Activité, fenêtres (feuilles), commentaires, conversations,
// colonnes latérales, liste des QG, formulaire de connexion, page d'installation, listes de choix
const SEL = ".page,.activity,.sheet,.cmlist,.convs,.side,.aside,.qg-rail,.auth .panel,.gate,.picklist,.upick";
const inst = new Map();

function attach(el) {
  if (inst.has(el) || el.closest("#feed,#tbody,.hchat")) return;
  // wrapper = content = l'élément lui-même : chacun garde sa propre barre de défilement
  const l = new Lenis({
    wrapper: el, content: el, autoRaf: false,
    lerp: 0.11, wheelMultiplier: 0.9,
    allowNestedScroll: true,               // une liste qui défile dans une page garde son propre défilement
    anchors: true,
    autoResize: true,
  });
  inst.set(el, l);
  // l'élément a pu être mesuré caché, ou son contenu a changé (clips chargés, images) :
  // on remesure au début de chaque geste de molette, avant que Lenis ne le traite
  el.addEventListener("wheel", () => { if (!l.isScrolling) l.resize(); }, { capture: true, passive: true });
  boucle();
}
function prune() { inst.forEach((l, el) => { if (!el.isConnected) { l.destroy(); inst.delete(el); } }); }
function detachAll() { inst.forEach(l => l.destroy()); inst.clear(); }
function setup() { if (desk.matches) document.querySelectorAll(SEL).forEach(attach); else detachAll(); }

// une seule boucle d'animation pour tous les éléments, et seulement s'il y en a (rien ne tourne sur téléphone)
let raf = 0;
function tick(t) {
  if (!inst.size) { raf = 0; return; }
  inst.forEach(l => l.raf(t));
  raf = requestAnimationFrame(tick);
}
function boucle() { if (!raf && inst.size) raf = requestAnimationFrame(tick); }

setup();
desk.addEventListener("change", setup);
// les éléments créés plus tard (QG, lobbies, fenêtres…) sont pris en compte au fil de l'eau
let queued = false;
new MutationObserver(() => {
  if (!desk.matches || queued) return;
  queued = true;
  requestAnimationFrame(() => { queued = false; prune(); document.querySelectorAll(SEL).forEach(attach); });
}).observe(document.body, { childList: true, subtree: true });

// à chaque changement d'écran : on arrête l'élan en cours, pour que la page arrive là où l'appli l'a placée
window.smoothScroll = { reset() { inst.forEach(l => l.reset ? l.reset() : l.scrollTo(l.targetScroll, { immediate: true })); } };
