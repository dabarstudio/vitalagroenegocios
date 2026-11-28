// Service worker mínimo: permite instalar o quadro como app. Não guarda cópia das páginas (sempre busca a versão nova).
const OFF = "/vitalagroenegocios/offline.html", CACHE = "vital-offline-v5";
self.addEventListener("install", (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.add(OFF)).catch(() => {})); self.skipWaiting(); });
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET" || e.request.mode !== "navigate") return;
  e.respondWith(fetch(e.request).catch(async () => (await caches.match(OFF)) || new Response("Sem internet. Tente de novo em instantes.", { headers: { "Content-Type": "text/plain; charset=utf-8" } })));
});
self.addEventListener("push", (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { body: e.data ? e.data.text() : "" }; }
  e.waitUntil(self.registration.showNotification(d.title || "Quadro · Vital", { body: d.body || "", tag: d.tag, renotify: true, icon: "icon-192.png", badge: "icon-192.png", data: { url: d.url || "./" } }));
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || "./";
  e.waitUntil((async () => {
    const cs = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const c of cs) { if (c.url.includes("/quadro/")) { await c.focus(); c.postMessage({ abrir: url }); return; } }
    await self.clients.openWindow(url);
  })());
});
