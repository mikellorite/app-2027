// Red primero y copia local si no hay conexión. Nunca toca las llamadas a api.github.com.
const CACHE = 'app-2027-v2';
const FILES = ['./', 'data.js?v=2', 'app.js?v=2', 'style.css?v=2', 'manifest.webmanifest', 'barlow-400.woff2', 'barlow-600.woff2', 'barlow-condensed-700i.woff2', 'icons/192.png'];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES))); });
self.addEventListener('activate', e => e.waitUntil((async () => {
  // El origen se comparte con otras páginas tuyas: solo se borran las cachés de esta app
  for (const k of await caches.keys()) if (k.startsWith('app-2027-') && k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    try { const r = await fetch(e.request, { cache: 'no-cache' }); if (r.ok) c.put(e.request, r.clone()); return r; }
    catch (err) { const hit = await c.match(e.request, { ignoreSearch: true }); if (hit) return hit; throw err; }
  })());
});
