const CACHE = 'arcade-shell-v3';
const ASSETS = [
  '/index.html', '/style.css', '/theme.js', '/favicon.svg', '/manifest.webmanifest',
  '/icons/icon.svg', '/icons/icon-192.png', '/icons/icon-512.png', '/pwa.js', '/error-monitor.js',
  '/games/snake.html', '/games/tetris.html', '/games/2048.html', '/games/breakout.html',
  '/games/mining-tycoon.html', '/games/mining.css', '/games/device-tycoon.html', '/games/leaderboard.js',
  '/games/arcade.js', '/games/arcade.css',
  '/games/dt/data.js', '/games/dt/engine.js', '/games/dt/viewer.js', '/games/dt/ui.js',
  '/games/dt/three-d.js', '/games/dt/studio.css', '/games/dt/supabase-client.js',
  '/games/dt/cloud.js', '/games/dt/onboarding.js', '/games/dt/accessibility.js',
  '/games/dt/progression.js', '/games/dt/community.js'
];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('message', event => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key !== CACHE).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;
  event.respondWith((async () => {
    try {
      const response = await fetch(request);
      if (response.ok) {
        try {
          const cache = await caches.open(CACHE);
          await cache.put(request, response.clone());
        } catch (e) {}
      } else {
        const cached = await caches.match(request, { ignoreSearch: true });
        if (cached) return cached;
      }
      return response;
    } catch (error) {
      const cached = await caches.match(request, { ignoreSearch: true });
      if (cached) return cached;
      if (request.mode === 'navigate') {
        const fallback = await caches.match('/index.html');
        if (fallback) return fallback;
      }
      throw error;
    }
  })());
});
