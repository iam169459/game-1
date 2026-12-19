'use strict';
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const { JSDOM } = require('jsdom');

const root = path.join(__dirname, '..');
const source = file => fs.readFileSync(path.join(root, file), 'utf8');

function testArcade() {
  const dom = new JSDOM('<!doctype html><body><div class="game-shell"></div></body>', { url: 'https://example.test/games/snake.html', runScripts: 'outside-only' });
  const { window } = dom;
  window.setTimeout = () => 0;
  window.setInterval = () => 0;
  window.clearInterval = () => {};
  window.eval(source('games/arcade.js'));
  const arcade = window.Arcade;
  arcade.init('snake');
  assert.strictEqual(arcade.state().game, 'snake');
  assert.strictEqual(arcade.state().profile.plays, 1);
  arcade.score(100);
  assert.strictEqual(arcade.state().profile.best.snake, 100);
  assert.strictEqual(arcade.state().profile.achievements.snake_100, true);
  const day = arcade.state().daily;
  assert.strictEqual(day.date, new Date().toISOString().slice(0, 10));
  arcade.score(day.target);
  arcade.claimDaily();
  assert.strictEqual(arcade.state().daily.claimed, true);
  assert.strictEqual(arcade.state().profile.dailyClaims, 1);
  arcade.claimDaily();
  assert.strictEqual(arcade.state().profile.dailyClaims, 1, 'daily reward is idempotent');
  assert.ok(JSON.parse(window.localStorage.getItem('arcade-profile-v1')).best.snake >= 100);

  const swipeTarget = window.document.createElement('div');
  let swipe = null;
  arcade.swipe(swipeTarget, (dx, dy) => { swipe = { dx, dy }; });
  const start = new window.Event('touchstart');
  start.touches = [{ clientX: 10, clientY: 10 }];
  swipeTarget.dispatchEvent(start);
  const end = new window.Event('touchend');
  end.changedTouches = [{ clientX: 45, clientY: 12 }];
  swipeTarget.dispatchEvent(end);
  assert.deepStrictEqual(swipe, { dx: 35, dy: 2 });

  let pressed = 0;
  arcade.controls(window.document.querySelector('.game-shell'), [{ label: 'Go', action: () => { pressed += 1; } }]);
  window.document.querySelector('.arcade-touch-button').click();
  assert.strictEqual(pressed, 1);
  window.close();
}

function testStudioExpansion() {
  const dom = new JSDOM('<!doctype html><body></body>', { url: 'https://example.test/games/device-tycoon.html', runScripts: 'outside-only' });
  const { window } = dom;
  window.eval(source('games/dt/data.js'));
  window.eval(source('games/dt/engine.js'));
  const E = window.DT_ENGINE;
  const D = window.DT_DATA;
  E.newGame('Layout Test', 0, 'chill');
  E.state.money = 5000000;
  assert.strictEqual(E.buildFactory('na', 'Default', 2).ok, true);
  const standard = E.state.factories[0];
  assert.strictEqual(standard.layout, 'balanced');
  assert.strictEqual(standard.unitsPerLine, 220, 'three-argument factory calls keep their original output');
  assert.strictEqual(E.buildFactory('na', 'Compact', 2, 'compact').ok, true);
  const compact = E.state.factories[1];
  assert.strictEqual(compact.unitsPerLine, 187);
  assert.strictEqual(E.setFactoryLayout(standard.id, 'automated').ok, true);
  assert.strictEqual(standard.layout, 'automated');
  assert.strictEqual(standard.unitsPerLine, 275);
  assert.strictEqual(E.triggerMarketEvent('chip_boom').ok, true);
  assert.strictEqual(E.state.marketEvent.id, 'chip_boom');
  assert.strictEqual(E.state.totals.marketEvents, 1);
  assert.ok(E.state.achievements.event_survivor);
  assert.ok(E.suggestions().some(item => item.id === 'active-event-chip_boom'));
  assert.ok(D.DEVICE_TYPES.vr && D.DEVICE_TYPES.drone);
  assert.ok(D.FACTORY_LAYOUTS.compact && D.FACTORY_LAYOUTS.automated);
  window.close();
}

function testCorruptedStartupSave() {
  const dom = new JSDOM('<!doctype html><body></body>', { url: 'https://example.test/games/device-tycoon.html', runScripts: 'outside-only' });
  const { window } = dom;
  for (const file of ['data.js', 'engine.js', 'ui.js']) window.eval(source('games/dt/' + file));
  window.localStorage.setItem('dtc-slot-1', '{not valid json');
  window.DT_UI.startupModal();
  assert.ok(window.document.getElementById('dt-modal').textContent.includes('Corrupted save'));
  window.close();
}

try {
  testArcade();
  testCorruptedStartupSave();
  testStudioExpansion();
  console.log('✅ Neon upgrade regression tests passed');
} catch (error) {
  console.error(error);
  process.exitCode = 1;
}
