// Service worker mínimo: permite instalar a Área do cliente como app. Não guarda cópia das páginas (sempre busca a versão nova).
const OFF = "/vitalagroenegocios/offline.html", CACHE = "vital-offline-v4";
self.addEventListener("install", (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.add(OFF)).catch(() => {})); self.skipWaiting(); });
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET" || e.request.mode !== "navigate") return;
  e.respondWith(fetch(e.request).catch(async () => (await caches.match(OFF)) || new Response("Sem internet. Tente de novo em instantes.", { headers: { "Content-Type": "text/plain; charset=utf-8" } })));
});
