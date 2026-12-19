'use strict';
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const { JSDOM } = require('jsdom');

const root = path.join(__dirname, '..');
const themeSource = fs.readFileSync(path.join(root, 'theme.js'), 'utf8');

function testThemeController() {
  const dom = new JSDOM('<!doctype html><html><head><meta name="theme-color" content="#0b1020"></head><body><button data-theme-toggle>◐</button></body></html>', { url: 'https://example.test/', runScripts: 'outside-only' });
  const { window } = dom;
  window.localStorage.setItem('dtc-theme', 'light');
  let renders = 0;
  let themeEvent;
  window.DT_ENGINE = { state: {} };
  window.DT_UI = { render() { renders += 1; } };
  window.addEventListener('dt-theme-change', event => { themeEvent = event.detail.theme; });
  window.eval(themeSource);
  const button = window.document.querySelector('[data-theme-toggle]');
  assert.strictEqual(window.document.body.classList.contains('dt-light'), true);
  assert.strictEqual(window.document.body.classList.contains('arcade-light'), true);
  assert.strictEqual(window.document.documentElement.dataset.theme, 'light');
  assert.strictEqual(button.getAttribute('aria-pressed'), 'true');
  button.click();
  assert.strictEqual(window.localStorage.getItem('dtc-theme'), 'dark');
  assert.strictEqual(window.document.body.classList.contains('dt-light'), false);
  assert.strictEqual(themeEvent, 'dark');
  assert.strictEqual(renders, 1);
  button.click();
  assert.strictEqual(window.localStorage.getItem('dtc-theme'), 'light');
  assert.strictEqual(themeEvent, 'light');
  assert.strictEqual(renders, 2);
  window.close();
}

function testPageIntegration() {
  const pages = ['index.html', 'games/snake.html', 'games/tetris.html', 'games/2048.html', 'games/breakout.html', 'games/mining-tycoon.html', 'games/device-tycoon.html'];
  for (const page of pages) {
    const html = fs.readFileSync(path.join(root, page), 'utf8');
    assert.ok(html.includes('data-theme-toggle'), page + ' has a theme control');
    assert.ok(html.includes('theme.js'), page + ' loads the theme controller');
  }
  const mining = fs.readFileSync(path.join(root, 'games/mining-tycoon.html'), 'utf8');
  assert.ok(mining.includes('href="mining.css?v=2"'));
  assert.ok(!mining.includes('<style>'), 'Mining Tycoon does not override the shared theme with inline CSS');
}

testThemeController();
testPageIntegration();
console.log('✅ Theme regression tests passed');
