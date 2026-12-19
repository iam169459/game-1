'use strict';
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const { JSDOM } = require('jsdom');

const root = path.join(__dirname, '..');
const source = file => fs.readFileSync(path.join(root, 'games/dt', file), 'utf8');

function testOnboarding() {
  const dom = new JSDOM('<!doctype html><body></body>', { url: 'https://example.test/', runScripts: 'outside-only' });
  const { window } = dom;
  const listeners = {};
  const state = {
    meta: { tutorialSeen: false, tutorialStep: 0 }, designs: [], designProjects: [], factories: [], employees: [], products: [],
    research: { unlocked: [] }, totals: { unitsSold: 0 }
  };
  window.DT_ENGINE = { state, on(event, fn) { listeners[event] = fn; } };
  window.DT_UI = { toast() {}, nav(view) { this.lastView = view; } };
  window.eval(source('onboarding.js'));
  const O = window.DT_ONBOARDING;
  O.start();
  assert.ok(window.document.getElementById('dt-tutorial'));
  state.designProjects.push({ id: 'project' });
  listeners.state();
  assert.strictEqual(O.step, 1);
  state.factories.push({ id: 'factory' });
  listeners.state();
  assert.strictEqual(O.step, 2);
  state.employees.push({ role: 'worker' });
  listeners.state();
  assert.strictEqual(O.step, 3);
  state.products.push({ active: true });
  listeners.state();
  assert.strictEqual(O.step, 4);
  state.research.unlocked.push('research');
  listeners.tick();
  assert.strictEqual(O.active, false);
  assert.strictEqual(state.meta.tutorialSeen, true);
  assert.ok(!window.document.getElementById('dt-tutorial'));
  window.close();
  console.log('  ✔ Onboarding advances through real company actions and completes');
}

function testAccessibility() {
  const dom = new JSDOM('<!doctype html><body></body>', { url: 'https://example.test/', runScripts: 'outside-only' });
  const { window } = dom;
  window.matchMedia = () => ({ matches: true, addEventListener() {} });
  window.eval(source('accessibility.js'));
  assert.ok(window.document.body.classList.contains('dt-reduced-motion'));
  window.document.dispatchEvent(new window.Event('DOMContentLoaded'));
  window.DT_ACCESSIBILITY.toggle('highContrast');
  assert.ok(window.document.body.classList.contains('dt-high-contrast'));
  assert.strictEqual(JSON.parse(window.localStorage.getItem('dtc-accessibility')).highContrast, true);
  window.document.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'm', altKey: true, shiftKey: true, bubbles: true }));
  assert.strictEqual(window.DT_ACCESSIBILITY.settings.reducedMotion, false);
  window.close();
  console.log('  ✔ Accessibility honors system motion and persists keyboard toggles');
}

function testCommunity() {
  const dom = new JSDOM('<!doctype html><body><input id="dt-friend-name"><div id="dt-friend-chips"></div></body>', { url: 'https://example.test/', runScripts: 'outside-only' });
  const { window } = dom;
  window.DT_ENGINE = { state: { meta: { companyName: 'My Company' }, time: { year: 2026, month: 1 }, designs: [] } };
  window.DT_UI = { esc: value => String(value).replace(/[&<>"']/g, ''), views: {} };
  window.eval(source('community.js'));
  const C = window.DT_COMMUNITY;
  C.friends = ['Alice'];
  C.friendsOnly = true;
  const filtered = C.filterEntries([{ name: 'Alice', score: 10 }, { name: 'Bob', score: 20 }, { name: 'My Company', score: 30 }]);
  assert.deepStrictEqual(filtered.map(entry => entry.name), ['Alice', 'My Company']);
  window.document.getElementById('dt-friend-name').value = 'Bob';
  C.addFriend();
  assert.ok(C.friends.includes('Bob'));
  assert.ok(JSON.parse(window.localStorage.getItem('dtc-community-friends')).includes('Bob'));
  C.removeFriend(0);
  assert.ok(!C.friends.includes('Alice'));
  window.close();
  console.log('  ✔ Community friend filtering and local friend management work');
}

testOnboarding();
testAccessibility();
testCommunity();
console.log('✅ Expansion UI regression tests passed');
