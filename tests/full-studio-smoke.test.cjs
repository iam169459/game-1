'use strict';
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const { JSDOM, VirtualConsole } = require('jsdom');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'games/device-tycoon.html'), 'utf8');
const errors = [];
const virtualConsole = new VirtualConsole();
virtualConsole.on('error', (...args) => errors.push(args.join(' ')));
virtualConsole.on('jsdomError', error => { if (!/Not implemented/.test(error.message)) errors.push(error.message); });
const dom = new JSDOM(html, { url: 'http://localhost/games/device-tycoon.html', runScripts: 'outside-only', pretendToBeVisual: true, virtualConsole });
const { window } = dom;
const gradient = { addColorStop() {} };
const ctx = {
  createLinearGradient: () => gradient, createRadialGradient: () => gradient,
  setTransform() {}, scale() {}, clearRect() {}, fillRect() {}, save() {}, restore() {}, translate() {},
  beginPath() {}, closePath() {}, moveTo() {}, lineTo() {}, arc() {}, fill() {}, stroke() {}, fillText() {}
};
window.HTMLCanvasElement.prototype.getContext = () => ctx;
window.matchMedia = () => ({ matches: false, addEventListener() {} });
window.DT_CLOUD_CONFIG = {};
window.fetch = async () => ({ ok: true, json: async () => ({ entries: [], rank: 1 }) });

for (const file of ['data.js', 'engine.js', 'viewer.js', 'ui.js', 'three-d.js', 'onboarding.js', 'accessibility.js', 'progression.js', 'community.js', 'supabase-client.js', 'cloud.js']) {
  window.eval(fs.readFileSync(path.join(root, 'games/dt', file), 'utf8'));
}
window.document.dispatchEvent(new window.Event('DOMContentLoaded', { bubbles: true }));
const UI = window.DT_UI;
const E = window.DT_ENGINE;
window.document.getElementById('dt-start-name').value = 'Full Smoke';
UI._startNew();
assert.ok(window.document.getElementById('dt-tutorial'), 'onboarding starts after company creation');
assert.ok(window.document.querySelectorAll('.dt-nav-btn').length >= 16, 'new navigation entries render');

UI.nav('achievements');
assert.ok(window.document.getElementById('dt-view').innerHTML.includes('Achievement points'));
UI.nav('community');
assert.ok(window.document.getElementById('dt-season-entries'));
UI.nav('settings');
assert.ok(window.document.querySelector('[data-accessibility-label="reducedMotion"]'));
window.DT_ACCESSIBILITY.toggle('reducedMotion');
UI.nav('design');
assert.ok(window.document.getElementById('dt-design-3d'));
assert.ok(window.document.getElementById('dt3d-design'));

setTimeout(() => {
  try {
    assert.deepStrictEqual(errors, []);
    console.log('✅ Full Device Tycoon script-order smoke test passed');
    window.close();
  } catch (error) {
    console.error(error);
    process.exitCode = 1;
    window.close();
  }
}, 0);
