'use strict';
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const vm = require('vm');

const root = path.join(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
const listeners = {};
const cached = { body: 'stale' };
const cache = { addAll: async () => {}, put: async () => {} };
const caches = {
  open: async () => cache,
  match: async () => cached,
  keys: async () => [],
  delete: async () => true
};
const self = {
  location: { origin: 'https://example.test' },
  clients: { claim: async () => {} },
  skipWaiting: async () => {},
  addEventListener(type, handler) { listeners[type] = handler; }
};
const context = {
  self,
  caches,
  URL,
  fetch: async () => ({ ok: true, body: 'fresh', clone() { return { body: 'fresh-copy' }; } })
};
vm.runInNewContext(source, context);

function dispatch(pathname) {
  let pending;
  const event = {
    request: { method: 'GET', url: 'https://example.test' + pathname, mode: 'same-origin' },
    respondWith(value) { pending = value; }
  };
  listeners.fetch(event);
  assert.ok(pending, 'fetch handler responds to same-origin GET requests');
  return pending;
}

(async () => {
  const fresh = await dispatch('/style.css?v=2');
  assert.strictEqual(fresh.body, 'fresh', 'network response replaces stale cached CSS');
  context.fetch = async () => { throw new Error('offline'); };
  const offline = await dispatch('/style.css');
  assert.strictEqual(offline.body, 'stale', 'offline requests use the cache');
  for (const page of ['index.html', 'games/snake.html', 'games/tetris.html', 'games/2048.html', 'games/breakout.html', 'games/mining-tycoon.html', 'games/device-tycoon.html']) {
    const html = fs.readFileSync(path.join(root, page), 'utf8');
    assert.ok(html.includes('?v=2'), page + ' uses a versioned stylesheet URL');
  }
  console.log('✅ PWA regression tests passed');
})().catch(error => { console.error(error); process.exitCode = 1; });
