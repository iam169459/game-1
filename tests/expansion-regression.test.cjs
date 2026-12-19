'use strict';
const fs = require('fs');
const path = require('path');
const assert = require('assert');

const root = path.join(__dirname, '..');
const window = {};
global.window = window;
global.localStorage = {
  _m: {},
  getItem(k) { return this._m[k] ?? null; },
  setItem(k, v) { this._m[k] = String(v); },
  removeItem(k) { delete this._m[k]; }
};
global.document = undefined;
eval(fs.readFileSync(path.join(root, 'games/dt/data.js'), 'utf8'));
eval(fs.readFileSync(path.join(root, 'games/dt/engine.js'), 'utf8'));
const E = window.DT_ENGINE;
const D = window.DT_DATA;
const parts = { processor: 'p_a2', ram: 'r_2', storage: 's_2', display: 'd_2', battery: 'b_2', camera: 'c_2', materials: 'm_2', connectivity: 'w_2', os: 'os:stock' };

E.newGame('Expansion', 0, 'expert');
assert.strictEqual(E.state.money, 180000);
assert.strictEqual(E.state.competitorSpeed, 1.65);
assert.strictEqual(D.SAVE_VERSION, 9);
console.log('  ✔ Expert difficulty and save v9 initialized');

const base = E.computeDesign('smartphone', parts);
const generated = E.computeDesign('smartphone', parts, { generation: 3 });
assert.strictEqual(generated.generationBonus, 4);
assert.ok(generated.perf >= base.perf && generated.quality >= base.quality && generated.appeal >= base.appeal);
console.log('  ✔ Product generations provide legacy stat bonuses');

const cashBeforeBadge = E.state.money;
E.state.designs.push({ id: 'design_1', type: 'smartphone', name: 'Badge Device', parts, generation: 1, ...base });
E.checkAchievements();
assert.ok(E.state.achievements.first_design);
assert.strictEqual(E.state.achievementPoints, 25);
assert.strictEqual(E.state.money, cashBeforeBadge);
assert.strictEqual(E.achievementProgress().length, D.ACHIEVEMENTS.length);
console.log('  ✔ Achievements unlock once and award points without changing cash');

const oldSave = JSON.parse(E.exportSave().data);
oldSave.meta.version = 8;
delete oldSave.achievements;
delete oldSave.achievementPoints;
delete oldSave.meta.tutorialStep;
oldSave.designs = [];
oldSave.factories = [];
oldSave.products = [];
oldSave.employees = [];
oldSave.totals = { unitsSold: 0, revenue: 0, designsMade: 0 };
const imported = E.importSave(oldSave);
assert.ok(imported.ok);
assert.strictEqual(E.state.meta.version, 9);
assert.deepStrictEqual(E.state.achievements, {});
assert.strictEqual(E.state.achievementPoints, 0);
assert.strictEqual(E.state.meta.tutorialStep, 0);
console.log('  ✔ v8 saves migrate progression and tutorial fields');

const manifest = JSON.parse(fs.readFileSync(path.join(root, 'manifest.webmanifest'), 'utf8'));
assert.ok(manifest.icons.some(icon => icon.sizes === '192x192'));
assert.ok(manifest.icons.some(icon => icon.sizes === '512x512'));
for (const icon of manifest.icons) assert.ok(fs.existsSync(path.join(root, icon.src)), icon.src);
const sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
const assetList = sw.match(/const ASSETS = \[([\s\S]*?)\];/)[1];
const assets = [...assetList.matchAll(/'(\/[^']+)'/g)].map(match => match[1]);
assert.ok(assets.length >= 20);
for (const asset of assets) {
  assert.ok(!asset.startsWith('/api/'), 'API assets must not be cached');
  assert.ok(fs.existsSync(path.join(root, asset)), `Missing service-worker asset ${asset}`);
}
for (const file of ['index.html', 'games/snake.html', 'games/tetris.html', 'games/2048.html', 'games/breakout.html', 'games/mining-tycoon.html', 'games/device-tycoon.html']) {
  const html = fs.readFileSync(path.join(root, file), 'utf8');
  assert.ok(html.includes('/manifest.webmanifest'), file + ' manifest');
  assert.ok(html.includes('/pwa.js'), file + ' PWA registrar');
}
console.log('  ✔ PWA manifest, icons, offline assets, and page registration are valid');

(async () => {
  const { handleLeaderboard } = await import('../lib/leaderboard-core.js');
  for (const game of ['device-tycoon-season', 'device-tycoon-designs']) {
    const posted = await handleLeaderboard({ method: 'POST', game, body: { name: 'ExpansionTester', score: 123 }, memoryFallback: true });
    assert.strictEqual(posted.status, 200);
    const fetched = await handleLeaderboard({ method: 'GET', game, memoryFallback: true });
    assert.strictEqual(fetched.status, 200);
    assert.ok(fetched.body.entries.some(entry => entry.name === 'ExpansionTester' && entry.score === 123));
  }
  const unknown = await handleLeaderboard({ method: 'GET', game: 'not-a-game', memoryFallback: true });
  assert.strictEqual(unknown.status, 400);
  console.log('  ✔ Community leaderboard games submit, fetch, and reject unknown games');
  console.log('✅ Expansion regression tests passed');
})().catch(error => { console.error(error); process.exitCode = 1; });
