// Keeps the gallery usable without a connection: fresh when online, last saved copy otherwise.
const PAGES = "pages-42e96df86b", PHOTOS = "photos";

self.addEventListener("install", e => e.waitUntil(
  caches.open(PAGES).then(c => c.addAll(["./", "style.css", "app.js", "data.json"].map(u => new Request(u, { cache: "reload" }))))
    .then(() => self.skipWaiting())));

self.addEventListener("activate", e => e.waitUntil(
  caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith("pages-") && k !== PAGES).map(k => caches.delete(k))))
    .then(() => self.clients.claim())));

self.addEventListener("fetch", e => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;
  if (url.pathname.includes("/img/")) {  // named by content, so a saved one never goes stale
    e.respondWith(caches.open(PHOTOS).then(async c => {
      const hit = await c.match(e.request);
      if (hit) return hit;
      const r = await fetch(e.request);
      if (r.ok) c.put(e.request, r.clone());
      return r;
    }));
    return;
  }
  e.respondWith(caches.open(PAGES).then(async c => {
    try {
      // GitHub lets browsers reuse files for 10 minutes; "no-cache" always asks whether there is a newer one
      const r = await fetch(url.href, { cache: "no-cache", signal: AbortSignal.timeout(5000) });
      if (r.ok) c.put(e.request, r.clone());
      return r;
    } catch (err) {
      return (await c.match(e.request, { ignoreSearch: true })) || Response.error();
    }
  }));
});
