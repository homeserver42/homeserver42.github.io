// Keeps the gallery usable without a connection: fresh when online, last saved copy otherwise.
const PAGES = "pages-fe626afce5", PHOTOS = "photos";
let slow = 0;  // when the connection last took too long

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
  const key = url.origin + url.pathname;
  e.respondWith(caches.open(PAGES).then(async c => {
    const saved = await c.match(key) || (e.request.mode === "navigate" && await c.match("./"));
    // GitHub lets browsers reuse files for 10 minutes; "no-cache" always asks whether there is a newer one
    const fresh = fetch(url.href, { cache: "no-cache" }).then(async r => {
      if (r.ok) await c.put(key, r.clone());  // also waits until all of it has arrived
      return r;
    });
    if (!saved) return fresh;
    let answered = false;
    e.waitUntil(fresh.catch(() => {}).then(() => { answered = true; }));
    return Promise.race([  // on a bad connection, don't wait for it
      fresh.then(r => r.ok ? r : saved, () => saved),
      new Promise(done => setTimeout(() => {
        if (!answered) slow = Date.now();
        done(saved);
      }, Date.now() - slow < 10000 ? 0 : 2000)),  // wait once, not again for each file of the page
    ]);
  }));
});
