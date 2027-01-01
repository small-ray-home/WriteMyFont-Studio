/**
 * WriteMyFont Studio — Versioned Service Worker (sw.js)
 * Caches core app shell, CSS, JS modules, bundled font engines, fonts, and icons.
 * Never caches failed or cross-origin CDN error responses.
 */

const CACHE_VERSION = 'wmfs-cache-v1.0.0';
const CORE_ASSETS = [
  './',
  './index.html',
  './offline.html',
  './manifest.webmanifest',
  './css/app.css',
  './js/app.js',
  './js/storage.js',
  './js/database.js',
  './js/charsets.js',
  './js/brushes-data.js',
  './js/canvas-engine.js',
  './js/font-engine.js',
  './js/autosave.js',
  './js/backup.js',
  './js/pwa.js',
  './vendor/potrace.js',
  './vendor/opentype.module.js',
  './data/cglyphlist.js',
  './fonts/GenYoExt3-R.woff',
  './fonts/LessonOne-Regular.woff',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png',
  './icons/favicon.svg',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_VERSION)
      .then((cache) => cache.addAll(CORE_ASSETS))
      .then(() => self.skipWaiting())
      .catch((err) => console.warn('[SW] Precache warning:', err))
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith('wmfs-cache-') && key !== CACHE_VERSION)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  // Ignore non-HTTP(S) and cross-origin requests (avoid caching bad CDN responses)
  if (url.origin !== self.location.origin) return;

  // Navigation requests: network-first, fallback to cached index.html or offline.html
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.status === 200) {
            const copy = res.clone();
            caches.open(CACHE_VERSION).then((c) => c.put('./index.html', copy));
          }
          return res;
        })
        .catch(() =>
          caches.match('./index.html').then((cached) => cached || caches.match('./offline.html'))
        )
    );
    return;
  }

  // Static assets: cache-first with network fallback and valid response caching
  event.respondWith(
    caches.match(req).then((cached) => {
      if (cached) return cached;
      return fetch(req)
        .then((res) => {
          if (res && res.status === 200 && res.type === 'basic') {
            const copy = res.clone();
            caches.open(CACHE_VERSION).then((c) => c.put(req, copy));
          }
          return res;
        })
        .catch(() => {
          if (req.destination === 'document') {
            return caches.match('./offline.html');
          }
          return new Response('', { status: 503, statusText: 'Offline' });
        });
    })
  );
});
