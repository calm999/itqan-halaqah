const CACHE_NAME = 'itqan-halaqah-v26';
const ASSETS = [
  './',
  './index.html',
  './styles.css?v=26',
  './manifest.json',
  './fonts/AmiriQuran-Arabic.woff2',
  './fonts/ScheherazadeNew-Arabic.woff2',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-icon.png',
  './data/quran-pages.json',
  './js/app-config.js?v=26',
  './js/quran-data.js?v=26',
  './js/analytics.js?v=26',
  './js/i18n.js?v=26',
  './js/storage.js?v=26',
  './js/excel-io.js?v=26',
  './js/mushaf.js?v=26',
  './js/recitation-listener.js?v=26',
  './js/cloud-sync.js?v=26',
  './js/backup.js?v=26',
  './js/app.js?v=26',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(ASSETS.map((u) => new Request(u, { cache: 'no-cache' }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // Never intercept Supabase/GitHub APIs, cross-origin audio streams, or live DB/config JSON files
  if (
    url.origin !== self.location.origin ||
    url.pathname.includes('/audio/') ||
    url.pathname.includes('/data/itqan-db.json') ||
    url.pathname.includes('/data/cloud-config.json')
  ) {
    return;
  }

  const isHeavyStaticAsset =
    url.pathname.includes('/data/quran-pages.json') ||
    url.pathname.includes('/icons/') ||
    url.pathname.includes('/fonts/');
  if (isHeavyStaticAsset) {
    event.respondWith(
      caches.match(req).then((cached) =>
        cached ||
        fetch(req).then((resp) => {
          if (resp && resp.status === 200 && resp.type === 'basic') {
            const clone = resp.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, clone));
          }
          return resp;
        }).catch(() => cached)
      )
    );
    return;
  }

  // Network-first with HTTP revalidation so GitHub Pages 10-min max-age never traps mobile browsers on old versions
  event.respondWith(
    fetch(req, { cache: 'no-cache' })
      .then((resp) => {
        if (resp && resp.status === 200 && resp.type === 'basic') {
          const clone = resp.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, clone));
        }
        return resp;
      })
      .catch(() => caches.match(req))
  );
});
