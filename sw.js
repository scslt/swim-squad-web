// Keeps the app working offline. Built by web/tools/build.mjs, which fills in the version and the file list.
//
// Several copies of the app can live on one site (the app at the root, a preview in /next/, an old version in /v1/),
// and they share the site's caches. So each copy names its cache after its own folder and only ever deletes its own
// old caches: a preview must never wipe the live app's offline copy.
const VERSION = "011a40f230da";
const SHELL = ["./","./app.css","./calendar.html","./calendar.js","./core/contract.js","./core/engine-host.js","./core/engine.js","./core/github.js","./core/ics.js","./core/logic.js","./data.js","./icons/apple-touch-icon.png","./icons/icon-192.png","./icons/icon-512.png","./icons/icon.svg","./index.html","./main.js","./manifest.webmanifest","./robots.txt","./router.js","./store.js","./tokens.css","./ui.js","./views/common.js","./views/meets.js","./views/panels.js","./views/setup.js","./views/times.js","./views/week.js"];
const SCOPE = new URL(self.registration.scope).pathname;          // e.g. /swim-squad-web/ or /swim-squad-web/next/
const PREFIX = "swim-squad:" + SCOPE + ":";
const CACHE = PREFIX + VERSION;
// The shell is fetched with cache: "reload", past the browser's HTTP cache (GitHub Pages keeps files 10 minutes),
// so a new version never stores the previous version's files under its name.
// Version 1 named its cache "swim-squad-<12 hex>". Only the copy that replaces it (the one at the site's root) clears it.
const LEGACY = /^swim-squad-[0-9a-f]{12}$/;
const isRoot = !/\/(next|v\d+)\/$/.test(SCOPE);

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: "reload" })))).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => (k.startsWith(PREFIX) && k !== CACHE) || (isRoot && LEGACY.test(k))).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin || !url.pathname.startsWith(SCOPE)) return;  // GitHub goes to the network
  if (url.pathname.endsWith("/version.json")) {                                  // always ask, so updates are noticed
    e.respondWith(fetch(e.request).catch(() => caches.open(CACHE).then((c) => c.match(e.request))));
    return;
  }
  e.respondWith(caches.open(CACHE).then((c) => c.match(e.request, { ignoreSearch: true })).then((hit) => hit || fetch(e.request)));
});
