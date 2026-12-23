// PWA: app disponibile offline. Cambia VERSIONE quando pubblichi modifiche.
const VERSIONE = 'v1';
const FILE = ['./','index.html','style.css','app.js','parser.js','lettori.js','db.js','ics.js','manifest.webmanifest','icons/192.png','icons/512.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(VERSIONE).then(c => c.addAll(FILE)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys()
  .then(k => Promise.all(k.filter(n => n !== VERSIONE).map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith('http')) return;
  const libreria = e.request.url.includes('cdn.jsdelivr.net');
  e.respondWith((async () => {
    const cache = await caches.open(VERSIONE);
    const salvata = await cache.match(e.request);
    if (libreria && salvata) return salvata;          // librerie: prima la cache
    try {
      const r = await fetch(e.request);               // app: prima la rete
      if (r.ok || r.type === 'opaque') cache.put(e.request, r.clone());
      return r;
    } catch (err) {
      if (salvata) return salvata;
      throw err;
    }
  })());
});
