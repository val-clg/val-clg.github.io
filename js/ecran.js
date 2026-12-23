/* Klutchy ouvert dans le cadre d'un autre site : rien ne s'affiche (un site piégé pourrait faire toucher un bouton à ton insu). */
if (window.top !== window.self) { try { window.top.location.hostname.length; } catch (e) { document.documentElement.style.display = "none"; } }

/* Hauteur de l'appli installée sur iPhone.
   Au relancement ou au retour depuis l'arrière-plan, iOS se trompe parfois sur la hauteur de l'écran
   (innerHeight, 100dvh et position:fixed se trompent ensemble) : tout ce qui est calé en bas remontait.
   En appli installée, l'appli occupe tout l'écran physique : on cale donc la hauteur sur screen,
   qui ne change jamais, et on recale à chaque retour dans l'appli. Voir css/finitions.css (.ios-pwa). */
(function () {
  const R = document.documentElement;
  const pwa = navigator.standalone === true || matchMedia("(display-mode: standalone)").matches;
  if (!pwa || !/iPhone|iPod/.test(navigator.userAgent)) return;
  R.classList.add("ios-pwa");
  function fit() {
    const land = matchMedia("(orientation: landscape)").matches;
    const h = land ? Math.min(screen.width, screen.height) : Math.max(screen.width, screen.height);
    R.style.setProperty("--app-h", h + "px");
    if (scrollY || document.scrollingElement?.scrollTop) scrollTo(0, 0); // la page elle-même ne défile jamais
  }
  const later = () => { fit(); setTimeout(fit, 300); setTimeout(fit, 900); };
  fit();
  addEventListener("resize", fit);
  addEventListener("orientationchange", later);
  addEventListener("pageshow", later);
  addEventListener("focus", later);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) later(); });
})();
