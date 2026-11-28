// Service worker do site: não guarda cópia das páginas (sempre busca a versão nova).
// Só quando a internet cai, mostra a página offline com o jogo da Mimosa.
const OFF = "/vitalagroenegocios/offline.html", CACHE = "vital-offline-v2";
self.addEventListener("install", (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.add(OFF)).catch(() => {})); self.skipWaiting(); });
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET" || e.request.mode !== "navigate") return;
  e.respondWith(fetch(e.request).catch(async () => (await caches.match(OFF)) || new Response("Sem internet", { headers: { "Content-Type": "text/plain; charset=utf-8" } })));
});
