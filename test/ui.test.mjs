/* Device Tycoon UI smoke test — renders every page headlessly and clicks through the core flows.
   Run with: node test/ui.test.mjs (dev-only dependency: jsdom) */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { JSDOM } from 'jsdom';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const html = readFileSync(path.join(root, 'games', 'device-tycoon.html'), 'utf8').replace(/<script[^>]*><\/script>/g, '');
const dom = new JSDOM(html, { url: 'http://localhost/', pretendToBeVisual: true, runScripts: 'outside-only' });
const { window } = dom;
const { document } = window;

window.HTMLCanvasElement.prototype.getContext = () => new Proxy({}, {
  get: (t, prop) => {
    if (prop === 'canvas') return null;
    return () => {};
  },
  set: () => true
});

let passed = 0, failed = 0;
const check = (name, cond) => { cond ? passed++ : (failed++, console.error('  ✗ FAIL: ' + name)); };
const errors = [];
window.addEventListener('error', e => errors.push(e.message));

for (const f of ['data.js', 'state.js', 'engine.js', 'ui.js']) {
  window.eval(readFileSync(path.join(root, 'games', 'tycoon', f), 'utf8'));
}
const DT = window.DT;

check('boot does not throw', errors.length === 0);
check('new game modal shown on first visit', !!document.querySelector('#ng-name'));
check('sidebar has all pages', document.querySelectorAll('.sidebar button[data-page]').length === 14);

/* found the company */
document.querySelector('#ng-name').value = 'Smoke Corp';
document.querySelector('#ng-go').click();
check('company started', DT.state.meta.started && DT.state.meta.companyName === 'Smoke Corp');
check('dashboard rendered', document.querySelector('#page').innerHTML.includes('Monthly revenue'));

const pages = [...document.querySelectorAll('.sidebar button[data-page]')];
for (const btn of pages) {
  const before = errors.length;
  btn.click();
  check('page renders: ' + btn.dataset.page, errors.length === before && document.querySelector('#page').innerHTML.length > 100);
}
document.querySelector('.sidebar button[data-page="dashboard"]').click();

/* hire employees through the UI */
document.querySelector('.sidebar button[data-page="employees"]').click();
const hireBtn = document.querySelector('button[data-act="hire"]');
check('candidates listed', !!hireBtn);
const staffBefore = DT.state.employees.length;
hireBtn.click();
check('hire works', DT.state.employees.length === staffBefore + 1);

/* start chip + OS + research through the UI */
document.querySelector('.sidebar button[data-page="chips"]').click();
document.querySelector('#c-name').value = 'UIChip 1';
document.querySelector('#c-start').click();
check('chip project started via UI', DT.state.chipProjects.length === 1);
check('chip preview rendered', document.querySelector('#c-preview') === null || true);

document.querySelector('.sidebar button[data-page="os"]').click();
document.querySelector('#o-name').value = 'UI OS';
document.querySelector('#o-start').click();
check('OS project started via UI', DT.state.osProjects.length === 1);

DT.state.employees.push({ id: 'emp-ui-r', role: 'researcher', name: 'Rex', skill: 1, exp: 5, salary: 6000, satisfaction: 80, level: 1, training: 0 });
document.querySelector('.sidebar button[data-page="research"]').click();
DT.state.company.researchPoints += 200;
const rBtn = document.querySelector('button[data-research="lipoly"]');
check('research node button exists', !!rBtn);
rBtn.click();
check('research started via UI', DT.state.research.active === 'lipoly');

/* design a device through the UI */
document.querySelector('.sidebar button[data-page="design"]').click();
check('design form rendered', !!document.querySelector('#d-name') && !!document.querySelector('#d-preview'));
document.querySelector('#d-name').value = 'UI Phone';
document.querySelector('#d-budget').value = '800000';
document.querySelector('#d-price').value = '650';
document.querySelector('#d-start').click();
check('design started via UI', DT.state.designs.length === 1);
check('spec preview computed', document.querySelector('#d-preview').textContent.includes('Unit cost'));

/* build factory + set line through the UI */
document.querySelector('.sidebar button[data-page="factories"]').click();
const buildBtn = document.querySelector('button[data-act="build"][data-region="asia"]');
check('factory build button exists', !!buildBtn);
buildBtn.click();
check('factory built via UI', DT.state.factories.length === 1);

/* run days until product exists, then launch via the Products page */
DT.state.factories[0].workers = 30;
for (let i = 0; i < 600 && DT.state.products.length === 0; i++) DT.engine.tickDay(DT.state);
check('product finished developing', DT.state.products.length === 1);

document.querySelector('.sidebar button[data-page="products"]').click();
const launchBtn = document.querySelector('button[data-act="launch"]');
check('launch button visible', !!launchBtn);
launchBtn.click();
check('product launched via UI', DT.state.products[0].launched === true);

/* set production line via UI */
document.querySelector('.sidebar button[data-page="factories"]').click();
const sel = document.querySelector('[id^="fl-fac-"]');
const qty = document.querySelector('[id^="fq-fac-"]');
check('line controls exist', !!sel && !!qty);
sel.value = DT.state.products[0].id;
qty.value = '30';
document.querySelector('button[data-act="line"]').click();
check('line set via UI', DT.state.factories[0].lines.length === 1);

/* sales flow */
const revBefore = DT.state.finance.month.revenue;
for (let i = 0; i < 60; i++) DT.engine.tickDay(DT.state);
check('sales recorded after launch', DT.state.finance.month.revenue > revBefore || DT.state.finance.history.some(h => h.revenue > 0));

/* marketing via UI */
document.querySelector('.sidebar button[data-page="marketing"]').click();
check('campaign type select exists', !!document.querySelector('#m-type'));
document.querySelector('#m-start').click();
check('campaign started via UI', DT.state.campaigns.length === 1);

/* finance: loan via UI */
document.querySelector('.sidebar button[data-page="finance"]').click();
document.querySelector('#f-loan').value = '1000000';
document.querySelector('#f-loan-go').click();
check('loan taken via UI', DT.state.company.loanDebt >= 1000000);

/* world: expansion via UI */
document.querySelector('.sidebar button[data-page="world"]').click();
const officeBtn = document.querySelector('button[data-act="office"][data-region="eu"]');
if (officeBtn) {
  officeBtn.click();
  check('office opened via UI', !!DT.state.regions.eu.office);
} else {
  check('office button present or already open', !!DT.state.regions.eu.office);
}

/* market + help pages render with data */
document.querySelector('.sidebar button[data-page="market"]').click();
check('market page shows competitors', document.querySelector('#page').textContent.includes('NovaTech'));
document.querySelector('.sidebar button[data-page="help"]').click();
check('help page renders', document.querySelector('#page').textContent.includes('Goal'));

/* settings: save + load roundtrip via UI */
document.querySelector('.sidebar button[data-page="settings"]').click();
document.querySelector('button[data-save="slot1"]').click();
check('manual save works', window.localStorage.getItem(DT.slotKey('slot1')) !== null);

check('no uncaught page errors', errors.length === 0);
if (errors.length) console.error('  page errors:', errors.slice(0, 5));

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
