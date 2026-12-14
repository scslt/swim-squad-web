// Keeps the app working offline. Built by web/tools/build.mjs, which fills in the version and the file list.
const VERSION = "fff5b2eb0820";
const SHELL = ["./","./app.css","./app.js","./data.js","./engine-host.js","./engine.js","./icons/apple-touch-icon.png","./icons/icon-192.png","./icons/icon-512.png","./ics.js","./index.html","./logic.js","./manifest.webmanifest","./robots.txt"];
const CACHE = "swim-squad-" + VERSION;

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;     // GitHub requests go straight to the network
  if (url.pathname.endsWith("/version.json")) {                                  // always ask, so updates are noticed
    e.respondWith(fetch(e.request).catch(() => caches.match(e.request)));
    return;
  }
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then((hit) => hit || fetch(e.request)));
});
