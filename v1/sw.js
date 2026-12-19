// Keeps the app working offline. Built by web/tools/build.mjs, which fills in the version and the file list.
const VERSION = "bb4511ba8568";
const SHELL = ["./","./app.css","./app.js","./data.js","./engine-host.js","./engine.js","./icons/apple-touch-icon.png","./icons/icon-192.png","./icons/icon-512.png","./ics.js","./index.html","./logic.js","./manifest.webmanifest","./robots.txt"];
const CACHE = "swim-squad-v1-" + VERSION;

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith("swim-squad-v1-") && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;     // GitHub requests go straight to the network
  if (url.pathname.endsWith("/version.json")) {                                  // always ask, so updates are noticed
    e.respondWith(fetch(e.request).catch(() => caches.open(CACHE).then((c) => c.match(e.request))));
    return;
  }
  e.respondWith(caches.open(CACHE).then((c) => c.match(e.request, { ignoreSearch: true })).then((hit) => hit || fetch(e.request)));
});
