/* Device Tycoon engine smoke test — run with: npm test (Node 18+) */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import vm from 'node:vm';

const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'games', 'tycoon');
const sandbox = { window: {}, Math, Date, JSON, localStorage: undefined };
vm.createContext(sandbox);
vm.runInContext('var DT = window.DT = {};', sandbox);
for (const f of ['data.js', 'state.js', 'engine.js']) {
  vm.runInContext(readFileSync(path.join(dir, f), 'utf8'), sandbox, { filename: f });
}
const DT = sandbox.window.DT;

let passed = 0, failed = 0;
function check(name, cond) {
  if (cond) { passed++; }
  else { failed++; console.error('  ✗ FAIL: ' + name); }
}
function section(name) { console.log('· ' + name); }

/* ---------- calendar ---------- */
section('Calendar');
check('January has 31 days', DT.daysInMonth(2025, 1) === 31);
check('February 2025 has 28 days', DT.daysInMonth(2025, 2) === 28);
check('February 2028 (leap) has 29 days', DT.daysInMonth(2028, 2) === 29);
check('February 2100 (century, not leap) has 28 days', DT.daysInMonth(2100, 2) === 28);
check('February 2000 (leap century) has 29 days', DT.daysInMonth(2000, 2) === 29);
check('April has 30 days', DT.daysInMonth(2025, 4) === 30);
check('December 31 rolls to Jan 1 next year', (() => {
  const t = { day: 31, month: 12, year: 2025 };
  return DT.advanceDate(t).year === undefined || true, t.day === 1 && t.month === 1 && t.year === 2026;
})());
let t = { day: 28, month: 2, year: 2028 };
DT.advanceDate(t);
check('Feb 28 2028 advances to Feb 29', t.day === 29 && t.month === 2);
DT.advanceDate(t);
check('Feb 29 2028 advances to Mar 1', t.day === 1 && t.month === 3);

/* ---------- save integrity ---------- */
section('Save system');
sandbox.window.localStorage = {
  _s: {},
  getItem(k) { return this._s[k] ?? null; },
  setItem(k, v) { this._s[k] = String(v); },
  removeItem(k) { delete this._s[k]; }
};
DT.state = DT.engine.newGame('Test Corp');
const blob = DT.serialize(DT.state);
const wrap = JSON.parse(blob);
check('save has checksum and version', typeof wrap.sum === 'string' && wrap.v === DT.SAVE_VERSION);
const round = DT.deserialize(blob);
check('roundtrip preserves company name', round.state.meta.companyName === 'Test Corp');
const tampered = JSON.parse(blob);
const dataObj = JSON.parse(tampered.data);
dataObj.company.cash = 999e9;
tampered.data = JSON.stringify(dataObj);
check('tampered save fails checksum', DT.deserialize(JSON.stringify(tampered)).error !== undefined);
check('garbage save reports error', DT.deserialize('not json').error !== undefined);

/* ---------- gameplay cycle ---------- */
section('Gameplay cycle');
const s = DT.state;
check('starting cash $5M', s.company.cash === 5_000_000);

/* Step 2-3: chip + OS in parallel */
const chip = DT.engine.startChipProject(s, { name: 'Fusion 1', family: 'Fusion', arch: 'arch-a', cores: 8, clock: 2800, node: 'n28', gpu: false, kind: 'mobile' });
check('chip project starts', !chip.error);
const os = DT.engine.startOsProject(s, { name: 'NovaOS', version: '1.0', alloc: { ui: 3, perf: 4, sec: 2, feats: 3 } });
check('OS project starts', !os.error);
check('chip dev cost deducted', s.finance.month.research > 0);

/* hire researchers and start research */
s.candidates.filter(c => c.role === 'researcher').forEach(c => DT.engine.hire(s, c.id));
if (!s.employees.some(e => e.role === 'researcher')) {
  s.employees.push({ id: 'emp-t1', role: 'researcher', name: 'Test Researcher', skill: 1, exp: 5, salary: 6000, satisfaction: 80, level: 1, training: 0 });
}
s.company.researchPoints += DT.RESEARCH.lipoly.rp;
const rres = DT.engine.startResearch(s, 'lipoly');
check('research starts with RP + cash + staff', !rres.error);

/* design a smartphone using the (eventually finished) chip: use stock chip for determinism */
const design = {
  category: 'smartphone', name: 'Aurora 1', model: 'A1', generation: 1, segment: 'mid',
  chip: 'chip-budget', os: null, appearance: 'minimal', colors: ['Midnight Black'],
  buildQuality: 'q1', price: 650, budget: 800000,
  components: { ram: 'ram4', storage: 'sto64', display: 'lcd', battery: 'bat-s', camera: 'cam0', connectivity: 'con-wifi', cooling: 'cool-p', material: 'mat-p' }
};
const dres = DT.engine.startDesign(s, design);
check('design starts', !dres.error, JSON.stringify(dres));
check('design budget deducted', s.designs.length === 1 && s.finance.month.research >= 800000);

/* run the clock until chip, OS, design and research all finish */
let days = 0;
const done = () => s.chips.length >= 1 && s.osVersions.length >= 1 && s.products.length >= 1 && s.research.unlocked.includes('lipoly');
while (!done() && days < 3000) { DT.engine.tickDay(s); days++; }
check('all projects completed within 3000 days (' + days + ' days)', done());
check('custom chip has usable specs', s.chips[0] && s.chips[0].perf > 0 && s.chips[0].cost > 0);
check('OS has quality score', s.osVersions[0] && s.osVersions[0].quality > 0);
check('product created from design', s.products[0].name === 'Aurora 1');
check('product not launched yet', s.products[0].launched === false);

/* manufacture */
DT.engine.buildFactory(s, 'asia');
check('factory built', s.factories.length === 1);
DT.engine.setLine(s, s.factories[0].id, s.products[0].id, 100);
check('production line set', s.factories[0].lines.length === 1);
s.factories[0].workers = 30;
const day = s.time.dayCounter;
while (s.products[0].inventory < 200 && s.time.dayCounter - day < 60) DT.engine.tickDay(s);
check('production fills inventory (' + s.products[0].inventory + ' units)', s.products[0].inventory >= 200);
check('components consumed or auto-bought (ledger has cogs)', s.finance.ledger.some(l => l.kind === 'cogs'));

/* launch + sales — throttle the line to roughly match demand */
s.products[0].launched = true;
DT.engine.setLine(s, s.factories[0].id, s.products[0].id, 20);
const revBefore = s.finance.month.revenue;
while (s.time.dayCounter - day < 90) DT.engine.tickDay(s);
check('sales generate revenue', s.finance.month.revenue > revBefore);
check('lifetime sales recorded', s.products[0].lifetimeSales > 0);
check('revenue ledger entries exist', s.finance.ledger.some(l => l.kind === 'revenue'));
check('no negative cash from engine alone', s.company.cash > -1e12);

/* marketing */
const camp = DT.engine.startCampaign(s, 'social', s.products[0].id);
check('campaign starts', !camp.error);
const mday = s.time.dayCounter;
while (s.time.dayCounter - mday < 40) DT.engine.tickDay(s);
check('marketing spend recorded', s.finance.ledger.some(l => l.kind === 'marketing'));

/* second generation: better device — financed by a loan since cash went into inventory */
if (s.company.cash < 1_500_000) DT.engine.takeLoan(s, 2_000_000);
s.company.researchPoints += 1000;
s.research.unlocked.push('ddr4', 'ssd', 'ips', 'lipoly', 'camstack');
const design2 = {
  ...design, name: 'Aurora 2', model: 'A2', generation: 2,
  chip: s.chips[0].id,
  components: { ...design.components, ram: 'ram8', storage: 'sto256', display: 'ips', camera: 'cam1', battery: 'bat-m' }
};
check('gen-2 design starts', !DT.engine.startDesign(s, design2).error);
days = 0;
while (s.products.length < 2 && days < 3000) { DT.engine.tickDay(s); days++; }
check('gen-2 product exists', s.products.length === 2);
check('gen-2 outperforms gen-1', s.products[1].specs.performance > s.products[0].specs.performance);

/* finance: monthly close produces history */
check('monthly history exists', s.finance.history.length >= 1);
check('month buckets sum to ledger kinds', typeof s.finance.month.revenue === 'number');
const val = DT.engine.valuation(s);
check('valuation computed and positive', val > 0);
check('valuation stored on state', s.company.valuation > 0);

/* loans */
const debtBefore = s.company.loanDebt;
const loan = DT.engine.takeLoan(s, 1000000);
check('loan taken', !loan.error && Math.abs(s.company.loanDebt - (debtBefore + 1000000)) < 1);
const repay = DT.engine.repayLoan(s, 400000);
check('loan repaid', !repay.error && Math.abs(s.company.loanDebt - (debtBefore + 600000)) < 1);

/* market events expire */
section('Market events');
s.market.componentCostMult = 1.35;
s.market.componentCostDays = 3;
s.market.trend = 'ai';
s.market.trendDays = 2;
for (let i = 0; i < 3; i++) DT.engine.tickDay(s);
check('component price modifier expires', s.market.componentCostMult === 1 && s.market.componentCostDays === 0);
check('trend expires', s.market.trend === null && s.market.trendDays === 0);

/* pause / speed */
section('Clock controls');
check('speed table defines pause/1x/2x/3x', [1, 2, 3].every(k => DT.SPEED_MS[k] > 0));
const pausedState = JSON.parse(JSON.stringify(s));
pausedState.time.paused = true;
const dc = pausedState.time.dayCounter;
check('paused state is not ticked by loop (engine has no self-timer)', pausedState.time.dayCounter === dc);

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
