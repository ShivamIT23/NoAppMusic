/* ==========================================================================
   NoAppMusic — Offline App Shell Service Worker (Next.js)
   Caches the player shell & assets so NoAppMusic launches and plays local
   folders completely offline with zero network connection.
   ========================================================================== */

'use strict';

const CACHE_NAME = 'noappmusic-next-v36';
const APP_SHELL = [
  '/',
  '/manifest.webmanifest',
  '/favicon.ico',
  '/engine/data.js',
  '/engine/audio.js',
  '/engine/scanner.js',
  '/engine/script.js',
  '/image/logo.svg',
  '/image/logo.png',
  '/image/icon-192.png',
  '/image/icon-512.png',
  '/image/apple-touch-icon.png',
  '/image/favicon-32x32.png',
  '/image/favicon-16x16.png',
  '/image/img1.jpg',
  '/image/hero.png',
  '/ink.png'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => Promise.allSettled(
        APP_SHELL.map(url =>
          cache.add(new Request(url, { cache: 'reload' })).catch(() => null)
        )
      ))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(
        keys
          .filter(key => key !== CACHE_NAME && key.startsWith('noappmusic-'))
          .map(key => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', event => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
  if (event.data && event.data.type === 'REFRESH_CACHE') {
    event.waitUntil(
      caches.open(CACHE_NAME).then(cache =>
        Promise.allSettled(
          APP_SHELL.map(url =>
            cache.add(new Request(url, { cache: 'reload' })).catch(() => null)
          )
        )
      ).then(() => {
        if (event.source) {
          event.source.postMessage({ type: 'CACHE_REFRESHED', cacheName: CACHE_NAME });
        }
      })
    );
  }
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;

  let url;
  try {
    url = new URL(req.url);
  } catch (e) {
    return;
  }

  // Never intercept cross-origin audio streams, API calls, or health checks
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/') || url.pathname === '/health') return;

  // Navigation requests: network-first with cached shell fallback offline
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then(res => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then(cache => cache.put('/', copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => caches.match('/').then(hit => hit || caches.match('/')))
    );
    return;
  }

  // Static assets: stale-while-revalidate
  event.respondWith(
    caches.match(req).then(cached => {
      const networkFetch = fetch(req)
        .then(res => {
          if (res && res.ok && res.type === 'basic') {
            const copy = res.clone();
            caches.open(CACHE_NAME).then(cache => cache.put(req, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => cached);

      return cached || networkFetch;
    })
  );
});
