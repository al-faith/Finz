const CACHE_NAME = 'finz-shell-v11';
const APP_SHELL = [
  '/',
  '/manifest.webmanifest?v=4',
  '/icons/finz-icon.svg?v=3',
  '/icons/finz-192.png?v=3',
  '/icons/finz-512.png?v=3',
  '/icons/finz-maskable-512.png?v=3',
  '/icons/sen-logo.png?v=1',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL)).catch(() => undefined));
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;

  // Cache-first for Vite hashed immutable bundles & versioned icons (0ms cold start).
  if (url.pathname.startsWith('/assets/') || (url.pathname.startsWith('/icons/') && url.search.includes('v='))) {
    event.respondWith(
      caches.match(event.request).then((cached) => {
        if (cached) return cached;
        return fetch(event.request).then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy)).catch(() => undefined);
          }
          return response;
        });
      }),
    );
    return;
  }

  // Stale-while-revalidate for app navigation & manifest so Android drops the splash screen instantly.
  if (event.request.mode === 'navigate' || url.pathname === '/manifest.webmanifest') {
    const cacheKey = event.request.mode === 'navigate' ? '/' : event.request;
    event.respondWith(
      caches.match(cacheKey).then((cached) => {
        const networkFetch = fetch(event.request)
          .then((response) => {
            if (response.ok) {
              const copy = response.clone();
              caches.open(CACHE_NAME).then((cache) => cache.put(cacheKey, copy)).catch(() => undefined);
            }
            return response;
          })
          .catch(() => cached ?? Response.error());

        return cached ?? networkFetch;
      }),
    );
    return;
  }

  event.respondWith(
    fetch(event.request)
      .then((response) => {
        if (response.ok) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy)).catch(() => undefined);
        }
        return response;
      })
      .catch(async () => (await caches.match(event.request)) ?? Response.error()),
  );
});
