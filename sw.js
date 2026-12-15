// Service worker: lets Klutchy open like an installed app and work offline.
// Bump VERSION whenever app files change so installed copies update.
const VERSION = "klutchy-v52";
const SHELL = [
  "./", "index.html", "css/app.css", "js/config.js", "js/app.js", "js/social.js", "js/quests.js", "js/moderation.js", "js/permissions.js", "js/rewards.js", "js/editor.js", "js/desktop.js", "js/cloud.js", "js/compress.js", "js/fx3d.js", "manifest.webmanifest",
  "assets/icons/klutchy-192.png?v=3", "assets/icons/klutchy-512.png?v=3", "assets/icons/klutchy-180.png?v=3", "assets/icons/klutchy-32.png?v=3",
  "assets/i3d/i3d-bell.webp?v=1", "assets/i3d/i3d-chats.webp?v=1", "assets/i3d/i3d-compass.webp?v=1", "assets/i3d/i3d-home.webp?v=1", "assets/i3d/i3d-msg.webp?v=1", "assets/i3d/i3d-plus.webp?v=1", "assets/i3d/i3d-search.webp?v=1", "assets/i3d/i3d-swords.webp?v=1", "assets/i3d/i3d-target.webp?v=1", "assets/i3d/i3d-user.webp?v=1",
  "assets/brand/lockup-blanc.png?v=1", "assets/brand/k-chrome.png?v=1", "assets/intro-logo.jpg?v=1",
];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET" || req.headers.has("range") || /\.mp4($|\?)/.test(req.url)) return; // let video streaming go straight to the network
  const url = new URL(req.url);
  if (url.origin === location.origin) {
    // app files: network first so updates show up, cache as offline fallback
    e.respondWith(fetch(req).then(res => { if (res.ok) { const copy = res.clone(); caches.open(VERSION).then(c => c.put(req, copy)); } return res; })
      .catch(() => caches.match(req).then(r => r || caches.match("index.html"))));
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
      body: d.body || "", icon: d.icon || "assets/icons/klutchy-192.png?v=3", badge: "assets/brand/k-chrome.png?v=1",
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
