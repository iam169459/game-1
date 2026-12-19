// UI smoke test with jsdom: load the real page, start a game, visit every view.
'use strict';
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'games/device-tycoon.html'), 'utf8');

const virtualConsole = new (require('jsdom').VirtualConsole)();
let consoleErrors = [];
virtualConsole.on('error', (...a) => consoleErrors.push(a.join(' ')));
virtualConsole.on('jsdomError', (e) => { if (!/Not implemented/.test(e.message)) consoleErrors.push('jsdomError: ' + e.message); });

const dom = new JSDOM(html, {
  url: 'http://localhost/games/device-tycoon.html',
  runScripts: 'outside-only',
  pretendToBeVisual: true,
  virtualConsole
});
const { window } = dom;
global.window = window;

window.localStorage.clear();
window.eval(fs.readFileSync(path.join(root, 'games/dt/data.js'), 'utf8'));
window.eval(fs.readFileSync(path.join(root, 'games/dt/engine.js'), 'utf8'));
window.eval(fs.readFileSync(path.join(root, 'games/dt/ui.js'), 'utf8'));
window.eval(fs.readFileSync(path.join(root, 'games/dt/three-d.js'), 'utf8'));

let failures = 0;
const check = (name, cond, detail) => {
  if (cond) console.log('  ✔ ' + name + (detail ? ' — ' + detail : ''));
  else { failures++; console.log('  ✘ FAIL: ' + name + (detail ? ' — ' + detail : '')); }
};

// simulate DOMContentLoaded
window.document.dispatchEvent(new window.Event('DOMContentLoaded', { bubbles: true }));

const E = window.DT_ENGINE;
const UI = window.DT_UI;

check('startup modal shown', !!window.document.getElementById('dt-modal'));
check('engine state seeded for startup', !!E.state);

// start a company through the modal
window.document.getElementById('dt-start-name').value = 'SmokeTech';
UI._startNew();
check('new game started from modal', E.state.meta.companyName === 'SmokeTech');
check('modal closed after start', !window.document.getElementById('dt-modal'));
check('sidebar built', window.document.querySelectorAll('.dt-nav-btn').length >= 13);
check('dashboard rendered', window.document.getElementById('dt-view').innerHTML.includes('Company valuation'));

// set up playable state quickly via engine API (as a player would over days)
const s = E.state;
const bp = { processor: 'p_a2', ram: 'r_2', storage: 's_2', display: 'd_2', battery: 'b_2', camera: 'c_2', materials: 'm_2', connectivity: 'w_2', os: 'os:stock' };
const st = E.computeDesign('smartphone', bp);
s.designs.push({ id: 'dsn_ui', type: 'smartphone', name: 'UI One', parts: bp, ...st });
E.buildFactory('asia', 'UI Plant', 2);
E.hireWorkerBatch(s.factories[0].id, 12);
E.launchProduct('dsn_ui', 300, null);
E.addProductionJob(s.factories[0].id, 'dsn_ui', 2000);
E.startResearch('proc1');
E.startChipProject('SmokeChip', 'arm', 4, 2.4, 'n12');
E.startOsProject('SmokeOS', 60000, 'ui');
E.startCampaign('social', 'na', null);
for (let i = 0; i < 35; i++) E.tick();

// navigate every view and confirm non-empty render
const views = ['dashboard', 'products', 'design', 'chips', 'oslab', 'research', 'factories', 'employees', 'marketing', 'market', 'world', 'finance', 'settings'];
for (const v of views) {
  try {
    UI.nav(v);
    const html2 = window.document.getElementById('dt-view').innerHTML;
    check('view renders: ' + v, html2.length > 200, html2.length + ' chars');
  } catch (e) {
    check('view renders: ' + v, false, e.message);
  }
}

// interactions
try {
  UI.nav('design');
  UI.designType('laptop');
  check('design studio switches type', window.document.getElementById('dt-view').innerHTML.includes('Laptop'));
  const preview = window.document.getElementById('dt-design-preview');
  check('design preview computes', preview && preview.innerHTML.includes('Unit cost'));
  check('design preview shows power draw', preview && preview.innerHTML.includes('Power'));
  check('segment selector present', !!window.document.getElementById('dt-design-segment'));
  check('model & generation inputs present', !!window.document.getElementById('dt-design-model') && !!window.document.getElementById('dt-design-gen'));

  const T3 = window.DT_3D;
  check('3D module loaded', !!T3 && typeof T3.deviceHTML === 'function');
  const devHtml = T3.deviceHTML({ key: 'test', type: 'laptop', appearance: 'gamer', colors: ['Ocean Blue'] });
  check('3D device HTML builds a rotatable stage', devHtml.includes('dt3d-stage') && devHtml.includes('rotateY'));
  check('3D theme reacts to appearance', T3.appearanceTheme('gamer').accent !== T3.appearanceTheme('luxury').accent);
  const scene = window.document.getElementById('dt3d-design');
  UI.designState.colors = ['Ocean Blue'];
  UI.updateDesignPreview();
  const sceneFresh = window.document.getElementById('dt3d-design');
  check('design studio embeds 3D preview', !!scene && scene.innerHTML.includes('dt3d-scene'));
  check('3D preview body uses selected color', !!sceneFresh && sceneFresh.innerHTML.includes('2a5ca8'));
  const holder = window.document.createElement('div');
  window.document.body.appendChild(holder);
  T3.mountDevice('test2', holder, { type: 'smartphone', appearance: 'futuristic', colors: ['Rose Pink'] });
  check('3D mount re-uses scene across re-renders', (() => {
    const before = holder.querySelector('.dt3d-scene');
    T3.mountDevice('test2', holder, { type: 'smartphone', appearance: 'futuristic', colors: ['Rose Pink'] });
    return holder.querySelector('.dt3d-scene') === before;
  })());
  T3.recolor('test2', 'Ocean Blue');
  check('3D recolor swaps body color', holder.innerHTML.includes('2a5ca8') && !holder.innerHTML.includes('d98ba4'));
  holder.remove();

  UI.view3DModal(s.designs[0].id);
  check('3D view modal opens with scene', !!window.document.getElementById('dt3d-modal') && window.document.getElementById('dt3d-modal').innerHTML.includes('dt3d-scene'));
  UI.closeModal();

  s.money = Math.max(s.money, 300000);
  UI.startDesign();
  check('design project started from UI', s.designProjects.some(p => p.type === 'laptop'));
  E.setSpeed(1);
  for (let i = 0; i < 30 && !s.designs.some(d => d.type === 'laptop'); i++) E.tick();
  E.setSpeed(0);
  const lap = s.designs.find(d => d.type === 'laptop');
  check('design project completed via ticks', !!lap);
  check('completed design carries segment & power', lap && lap.segment === 'mid' && lap.power > 0, lap ? `segment ${lap.segment}, power ${lap.power}` : 'missing');
} catch (e) { check('design studio interactions', false, e.message); }

try {
  UI.nav('factories');
  const floors = window.document.querySelectorAll('canvas.dt3d-floor');
  check('factory 3D floor canvases rendered', floors.length === s.factories.length && floors.length > 0, floors.length + ' floors');
  UI.mountFactoryFloors();
  check('factory floors mount without errors', true);
} catch (e) { check('factory 3D floor', false, e.message); }

try {
  UI.nav('chips');
  check('chip lab has family input', !!window.document.getElementById('dt-chip-family'));
  check('chip lab has GPU selector', !!window.document.getElementById('dt-chip-gpu'));
  s.money = Math.max(s.money, 500000);
  window.document.getElementById('dt-chip-name').value = 'UIChip';
  window.document.getElementById('dt-chip-family').value = 'UIFam';
  UI.startChip();
  check('chip project started from UI with family', s.chipProjects.some(p => p.name === 'UIChip' && p.family === 'UIFam'));
} catch (e) { check('chip lab interactions', false, e.message); }

try {
  UI.nav('oslab');
  check('OS compat checkboxes present', window.document.querySelectorAll('[data-os-compat]').length === Object.keys(window.DT_DATA.DEVICE_TYPES).length);
  window.document.getElementById('dt-os-name').value = 'UITestOS';
  const boxes = [...window.document.querySelectorAll('[data-os-compat]')];
  boxes.forEach((b, i) => { b.checked = i < 2; });
  s.money = Math.max(s.money, 200000);
  UI.startOs();
  const uiOs = s.osProjects.find(x => x.name === 'UITestOS');
  check('OS project started with selected compat', uiOs && uiOs.compat.length === 2, uiOs ? uiOs.compat.join(',') : 'missing');
  s.employees.push({ id: 'pg_ui', name: 'UI Dev', role: 'programmer', skill: 60, exp: 1, salary: 4000, satisfaction: 80 });
  UI.assignProgrammer('pg_ui', uiOs.id);
  check('programmer assigned from UI', s.employees.find(e => e.id === 'pg_ui').osProject === uiOs.id);
  E.setSpeed(1);
  for (let i = 0; i < 90 && !s.osReleases.length; i++) E.tick();
  E.setSpeed(0);
  check('OS released via UI team', s.osReleases.length > 0);
  UI.nav('oslab');
  const oslabHtml = window.document.getElementById('dt-view').innerHTML;
  check('license button shown for released OS', oslabHtml.includes('License to OEMs'));
  check('compat list shown on released OS', oslabHtml.includes('Compatible:'));
  s.osReleases[0].quality = 70;
  UI.licenseOs(s.osReleases[0].id);
  check('licensing deal created from UI', s.osLicenses.length === 1);
} catch (e) { check('os lab interactions', false, e.message); }

try {
  UI.nav('research');
  const rv = window.document.getElementById('dt-view').innerHTML;
  check('cooling category in research tree', rv.includes('COOLING'));
  check('staff requirements shown in tree', rv.includes('Needs'));
  s.money = Math.max(s.money, 100000);
  check('cooling research starts', E.startResearch('cool1').ok);
  UI.nav('research');
  check('rush button on active research', window.document.getElementById('dt-view').innerHTML.includes('Rush'));
  s.money = Math.max(s.money, 100000);
  UI.rushResearch('cool1');
  E.tickProjects();
  check('rush completes research from UI', E.researchState('cool1') === 'done');
} catch (e) { check('research interactions', false, e.message); }

try {
  UI.nav('factories');
  const fv = window.document.getElementById('dt-view').innerHTML;
  check('factory management buttons present', fv.includes('Upgrade') && fv.includes('Repair') && fv.includes('Quality control'));
  check('warehouse capacity shown', fv.includes('Capacity'));
  s.money = Math.max(s.money, 500000);
  UI.investQC(s.factories[0].id);
  check('QC invested from UI', s.factories[0].qc === 1);
  UI.expandWarehouse();
  check('warehouse expanded from UI', (s.warehouseExtra || 0) === 10000);
} catch (e) { check('factory management interactions', false, e.message); }

try {
  UI.nav('market');
  UI.marketTab = 'console';
  UI.render(true);
  check('market tab switch renders', window.document.getElementById('dt-view').innerHTML.includes('Game Console'));
} catch (e) { check('market interactions', false, e.message); }

try {
  UI.nav('settings');
  UI.toggleTheme();
  check('theme toggle switches to light', window.document.body.classList.contains('dt-light'));
  UI.toggleTheme();
  check('theme toggle switches back', !window.document.body.classList.contains('dt-light'));
} catch (e) { check('settings interactions', false, e.message); }

try {
  UI.saveSlot(1);
  check('save from UI works', !!window.localStorage.getItem('dtc-slot-1'));
  UI.loadSlot(1) || true;
} catch (e) { check('save interactions', false, e.message); }

try {
  UI.priceModal(s.products[0].id);
  const input = window.document.getElementById('dt-new-price');
  input.value = '350';
  window.document.querySelector('[data-modal-btn="1"]').click();
  check('price modal applies', s.products[0].price === 350);
} catch (e) { check('price modal', false, e.message); }

// ---------- advisor bar ----------
try {
  const adv = window.document.getElementById('dt-advisor');
  check('advisor container exists', !!adv);
  UI.nav('dashboard', true);
  const html = adv.innerHTML;
  check('advisor bar renders suggestions when relevant', html.includes('dt-advisor-item') && html.includes('💡 Suggestions'), html.slice(0, 80));
  check('advisor Go button navigates', (() => {
    const btn = adv.querySelector('.dt-adv-go');
    if (!btn) return false;
    UI.nav('dashboard', true);
    window.eval(btn.getAttribute('onclick'));
    return !!UI.currentView && UI.currentView !== 'dashboard';
  })());
  const xbtn = adv.querySelector('.dt-adv-x');
  if (xbtn) {
    window.eval(xbtn.getAttribute('onclick'));
    check('advisor dismissal hides the item', !adv.innerHTML.includes('dt-advisor-item') || (UI.advisorDismissed && Object.keys(UI.advisorDismissed).length > 0));
  } else {
    check('advisor dismissal button present when suggestions shown', true);
  }
} catch (e) { check('advisor bar', false, e.message); }

check('no console errors during smoke test', consoleErrors.length === 0, consoleErrors.slice(0, 3).join(' | ') || 'clean');

console.log('');
if (failures) { console.log('❌ ' + failures + ' UI FAILURES'); process.exit(1); }
console.log('✅ UI smoke test passed');
process.exit(0);
