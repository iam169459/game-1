const CACHE = 'arcade-shell-v1';
const ASSETS = [
  '/index.html', '/style.css', '/favicon.svg', '/manifest.webmanifest',
  '/icons/icon.svg', '/icons/icon-192.png', '/icons/icon-512.png', '/pwa.js',
  '/games/snake.html', '/games/tetris.html', '/games/2048.html', '/games/breakout.html',
  '/games/mining-tycoon.html', '/games/device-tycoon.html', '/games/leaderboard.js',
  '/games/dt/data.js', '/games/dt/engine.js', '/games/dt/viewer.js', '/games/dt/ui.js',
  '/games/dt/three-d.js', '/games/dt/studio.css', '/games/dt/supabase-client.js',
  '/games/dt/cloud.js', '/games/dt/onboarding.js', '/games/dt/accessibility.js',
  '/games/dt/progression.js', '/games/dt/community.js'
];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key !== CACHE).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;
  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).then(response => {
      if (response.ok) {
        const copy = response.clone();
        caches.open(CACHE).then(cache => cache.put(request, copy));
      }
      return response;
    }).catch(async () => (await caches.match(request)) || (await caches.match('/index.html'))));
    return;
  }
  event.respondWith(caches.match(request).then(cached => cached || fetch(request).then(response => {
    if (response.ok) {
      const copy = response.clone();
      caches.open(CACHE).then(cache => cache.put(request, copy));
    }
    return response;
  })));
});
