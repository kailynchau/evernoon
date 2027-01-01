// Evernoon: keeps a copy of the game on the device so it also starts offline.
// Online, files are always checked with the server first, so updates arrive at once.
'use strict';
const CACHE = 'evernoon-v1';
const FILES = ['./', 'css/game.css', 'manifest.webmanifest', 'fonts/marcellus.woff2', 'fonts/nunito.woff2', 'vendor/three.min.js', 'icons/icon-192.png', 'icons/icon-512.png',
  ...['util', 'world', 'gfx', 'towns', 'chars', 'audio', 'game', 'story', 'ui', 'main', 'app'].map(n => `js/${n}.js`)];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('evernoon-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const q = e.request; if (q.method !== 'GET' || new URL(q.url).origin !== location.origin) return;
  const page = q.mode === 'navigate';
  e.respondWith((async () => {
    const c = await caches.open(CACHE), kept = () => c.match(page ? './' : q, { ignoreSearch: true });
    try {
      const r = await Promise.race([page ? fetch(q) : fetch(q, { cache: 'no-cache' }), new Promise((_, no) => setTimeout(no, 6000, new Error('slow')))]);
      if (r.ok && !r.redirected) c.put(page ? './' : q, r.clone());
      return r.status >= 500 ? (await kept()) || r : r;
    } catch (err) { return (await kept()) || fetch(q); }
  })());
});
