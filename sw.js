// Serves the app from cache (so it works offline) and refreshes the cache in
// the background, so a new deploy shows up the next time the app is opened.
const PREFIX = 'habits-';
const CACHE = PREFIX + 'v2';
const ASSETS = [
  './', 'style.css', 'app.js', 'logic.js', 'manifest.webmanifest',
  'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE)
      .then((c) => c.addAll(ASSETS.map((a) => new Request(a, { cache: 'no-cache' }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    // Only touch our own caches: other apps can share this origin.
    for (const k of await caches.keys()) {
      if (k.startsWith(PREFIX) && k !== CACHE) await caches.delete(k);
    }
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (e) => {
  const { request } = e;
  if (request.method !== 'GET' || !request.url.startsWith(self.registration.scope)) return;
  const key = request.mode === 'navigate' ? './' : request;
  const fresh = (async () => {
    const res = await fetch(request.url, { cache: 'no-cache' });
    if (res.ok) await (await caches.open(CACHE)).put(key, res.clone());
    return res;
  })();
  e.waitUntil(fresh.catch(() => {}));
  e.respondWith(caches.open(CACHE).then((c) => c.match(key)).then((hit) => hit || fresh));
});
