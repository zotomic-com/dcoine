// Dcoine PWA service worker.
// Keeps the app shell available for offline launch and satisfies Chromium's
// installability requirements without caching API responses or auth calls.

const CACHE_PREFIX = 'dcoine-pwa-';
const CACHE_NAME = `${CACHE_PREFIX}shell-v1`;
const APP_SHELL = [
  '/',
  '/index.html',
  '/manifest.json',
  '/logo.png',
  '/favicon.png',
  '/apple-touch-icon.png',
  '/pwa-any-192x192.png',
  '/pwa-any-512x512.png',
  '/pwa-maskable-192x192.png',
  '/pwa-maskable-512x512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      await Promise.all(
        APP_SHELL.map((url) =>
          cache.add(url).catch(() => {
            // A missing optional asset must not block the worker install.
          })
        )
      );
      await self.skipWaiting();
    })()
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      );
      await self.clients.claim();
    })()
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

function isCacheableAsset(url) {
  return (
    url.pathname.startsWith('/assets/') ||
    /\.(?:png|jpe?g|svg|ico|webp|woff2?)$/i.test(url.pathname)
  );
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  // Never cache the workers themselves or dynamic API routes (manifest, email
  // logo redirect, serverless endpoints).
  if (url.pathname === '/pwa-sw.js' || url.pathname === '/sw.js') return;
  if (url.pathname.startsWith('/api/')) return;

  if (request.mode === 'navigate') {
    event.respondWith(
      (async () => {
        try {
          const response = await fetch(request);
          if (response && response.ok) {
            const cache = await caches.open(CACHE_NAME);
            await cache.put('/index.html', response.clone()).catch(() => {});
          }
          return response;
        } catch {
          const cache = await caches.open(CACHE_NAME);
          const cached =
            (await cache.match('/index.html')) ||
            (await cache.match('/')) ||
            (await cache.match(request));
          return cached || Response.error();
        }
      })()
    );
    return;
  }

  if (!isCacheableAsset(url)) return;

  const immutable = url.pathname.startsWith('/assets/');
  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      const cached = await cache.match(request);
      if (immutable && cached) return cached;

      const network = fetch(request)
        .then(async (response) => {
          if (response && response.ok && response.type === 'basic') {
            await cache.put(request, response.clone()).catch(() => {});
          }
          return response;
        })
        .catch(() => cached || Response.error());
      return cached || network;
    })()
  );
});
