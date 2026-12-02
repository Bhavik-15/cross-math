/* Offline support. When online, the newest game is always fetched first;
   the saved copy is used only if the network fails or is very slow. */
const PREFIX = 'crossmath-'; // other sites on the same address keep their own caches
const CACHE = PREFIX + 'v3';
const FILES = [
  './',
  'spider.html',
  'manifest.webmanifest',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/maskable-512.png',
  'icons/apple-touch-icon.png',
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE)
      .then(cache => cache.addAll(FILES.map(url => new Request(url, { cache: 'reload' }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k.startsWith(PREFIX) && k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

/* The game page is stored once, whatever address or shared link opened it. */
const home = new URL('./', self.location).pathname;
const isGame = url => url.pathname === home || url.pathname === home + 'index.html';

self.addEventListener('fetch', event => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin || !url.pathname.startsWith(home)) return;
  const page = request.mode === 'navigate';
  const spider = url.pathname === home + 'spider.html';
  if (page && !isGame(url) && !spider) return;
  const key = spider ? 'spider.html' : page ? './' : request;

  const fresh = fetch(request.url, { cache: 'no-cache' }).then(async response => {
    if (!response.ok) throw new Error('bad response ' + response.status);
    const cache = await caches.open(CACHE);
    await cache.put(key, response.clone());
    return response;
  });
  event.waitUntil(fresh.catch(() => {}));

  event.respondWith((async () => {
    const saved = await caches.match(key, { cacheName: CACHE });
    if (!saved) return fresh.catch(() => fetch(request));
    const slow = new Promise(resolve => setTimeout(resolve, 3500, saved));
    return Promise.race([fresh, slow]).catch(() => saved);
  })());
});
