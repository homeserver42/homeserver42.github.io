// Opens instantly from the saved copy, also offline. Each publish changes VERSION, so the browser installs
// the new copy in the background and the page then reloads (app.js).
const VERSION = "03fd51b06f", PAGES = "pages-" + VERSION, PHOTOS = "photos";
const FILES = ["./", "style.css", "app.js", "data.json"];

self.addEventListener("install", e => e.waitUntil(
  caches.open(PAGES).then(c => Promise.all(FILES.map(async u => {
    // "?v=" so GitHub's servers, which keep files for 10 minutes, can't answer with an older copy
    const r = await fetch(new URL(u, location.href).href + "?v=" + VERSION, { cache: "reload" });
    if (!r.ok) throw new Error(u + ": " + r.status);
    await c.put(u, r);
  }))).then(() => self.skipWaiting())));

self.addEventListener("activate", e => e.waitUntil(
  caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith("pages-") && k !== PAGES).map(k => caches.delete(k))))
    .then(() => self.clients.claim())));

self.addEventListener("fetch", e => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;
  const photo = url.pathname.includes("/img/");  // named by content, so a saved one never goes stale
  const key = photo ? e.request : url.origin + url.pathname;
  e.respondWith(caches.open(photo ? PHOTOS : PAGES).then(async c => {
    const saved = await c.match(key) || (e.request.mode === "navigate" && await c.match("./"));
    if (saved) return saved;
    const r = await fetch(e.request);
    if (r.ok && photo) c.put(key, r.clone());
    return r;
  }));
});
