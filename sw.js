// Cache dell'app per usarla offline. Cambia VERSIONE a ogni rilascio (e il ?v= in index.html).
const VERSIONE = "palestra-1.27.1";
const FILE = ["./", "index.html", "style.css", "plan.js", "app.js", "manifest.webmanifest", "icons/icon-192.png", "icons/icon-512.png"];
self.addEventListener("install", (e) => { e.waitUntil(caches.open(VERSIONE).then((c) => c.addAll(FILE))); self.skipWaiting(); });
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => x !== VERSIONE).map((x) => caches.delete(x)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return; // GitHub API: sempre rete
  // Prima la rete (così gli aggiornamenti arrivano subito), se manca la rete la copia in cache.
  e.respondWith(fetch(e.request, { cache: "no-cache" }).then((r) => { if (r.ok && r.type === "basic") { const c = r.clone(); caches.open(VERSIONE).then((x) => x.put(e.request, c)); } return r; })
    .catch(() => caches.match(e.request, { ignoreSearch: true })));
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((l) => (l.length ? l[0].focus() : self.clients.openWindow("./"))));
});
