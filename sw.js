// Service worker: lets Klutchy open like an installed app and work offline.
// Bump VERSION whenever app files change so installed copies update.
const VERSION = "klutchy-v113";
const IMG = "klutchy-images"; // gardé d'une version à l'autre
const SHELL = [
  "./", "index.html", "css/app.css", "css/arene.css", "css/finitions.css", "css/social.css", "css/killfeed.css", "css/recompenses.css", "css/objets.css", "css/recadrage.css", "css/rangs.css", "css/pass.css", "css/gestes.css", "css/cosmetiques3d.css", "css/createur.css", "css/mouvement.css", "css/defi.css", "css/epure.css", "js/defi.js", "js/rangs.js", "assets/fx/hype.webp?v=1", "assets/ranks/rang_commun.webp?v=1", "assets/ranks/rang_rare.webp?v=1", "assets/ranks/rang_epique.webp?v=1", "assets/ranks/rang_legendaire.webp?v=1", "js/bonus.js", "js/cosmetiques3d.js", "js/createur.js", "js/pass.js", "js/mouvement.js", "js/ecusson3d.js", "js/ecran.js", "js/ecusson-tour.js", "assets/brand/ecusson-tour-0.webp?v=2", "assets/games.json", "js/ouverture.js", "js/config.js", "js/app.js", "js/social.js", "js/quests.js", "js/recompenses.js", "js/moderation.js", "js/permissions.js", "js/rewards.js", "js/objets.js", "js/editor.js", "js/desktop.js", "js/cloud.js", "js/compress.js", "js/export.js", "js/fx3d.js", "js/smooth.js", "manifest.webmanifest",
  "assets/fx/coeur.webp?v=1", "assets/fx/objectifs.webp?v=1", "assets/fx/ecusson.webp?v=1", "assets/fx/nitro_rare.webp?v=1", "assets/fx/nitro_epique.webp?v=1", "assets/fx/nitro_legendaire.webp?v=1",
  "assets/icons/klutchy-192.png?v=6", "assets/icons/klutchy-512.png?v=6", "assets/icons/klutchy-180.png?v=6", "assets/icons/klutchy-32.png?v=6",
  "assets/brand/lockup-blanc.png?v=4", "assets/brand/k-chrome.png?v=4", "assets/intro-logo.jpg?v=4", "assets/ouverture-creux.webp?v=1", "assets/ouverture-k.webp?v=1", "assets/ouverture-complet.webp?v=1",
];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: "reload" })))).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION && k !== IMG && k !== "klutchy-partage").map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
/* Fichiers de l'appli : servis depuis le cache de leur version, donc l'ouverture est immédiate et tous les fichiers vont ensemble.
   Derrière, chacun est vérifié auprès du site et rangé pour la prochaine ouverture : une version oubliée ne reste pas bloquée.
   En local, toujours le réseau d'abord, pour voir ses modifications. */
const LOCAL = /^(localhost|127\.0\.0\.1)$/.test(self.location.hostname);
const put = (req, res) => { if (res.ok) { const copy = res.clone(); caches.open(VERSION).then(c => c.put(req, copy)); } return res; };
const fresh = req => fetch(req).then(res => put(req, res)).catch(() => caches.match(req).then(r => r || caches.match("index.html")));
async function shell(e, req) {
  const url = new URL(req.url), home = req.mode === "navigate" && url.pathname === new URL("./", self.registration.scope).pathname;
  const c = await caches.open(VERSION), key = home ? "index.html" : req, hit = await c.match(key);
  if (!hit) return fresh(req);
  e.waitUntil(fetch(home ? "index.html" : req.url, { cache: "no-cache" }).then(res => res.ok && c.put(key, res)).catch(() => {}));
  return hit;
}
self.addEventListener("fetch", e => {
  const req = e.request;
  // « Partager › Klutchy » depuis une autre appli (Android, appli installée) : on garde la vidéo, puis on ouvre Publier
  if (req.method === "POST" && new URL(req.url).pathname.endsWith("/partage")) {
    e.respondWith((async () => {
      try {
        const f = (await req.formData()).get("video");
        if (f && f.size) await (await caches.open("klutchy-partage")).put("partage-video", new Response(f, { headers: { "content-type": f.type || "video/mp4", "x-name": encodeURIComponent(f.name || "clip.mp4") } }));
      } catch (err) {}
      return Response.redirect(new URL("./?partage=1", self.registration?.scope || self.location.href).href, 303);
    })());
    return;
  }
  if (req.method !== "GET" || req.headers.has("range") || /\.mp4($|\?)/.test(req.url)) return; // let video streaming go straight to the network
  const url = new URL(req.url);
  if (url.origin === location.origin) {
    e.respondWith(LOCAL ? fresh(req) : shell(e, req));
  } else if (/\/storage\/v1\/object\/public\/images\//.test(url.pathname) || /^\/(posters|images)\/[0-9a-f-]{36}\//.test(url.pathname)) { // couvertures et photos sur R2 aussi
    // couvertures des clips et avatars : chaque fichier a un nom unique, on les garde pour les revoir hors connexion
    e.respondWith(caches.open(IMG).then(c => c.match(req.url).then(r => r || fetch(req.url, { mode: "cors", credentials: "omit" }).catch(() => fetch(req)).then(res => {
      if (res.ok) { c.put(req.url, res.clone()); c.keys().then(k => k.length > 150 && Promise.all(k.slice(0, k.length - 150).map(x => c.delete(x)))); }
      return res;
    }))));
  } else if (/fonts\.(googleapis|gstatic)\.com|cdn\.jsdelivr\.net/.test(url.host)) {
    // polices et bibliothèques : le cache d'abord, une version épinglée ne change jamais.
    // Une copie « opaque » (gardée avant les empreintes d'intégrité) ne peut pas servir à une demande vérifiée : on la redemande.
    e.respondWith(caches.match(req).then(r => r && !(r.type === "opaque" && req.mode === "cors") ? r : fetch(req).then(res => { if (res.ok || res.type === "opaque") { const copy = res.clone(); caches.open(VERSION).then(c => c.put(req, copy)); } return res; })));
  }
});

/* ---- notifications push : afficher, puis ouvrir le bon écran au toucher ---- */
self.addEventListener("push", e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (x) { d = { body: e.data ? e.data.text() : "" }; }
  e.waitUntil(Promise.all([
    self.registration.showNotification(d.title || "Klutchy", {
      body: d.body || "", icon: d.icon || "assets/icons/klutchy-192.png?v=6", badge: "assets/brand/k-chrome.png?v=4",
      tag: d.tag || undefined, renotify: !!d.tag, data: { go: d.go || "activity" },
    }),
    self.navigator.setAppBadge ? self.navigator.setAppBadge().catch(() => {}) : null,
  ]));
});
self.addEventListener("notificationclick", e => {
  e.notification.close();
  const go = (e.notification.data && e.notification.data.go) || "activity";
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(list => {
    const c = list.find(w => w.url.startsWith(self.registration.scope));
    if (c) { c.postMessage({ type: "go", go }); return c.focus(); }
    return self.clients.openWindow("./?web=1&go=" + encodeURIComponent(go));
  }));
});
