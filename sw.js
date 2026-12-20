// Service worker: lets Klutchy open like an installed app and work offline.
// Bump VERSION whenever app files change so installed copies update.
const VERSION = "klutchy-v94";
const IMG = "klutchy-images"; // gardé d'une version à l'autre
const SHELL = [
  "./", "index.html", "css/app.css", "css/arene.css", "css/finitions.css", "css/social.css", "css/killfeed.css", "css/recompenses.css", "css/objets.css", "css/recadrage.css", "js/ecran.js", "js/ecusson-tour.js", "assets/brand/ecusson-tour-0.webp?v=2", "js/config.js", "js/app.js", "js/social.js", "js/quests.js", "js/recompenses.js", "js/moderation.js", "js/permissions.js", "js/rewards.js", "js/objets.js", "js/editor.js", "js/desktop.js", "js/cloud.js", "js/compress.js", "js/fx3d.js", "js/smooth.js", "manifest.webmanifest",
  "assets/icons/klutchy-192.png?v=6", "assets/icons/klutchy-512.png?v=6", "assets/icons/klutchy-180.png?v=6", "assets/icons/klutchy-32.png?v=6",
  "assets/brand/lockup-blanc.png?v=4", "assets/brand/k-chrome.png?v=4", "assets/intro-logo.jpg?v=4", "assets/ecusson-ouverture.jpg?v=1",
];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION && k !== IMG && k !== "klutchy-partage").map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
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
    // app files: network first so updates show up, cache as offline fallback
    e.respondWith(fetch(req).then(res => { if (res.ok) { const copy = res.clone(); caches.open(VERSION).then(c => c.put(req, copy)); } return res; })
      .catch(() => caches.match(req).then(r => r || caches.match("index.html"))));
  } else if (/\/storage\/v1\/object\/public\/images\//.test(url.pathname) || /^\/(posters|images)\/[0-9a-f-]{36}\//.test(url.pathname)) { // couvertures et photos sur R2 aussi
    // couvertures des clips et avatars : chaque fichier a un nom unique, on les garde pour les revoir hors connexion
    e.respondWith(caches.open(IMG).then(c => c.match(req.url).then(r => r || fetch(req.url, { mode: "cors", credentials: "omit" }).catch(() => fetch(req)).then(res => {
      if (res.ok) { c.put(req.url, res.clone()); c.keys().then(k => k.length > 150 && Promise.all(k.slice(0, k.length - 150).map(x => c.delete(x)))); }
      return res;
    }))));
  } else if (/fonts\.(googleapis|gstatic)\.com|cdn\.jsdelivr\.net/.test(url.host)) {
    // fonts and Three.js: cache first, they never change at a pinned version
    e.respondWith(caches.match(req).then(r => r || fetch(req).then(res => { const copy = res.clone(); caches.open(VERSION).then(c => c.put(req, copy)); return res; })));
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
