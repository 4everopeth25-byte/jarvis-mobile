/* Service worker di Jarvis mobile: l'app funziona senza rete; riceve il file dal menu «Condividi». */
const CACHE = "jarvis-mobile-v3", CACHE_IMPORTA = "jarvis-mobile-importa";
const FILE = ["./", "index.html", "core.js", "archivio.js", "installa.js", "manifest.webmanifest",
  "icona-192.png", "icona-512.png", "icona-maskable-512.png"];
self.addEventListener("install", e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILE)).then(() => self.skipWaiting())); });
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith("jarvis-mobile-") && n !== CACHE && n !== CACHE_IMPORTA).map(n => caches.delete(n)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", e => {
  const u = new URL(e.request.url);
  if (e.request.method === "POST" && u.origin === location.origin && u.pathname.endsWith("/importa")) {
    e.respondWith((async () => {
      try {
        const dati = await e.request.formData(), f = dati.get("pacchetto");
        if (f && typeof f !== "string") { const c = await caches.open(CACHE_IMPORTA); await c.put("./pacchetto-condiviso", new Response(f)); }
      } catch (err) { /* l'app mostrerà che non è arrivato nulla */ }
      return Response.redirect("./?importa=1", 303);
    })());
    return;
  }
  if (e.request.method !== "GET" || u.origin !== location.origin) return;
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(r => r || fetch(e.request)));
});
