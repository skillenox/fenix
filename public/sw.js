/* Fénix · service worker mínimo: la app abre aunque no haya red.
   Páginas: primero la red y, si falla, la última copia. Archivos con hash de /assets: de la caché.
   La API nunca se guarda: los datos de salud siempre son los del servidor. */
const CACHE = "fenix-v1";
self.addEventListener("install", (e) => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then((c) => c.addAll(["/"]))); });
self.addEventListener("activate", (e) => e.waitUntil(
  caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener("fetch", (e) => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== "GET" || u.origin !== location.origin || u.pathname.startsWith("/api/") || u.pathname === "/puente.html") return;
  if (r.mode === "navigate") {
    e.respondWith(fetch(r).then((res) => { caches.open(CACHE).then((c) => c.put("/", res.clone())); return res; })
      .catch(() => caches.match("/")));
    return;
  }
  e.respondWith(caches.match(r).then((hit) => hit || fetch(r).then((res) => {
    if (res.ok && (u.pathname.startsWith("/assets/") || u.pathname.startsWith("/sprites/"))) { const copia = res.clone(); caches.open(CACHE).then((c) => c.put(r, copia)); }
    return res;
  })));
});
