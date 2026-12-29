const CACHE_NAME = 'habla-ingles-oral-v12';
const PRECACHE_ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './styles/main.css',
  './js/app.js',
  './js/audio.js',
  './js/audio-manifest.js',
  './js/card-manifest.js',
  './js/curriculum.js',
  './js/exercises.js',
  './js/mascot.js',
  './assets/icon.svg',
  './assets/icon-192.png',
  './assets/icon-512.png',
  './assets/qr-mobile.svg',
  './assets/audio/sfx-correct.mp3',
  './assets/audio/sfx-match.mp3',
  './assets/audio/sfx-encourage.mp3',
  './assets/audio/sfx-celebration.mp3',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;

  // Cache-first para audios MP3 e ilustraciones WebP de tarjetas (latencia 0ms tras primera carga)
  const isImmutableMedia =
    (url.pathname.includes('/assets/audio/') && url.pathname.endsWith('.mp3')) ||
    (url.pathname.includes('/assets/cards/') && url.pathname.endsWith('.webp'));

  if (isImmutableMedia) {
    event.respondWith(
      caches.match(event.request).then((cached) => {
        if (cached) return cached;
        return fetch(event.request).then((response) => {
          if (response && response.status === 200) {
            const clone = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
          }
          return response;
        });
      })
    );
    return;
  }

  // Network-first para HTML/JS/CSS con respaldo offline
  event.respondWith(
    fetch(event.request)
      .then((response) => {
        if (response && response.status === 200) {
          const clone = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
        }
        return response;
      })
      .catch(() =>
        caches.match(event.request).then((cached) => cached || caches.match('./index.html'))
      )
  );
});
