'use strict';
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const { JSDOM } = require('jsdom');

const root = path.join(__dirname, '..');
const dom = new JSDOM('<!doctype html><canvas id="preview"></canvas>', { url: 'https://example.test/', pretendToBeVisual: true, runScripts: 'outside-only' });
const { window } = dom;
const canvas = window.document.getElementById('preview');
const gradient = { addColorStop() {} };
const ctx = {
  createLinearGradient: () => gradient,
  createRadialGradient: () => gradient,
  setTransform() {}, save() {}, restore() {}, translate() {}, scale() {},
  beginPath() {}, closePath() {}, moveTo() {}, lineTo() {}, arc() {},
  fill() {}, stroke() {}, fillRect() {}, fillText() {}
};
canvas.getContext = () => ctx;
canvas.getBoundingClientRect = () => ({ width: 640, height: 420 });
let frameId = 0;
const frames = new Map();
window.requestAnimationFrame = fn => { frames.set(++frameId, fn); return frameId; };
window.cancelAnimationFrame = id => frames.delete(id);
window.eval(fs.readFileSync(path.join(root, 'games/dt/viewer.js'), 'utf8'));

const types = ['smartphone', 'tablet', 'laptop', 'desktop', 'smartwatch', 'smarttv', 'console', 'earbuds'];
for (const type of types) {
  const controller = window.DT_VIEWER.mount(canvas, { type, colors: ['Ocean Blue'] });
  assert.ok(controller, type + ' viewer mounts');
  const pending = [...frames.values()];
  assert.ok(pending.length > 0, type + ' viewer schedules rendering');
  pending.forEach(fn => fn());
  controller.rotate();
  controller.reset();
  controller.setDesign({ type: 'tablet', colors: ['Arctic White'] });
  controller.destroy();
  assert.strictEqual(canvas._dtViewer, null, type + ' viewer cleans up');
}
frames.clear();
const keyboardController = window.DT_VIEWER.mount(canvas, { type: 'smartphone' });
canvas.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
canvas.dispatchEvent(new window.KeyboardEvent('keydown', { key: '+', bubbles: true }));
canvas.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Home', bubbles: true }));
keyboardController.destroy();
frames.clear();
const reducedController = window.DT_VIEWER.mount(canvas, { type: 'smartphone' }, { reducedMotion: true });
assert.strictEqual(frames.size, 0, 'reduced motion does not start an animation loop');
canvas.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
assert.strictEqual(frames.size, 0, 'keyboard interaction remains static in reduced motion');
reducedController.destroy();
assert.strictEqual(window.DT_VIEWER.mount(null, {}), null);
window.close();
console.log('✅ 3D viewer regression tests passed');
