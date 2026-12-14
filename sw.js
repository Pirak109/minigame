const CACHE_NAME = 'pocket-minigames-v5';

const PRECACHE_ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icons/icon.svg',
  './icons/icon-maskable.svg',
  './assets/birds/buncho-sakura-sheet.png',
  './styles/theme.css',
  './styles/main.css',
  './styles/garden.css',
  './js/app.js',
  './js/games-registry.js',
  './js/storage.js',
  './js/sound.js',
  './js/state.js',
  './js/bird-visual.js',
  './js/data/birds.js',
  './js/data/items.js',
  './js/data/rewards.js',
  './js/views/garden-view.js',
  './js/views/games-view.js',
  './js/views/birds-view.js',
  './js/views/shop-view.js',
  './js/views/bird-detail-modal.js',
  './js/views/settings-modal.js',
  './games/match3/theme.js',
  './games/match3/match3.css',
  './games/match3/engine.js',
  './games/match3/index.js',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE_ASSETS))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

// ネットワーク優先（更新がすぐ反映され、オフライン時はキャッシュから動作）
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;

  event.respondWith(
    fetch(event.request)
      .then((response) => {
        if (response && response.status === 200 && response.type === 'basic') {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
        }
        return response;
      })
      .catch(() => caches.match(event.request))
  );
});
