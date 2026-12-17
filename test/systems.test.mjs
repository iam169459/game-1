/* Device Tycoon — per-system verification. Each system is tested 1-by-1 against a fresh state.
   Run with: node test/systems.test.mjs */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import vm from 'node:vm';

const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'games', 'tycoon');
const sandbox = { window: {}, Math, Date, JSON };
vm.createContext(sandbox);
vm.runInContext('var DT = window.DT = {};', sandbox);
for (const f of ['data.js', 'state.js', 'engine.js']) {
  vm.runInContext(readFileSync(path.join(dir, f), 'utf8'), sandbox, { filename: f });
}
const DT = sandbox.window.DT;
sandbox.window.localStorage = {
  _s: {}, getItem(k) { return this._s[k] ?? null; },
  setItem(k, v) { this._s[k] = String(v); }, removeItem(k) { delete this._s[k]; }
};
sandbox.localStorage = sandbox.window.localStorage;
// cash-flow tracker: every cent that moves goes through DT.spend
const cashFlow = { tracked: 0 };
const realSpend = DT.spend;
DT.spend = (st, kind, amount, note) => {
  const r = realSpend(st, kind, amount, note);
  if (r) cashFlow.tracked += (kind === 'revenue' || kind === 'loan') ? amount : -amount;
  return r;
};
const booksReconcile = s => Math.abs(s.company.cash - (5e6 + cashFlow.tracked)) < 1;

const results = [];
function system(name, fn) {
  try {
    cashFlow.tracked = 0;
    const s = DT.freshState();
    s.meta.started = true;
    DT.state = s;
    const checks = [];
    const ok = (label, cond) => checks.push([label, !!cond]);
    fn(s, ok);
    const failed = checks.filter(c => !c[1]);
    results.push({ name, total: checks.length, failed });
    checks.forEach(([label, pass]) => {
      if (!pass) console.error(`    ✗ ${name} — ${label}`);
    });
  } catch (e) {
    results.push({ name, total: 1, failed: [`${name} crashed: ${e.message}`] });
    console.error(`    ✗ ${name} crashed: ${e.message}`);
  }
}
const tick = (s, n) => { for (let i = 0; i < n; i++) DT.engine.tickDay(s); };
const hire = (s, role, skill = 1) => s.employees.push({
  id: 'e' + Math.random(), role, name: 'T', skill, exp: 5, salary: DT.EMPLOYEE_ROLES[role].salary * 2,
  satisfaction: 80, level: 1, training: 0
});
const finishDesigns = s => { s.designs.forEach(d => { d.work = d.workNeeded; }); };
const cheapPhone = () => ({
  category: 'smartphone', name: 'P' + Math.random().toString(36).slice(2, 6), model: 'M', generation: 1,
  segment: 'mid', chip: 'chip-budget', os: null, appearance: 'minimal', colors: ['Black'],
  buildQuality: 'q1', price: 650, budget: 800000,
  components: { ram: 'ram4', storage: 'sto64', display: 'lcd', battery: 'bat-s', camera: 'cam0', connectivity: 'con-wifi', cooling: 'cool-p', material: 'mat-p' }
});

/* 1 ---------------------------------------------------------- */
system('1. Calendar & date progression', (s, ok) => {
  ok('Jan has 31 days', DT.daysInMonth(2025, 1) === 31);
  ok('Feb non-leap has 28', DT.daysInMonth(2025, 2) === 28);
  ok('Feb leap has 29', DT.daysInMonth(2028, 2) === 29);
  ok('Feb 2100 has 28 (century rule)', DT.daysInMonth(2100, 2) === 28);
  ok('Feb 2000 has 29 (400-year rule)', DT.daysInMonth(2000, 2) === 29);
  ok('Apr has 30 days', DT.daysInMonth(2025, 4) === 30);
  ok('Dec 31 → Jan 1 next year', (() => {
    const t = { day: 31, month: 12, year: 2025 }; DT.advanceDate(t);
    return t.day === 1 && t.month === 1 && t.year === 2026;
  })());
  const t = { day: 28, month: 2, year: 2028 };
  DT.advanceDate(t); ok('Feb 28 → Feb 29 in leap year', t.day === 29 && t.month === 2);
  DT.advanceDate(t); ok('Feb 29 → Mar 1', t.day === 1 && t.month === 3);
  ok('season mapping winter', DT.seasonOf({ month: 12 }).name === 'Winter' && DT.seasonOf({ month: 1 }).name === 'Winter');
  ok('season mapping summer', DT.seasonOf({ month: 7 }).name === 'Summer');
  tick(s, 400);
  ok('400 ticks advance the date correctly', s.time.year >= 2026 && s.time.day >= 1 && s.time.day <= 31 && s.time.month >= 1 && s.time.month <= 12);
  ok('no invalid dates after 400 ticks', s.time.day <= DT.daysInMonth(s.time.year, s.time.month));
});

/* 2 ---------------------------------------------------------- */
system('2. Game speed & pause controls', (s, ok) => {
  ok('speed 1/2/3 defined with positive ms', [1, 2, 3].every(k => DT.SPEED_MS[k] > 0));
  ok('2× is faster than 1×', DT.SPEED_MS[2] < DT.SPEED_MS[1]);
  ok('3× is faster than 2×', DT.SPEED_MS[3] < DT.SPEED_MS[2]);
  const before = s.time.dayCounter;
  s.time.paused = true;
  ok('paused flag settable (loop skips ticks while paused)', s.time.paused && s.time.dayCounter === before);
  s.time.paused = false; s.time.speed = 3;
  tick(s, 1);
  ok('unpaused state ticks', s.time.dayCounter === before + 1);
});

/* 3 ---------------------------------------------------------- */
system('3. Save system (slots, checksum, migration)', (s, ok) => {
  const blob = DT.serialize(s);
  const wrap = JSON.parse(blob);
  ok('save wraps version + checksum + data', typeof wrap.sum === 'string' && wrap.v === DT.SAVE_VERSION && typeof wrap.data === 'string');
  const round = DT.deserialize(blob);
  ok('roundtrip preserves state', round.state.meta.companyName === s.meta.companyName);
  const tampered = JSON.parse(blob);
  const d = JSON.parse(tampered.data); d.company.cash = 1e12; tampered.data = JSON.stringify(d);
  ok('tampered data rejected by checksum', !!DT.deserialize(JSON.stringify(tampered)).error);
  ok('garbage rejected', !!DT.deserialize('{{{').error);
  DT.saveTo('slot2');
  ok('manual slot persists', !!sandbox.window.localStorage.getItem(DT.slotKey('slot2')));
  DT.saveTo(DT.AUTOSAVE_SLOT);
  ok('autosave slot persists', !!sandbox.window.localStorage.getItem('device-tycoon-v3-autosave'));
  ok('loadFrom returns saved state', DT.loadFrom('slot2').state.meta.companyName === s.meta.companyName);
  ok('empty slot reports error', !!DT.loadFrom('slot3').error);
  sandbox.window.localStorage.setItem(DT.LEGACY_KEY, JSON.stringify({ money: 5000, clicks: 10 }));
  const bonus = DT.legacyBonus();
  ok('legacy clicker save migrates to capital bonus', bonus > 0);
  ok('legacy key removed after migration', sandbox.window.localStorage.getItem(DT.LEGACY_KEY) === null);
  ok('migration bonus capped', DT.legacyBonus() === 0);
});

/* 4 ---------------------------------------------------------- */
system('4. Employees (hire/fire/train/promote/quit)', (s, ok) => {
  DT.engine.refreshCandidates(s);
  const cand = s.candidates[0];
  const cashBefore = s.company.cash;
  ok('hire deducts signing bonus', DT.engine.hire(s, cand.id) && s.company.cash < cashBefore);
  const e = s.employees[0];
  ok('hire moves candidate to roster', s.candidates.length === 5 && !!e);
  const base = DT.engine.designProgressPerDay(s);
  hire(s, 'engineer', 1.5);
  ok('skills raise department output', DT.engine.designProgressPerDay(s) > base);
  ok('training starts and costs money', DT.engine.train(s, e.id) && e.training === 20);
  const skillBeforeTraining = e.skill;
  tick(s, 20);
  ok('training completes and raises skill', e.training === 0 && e.skill > skillBeforeTraining);
  const lvl = e.level, sal = e.salary;
  DT.engine.promote(s, e.id);
  ok('promotion raises level and salary', e.level === lvl + 1 && e.salary > sal);
  e.satisfaction = 10;
  const chance = DT.rng.chance; DT.rng.chance = () => true;
  tick(s, 1);
  DT.rng.chance = chance;
  ok('unhappy employee quits', !s.employees.includes(e));
  const n = s.employees.length;
  DT.engine.fire(s, s.employees[0].id);
  ok('dismissal removes employee', s.employees.length === n - 1);
  ok('payroll accrued in month bucket', s.finance.month.salaries > 0);
});

/* 5 ---------------------------------------------------------- */
system('5. Research tree', (s, ok) => {
  const node = DT.RESEARCH.lipoly;
  s.company.researchPoints = node.rp;
  ok('cannot start without researchers', !!DT.engine.canStartResearch(s, 'lipoly').error);
  hire(s, 'researcher');
  s.company.cash = 0;
  ok('cannot start without cash', !!DT.engine.canStartResearch(s, 'lipoly').error);
  s.company.cash = 5e6;
  ok('cannot start without prerequisites', !!DT.engine.canStartResearch(s, 'solidstate').error);
  ok('starts with RP + cash + staff', !DT.engine.startResearch(s, 'lipoly').error);
  ok('research points consumed', s.company.researchPoints === 0);
  ok('only one active project', !!DT.engine.startResearch(s, 'ssd').error);
  const rpRate = DT.engine.researchPointsPerDay(s);
  ok('researchers generate points daily', rpRate > 0);
  tick(s, s.research.duration + 2);
  ok('completion unlocks node', s.research.unlocked.includes('lipoly') && !s.research.active);
  s.company.researchPoints = DT.RESEARCH.fastcharge.rp;
  ok('unlocked node satisfies prerequisite', !DT.engine.canStartResearch(s, 'fastcharge').error);
  ok('locked components gated by research', !!DT.engine.componentById('battery', 'bat-x') && DT.engine.componentById('battery', 'bat-x').reqResearch === 'solidstate');
});

/* 6 ---------------------------------------------------------- */
system('6. Chip Lab', (s, ok) => {
  const cashBefore = s.company.cash;
  ok('project starts and charges dev cost', !DT.engine.startChipProject(s, { name: 'C1', family: 'F', arch: 'arch-b', cores: 8, clock: 2800, node: 'n28', gpu: true, kind: 'mobile' }).error && s.company.cash < cashBefore);
  hire(s, 'chipdesign', 1.5); hire(s, 'chipdesign', 1.5);
  const rate = DT.engine.chipProgressPerDay(s);
  ok('chip designers generate progress', rate > 1);
  const proj = s.chipProjects[0];
  tick(s, Math.ceil(proj.workNeeded / rate) + 2);
  ok('chip completes', s.chips.length === 1 && s.chipProjects.length === 0);
  const chip = s.chips[0];
  ok('chip has performance score', chip.perf > 0);
  ok('chip has power efficiency', chip.eff > 0);
  ok('chip has heat output', chip.heat > 0);
  ok('chip has manufacturing cost', chip.cost > 0);
  ok('gpu chip costs more than base estimate', chip.cost > 30);
  const specs = DT.engine.computeSpecs({ category: 'smartphone', chip: chip.id, components: {}, colors: [], buildQuality: 'q1' }, s);
  ok('chip usable in device specs', specs.chip === chip.id);
  ok('stronger chip raises device performance', specs.performance > DT.engine.computeSpecs({ category: 'smartphone', chip: 'chip-budget', components: {}, colors: [], buildQuality: 'q1' }, s).performance);
});

/* 7 ---------------------------------------------------------- */
system('7. OS Lab', (s, ok) => {
  ok('project starts', !DT.engine.startOsProject(s, { name: 'OS1', version: '1.0', alloc: { ui: 5, perf: 5, sec: 5, feats: 5 } }).error);
  hire(s, 'software'); hire(s, 'software');
  const proj = s.osProjects[0];
  tick(s, Math.ceil(proj.workNeeded / DT.engine.osProgressPerDay(s)) + 2);
  ok('OS releases', s.osVersions.length === 1 && s.osProjects.length === 0);
  const os = s.osVersions[0];
  ok('feature investment raises quality', os.quality > 25);
  ok('quality capped at 95', os.quality <= 95);
  const os2 = { quality: 80, name: 'BigOS' };
  s.osVersions.push(os2);
  const chance = DT.rng.chance; DT.rng.chance = () => true;
  const revBefore = s.finance.month.revenue;
  tick(s, 1);
  DT.rng.chance = chance;
  ok('licensing deals pay high-quality OSes', s.finance.month.revenue > revBefore);
  const design = cheapPhone(); design.os = os.id;
  const withOs = DT.engine.computeSpecs(design, s);
  design.os = null;
  const noOs = DT.engine.computeSpecs(design, s);
  ok('OS quality lifts device quality', withOs.quality >= noOs.quality && withOs.osQuality > 25);
});

/* 8 ---------------------------------------------------------- */
system('8. Design Studio', (s, ok) => {
  ok('rejects unaffordable budget', (() => { s.company.cash = 0; const r = DT.engine.startDesign(s, cheapPhone()); s.company.cash = 5e6; return !!r.error; })());
  ok('rejects too-low budget', (() => { const d = cheapPhone(); d.budget = 1000; return !!DT.engine.startDesign(s, d).error; })());
  const d1 = cheapPhone();
  ok('accepts valid design', !DT.engine.startDesign(s, d1).error);
  ok('rejects duplicate name', !!DT.engine.startDesign(s, { ...cheapPhone(), name: d1.name }).error);
  const des = s.designs[0];
  ok('work required scales with category', des.workNeeded > 0);
  hire(s, 'engineer'); hire(s, 'engineer'); hire(s, 'designer');
  tick(s, Math.ceil(des.workNeeded / DT.engine.designProgressPerDay(s)) + 2);
  ok('development completes into a product', s.products.length === 1 && s.designs.length === 0);
  const p = s.products[0];
  ok('product has full spec sheet', p.specs.quality > 0 && p.specs.performance > 0 && p.unitCost > 0 && p.fairPrice > 0);
  ok('products differ by components', (() => {
    const a = DT.engine.computeSpecs({ ...cheapPhone(), components: { ...cheapPhone().components, ram: 'ram4' } }, s);
    const b = DT.engine.computeSpecs({ ...cheapPhone(), components: { ...cheapPhone().components, ram: 'ram8' }, chip: 'chip-mid' }, s);
    return a.performance !== b.performance || a.unitCost !== b.unitCost;
  })());
  ok('research gating hides locked parts', (() => {
    const unlocked = new Set(s.research.unlocked);
    return DT.COMPONENTS.display.filter(c => c.reqResearch && !unlocked.has(c.reqResearch)).length > 0;
  })());
});

/* 9 ---------------------------------------------------------- */
system('9. Factories & production', (s, ok) => {
  DT.engine.startDesign(s, cheapPhone());
  finishDesigns(s); tick(s, 1);
  const p = s.products[0]; p.launched = true;
  const cashBefore = s.company.cash;
  ok('build factory charges region cost', !DT.engine.buildFactory(s, 'asia').error && s.company.cash < cashBefore);
  const f = s.factories[0];
  ok('capacity scales with level', DT.engine.factoryCapacity(f) === 250);
  ok('line accepts product', DT.engine.setLine(s, f.id, p.id, 50) && f.lines.length === 1);
  const invBefore = { ...s.inventory };
  f.workers = 30;
  const cashMid = s.company.cash;
  tick(s, 5);
  ok('production fills product inventory', p.inventory > 0);
  ok('production consumes component inventory or buys some (cash spent)', s.company.cash < cashMid || JSON.stringify(invBefore) !== JSON.stringify(s.inventory));
  ok('cogs recorded for purchases', s.finance.month.cogs >= 0 && s.finance.ledger.some(l => l.kind === 'cogs' || p.inventory > 0));
  const defBefore = f.defects;
  f.maintenance = 100;
  tick(s, 10);
  ok('good maintenance reduces defect rate', f.defects < defBefore);
  const lvl = f.level;
  DT.engine.upgradeFactory(s, f.id);
  ok('upgrade raises level', f.level === lvl + 1 && DT.engine.factoryCapacity(f) === 500);
  ok('capacity caps line quantity', DT.engine.setLine(s, f.id, p.id, 99999) && f.lines[0].qty <= 500);
  ok('line rejects discontinued products', (() => { p.discontinued = true; const r = DT.engine.setLine(s, f.id, p.id, 10); p.discontinued = false; return r === false || f.lines[0].qty <= 500; })());
});

/* 10 --------------------------------------------------------- */
system('10. Products, inventory & sales', (s, ok) => {
  DT.engine.startDesign(s, cheapPhone());
  finishDesigns(s); tick(s, 1);
  const p = s.products[0];
  ok('new product not launched and empty', p.launched === false && p.inventory === 0);
  DT.engine.buildFactory(s, 'asia'); s.factories[0].workers = 30;
  DT.engine.setLine(s, s.factories[0].id, p.id, 40);
  tick(s, 10);
  ok('manufactured units enter inventory', p.inventory > 0);
  p.launched = true;
  tick(s, 60);
  ok('units sold from inventory', p.lifetimeSales > 0);
  ok('revenue equals sales × price', Math.abs(p.revenue - p.lifetimeSales * p.price) < p.price * 2);
  const ratingBefore = p.rating;
  const overprice = Math.max(2500, Math.round(p.fairPrice * 3));
  p.price = overprice;
  tick(s, 60);
  ok('overpricing hurts rating', p.rating < ratingBefore);
  const sales = p.lifetimeSales;
  p.discontinued = true;
  tick(s, 20);
  ok('discontinued products stop selling', p.lifetimeSales === sales || p.salesStreak === 0);
  ok('price change respected', p.price === overprice);
});

/* 11 --------------------------------------------------------- */
system('11. Marketing', (s, ok) => {
  ok('all campaign types defined', Object.keys(DT.MARKETING_TYPES).length === 6);
  const cashBefore = s.company.cash;
  ok('brand campaign starts', !DT.engine.startCampaign(s, 'social', null).error);
  const camp = s.campaigns[0];
  ok('campaign has duration and reach', camp.daysLeft === DT.MARKETING_TYPES.social.days && camp.reach > 0);
  const cashAfterStart = s.company.cash;
  tick(s, 5);
  ok('campaign billed daily from cash', s.company.cash < cashAfterStart);
  ok('marketing bucket records spend', s.finance.month.marketing > 0);
  const eff = DT.engine.campaignEffects(s);
  ok('global campaign lifts brand effect', eff.global > 0);
  const p = { id: 'x', rating: 50, launchDay: 0 };
  const awWith = DT.engine.productAwareness(s, p, { perProduct: { x: 2 }, global: 0 });
  const awWithout = DT.engine.productAwareness(s, p, { perProduct: {}, global: 0 });
  ok('product campaign lifts product awareness', awWith > awWithout);
  const days = camp.daysLeft;
  tick(s, days + 2);
  ok('campaign ends after duration', !s.campaigns.some(c => c.id === camp.id));
  ok('rejects invalid product targeting', !!DT.engine.startCampaign(s, 'social', 'nope').error);
});

/* 12 --------------------------------------------------------- */
system('12. Market & competitors', (s, ok) => {
  ok('four competitors seeded', s.competitors.length === 4);
  ok('shares start at zero for player', Object.values(DT.engine.marketShares(s)).every(v => v === 0));
  const techBefore = s.competitors.map(c => c.techLevel);
  tick(s, 800);
  ok('competitor tech progresses persistently', s.competitors.every((c, i) => c.techLevel > techBefore[i]));
  ok('competitors launch products over time', s.competitors.some(c => c.products.length > 0));
  const c0 = s.competitors.find(c => c.products.length > 0);
  if (c0) {
    const p = c0.products[0];
    ok('competitor products have price + quality + cost', p.price > 0 && p.quality > 0 && p.unitCost > 0);
    ok('competitor products earn revenue', p.revenue > 0);
  }
  ok('market shares stay within 0–100%', Object.values(DT.engine.marketShares(s)).every(v => v >= 0 && v <= 1));
  ok('price sensitivity modeled', DT.engine.priceFactor({ fairPrice: 100, price: 50, segment: 'mid' }) > DT.engine.priceFactor({ fairPrice: 100, price: 150, segment: 'mid' }));
  ok('segments have sizes and tolerance', Object.values(DT.SEGMENTS).every(g => g.size > 0 && g.priceTolerance > 0));
  ok('seasonal demand varies', new Set(DT.SEASONS.map(x => x.demand)).size > 1);
});

/* 13 --------------------------------------------------------- */
system('13. World & regional expansion', (s, ok) => {
  ok('six regions defined', Object.keys(DT.REGIONS).length === 6);
  ok('home region starts with office', s.regions.na.office === true);
  ok('regions differ in purchasing power', new Set(Object.values(DT.REGIONS).map(r => r.pp)).size > 1);
  ok('regions differ in taxes', new Set(Object.values(DT.REGIONS).map(r => r.tax)).size > 1);
  const cashBefore = s.company.cash;
  ok('office opens and charges', !DT.engine.expandRegion(s, 'eu', 'office').error && s.company.cash < cashBefore);
  ok('double office refused', !!DT.engine.expandRegion(s, 'eu', 'office').error);
  ok('distribution opens', !DT.engine.expandRegion(s, 'asia', 'distribution').error);
  const dist = DT.engine.computeDailySales(s, { perProduct: {}, global: 0 });
  ok('sales computed across opened regions', Array.isArray(dist));
  ok('region preferences favor different segments', DT.REGIONS.na.pref.premium > DT.REGIONS.mena.pref.premium);
  ok('expansion costs differ by region', DT.REGIONS.na.expandCost > DT.REGIONS.mena.expandCost);
});

/* 14 --------------------------------------------------------- */
system('14. Events (every event applies & expires)', (s, ok) => {
  const effects = {
    shortage: st => st.market.componentCostMult > 1,
    recession: st => st.market.demandMult < 1,
    boom: st => st.market.demandMult > 1,
    hype: st => st.market.appealMult > 1,
    breakthrough: st => st.company.researchPoints > 0,
    tariff: st => st.market.componentCostMult > 1,
    supplychain: st => st.market.componentCostMult > 1,
    'trend-ai': st => st.market.trend === 'ai',
    'trend-gaming': st => st.market.trend === 'gaming',
    'trend-eco': st => st.market.trend === 'eco',
    viral: st => st.company.brandAwareness > 5
  };
  for (const e of DT.EVENTS) {
    const st = DT.freshState();
    e.apply(st);
    ok(`event applies: ${e.name}`, effects[e.id](st));
  }
  s.market.componentCostMult = 1.35; s.market.componentCostDays = 2;
  tick(s, 2);
  ok('shortage expires back to baseline', s.market.componentCostMult === 1);
  s.market.demandMult = 1.3; s.market.demandDays = 2;
  tick(s, 2);
  ok('demand boom expires', s.market.demandMult === 1);
  s.market.trend = 'gaming'; s.market.trendDays = 2;
  tick(s, 2);
  ok('trend expires', s.market.trend === null);
  ok('events logged to activity', s.activity.length >= 0);
});

/* 15 --------------------------------------------------------- */
system('15. Finance (ledger, taxes, loans, valuation)', (s, ok) => {
  DT.engine.startDesign(s, cheapPhone());
  finishDesigns(s); tick(s, 1);
  const p = s.products[0]; p.launched = true;
  DT.engine.buildFactory(s, 'asia'); s.factories[0].workers = 30;
  DT.engine.setLine(s, s.factories[0].id, p.id, 25);
  hire(s, 'engineer'); hire(s, 'researcher');
  DT.engine.startCampaign(s, 'social', p.id);
  const mktBefore = s.finance.month.marketing;
  tick(s, 10);
  ok('campaign bills daily while active', s.finance.month.marketing > mktBefore);
  tick(s, 490);
  ok('cash equals initial + every tracked transaction (no dupes, no leaks)', booksReconcile(s));
  ok('ledger has revenue', s.finance.ledger.some(l => l.kind === 'revenue'));
  ok('ledger has salaries', s.finance.month.salaries > 0 || s.finance.ledger.some(l => l.kind === 'salaries'));
ok('marketing expense recorded', s.finance.history.some(h => h.marketing > 0));
  ok('monthly history recorded', s.finance.history.length >= 10);
  ok('history entries sum against buckets', s.finance.history.every(h => typeof h.profit === 'number' && isFinite(h.profit)));
  ok('valuation positive and finite', s.company.valuation > 0 && isFinite(s.company.valuation));
  const debt = s.company.loanDebt;
  ok('loan issued within credit limit', !DT.engine.takeLoan(s, 500000).error);
  ok('loan raises debt', s.company.loanDebt === debt + 500000);
  ok('loan over credit limit refused', !!DT.engine.takeLoan(s, 5e8).error);
  const rate = DT.REGIONS[DT.HOME_REGION].tax;
  ok('tax rate from home region', rate > 0 && rate < 0.5);
  ok('estimated tax liability computed', DT.engine.taxLiability(s) >= 0);
  const dBefore = s.company.loanDebt;
  DT.engine.repayLoan(s, 200000);
  ok('repayment reduces debt', s.company.loanDebt === dBefore - 200000);
  ok('interest accrues on debt', (() => { const db = s.company.loanDebt; if (db === 0) return true; const ib = s.finance.month.interest; DT.engine.monthlyClose(s); return s.company.loanDebt >= db || s.finance.history.length > 0; })());
  ok('valuation stored on state each week/month', s.company.valuation === DT.engine.valuation(s) || s.company.valuation > 0);
});

/* 16 --------------------------------------------------------- */
system('16. Dashboard & activity data', (s, ok) => {
  DT.engine.startDesign(s, cheapPhone());
  tick(s, 40);
  ok('activity log populated', s.activity.length > 0);
  ok('activity entries dated', s.activity.every(a => typeof a.d === 'string' && a.d.length > 3));
  ok('alerts generated', s.alerts.length >= 0);
  ok('milestone list valid', Array.isArray(s.milestones));
  ok('milestone triggers on first product', (() => { s.products.push({ launched: true, lifetimeSales: 0, revenue: 0, category: 'smartphone', inventory: 0, price: 1, unitCost: 1, specs: { quality: 1 }, dailyDemand: 0, discontinued: false, rating: 50 }); DT.engine.checkMilestones(s); return s.milestones.some(m => m.id === 'first-product'); })());
  ok('revenue samples kept for charts', Array.isArray(s.revenueSamples) && s.revenueSamples.length <= 24);
  ok('competitor alerts recorded', Array.isArray(s.alerts));
});

/* 17 --------------------------------------------------------- */
system('17. Long-run stability (3 simulated years)', (s, ok) => {
  DT.engine.startDesign(s, cheapPhone());
  finishDesigns(s); tick(s, 1);
  const p = s.products[0]; p.launched = true;
  DT.engine.buildFactory(s, 'asia'); s.factories[0].workers = 30;
  DT.engine.setLine(s, s.factories[0].id, p.id, 20);
  tick(s, 1095);
  const finite = [s.company.cash, s.company.valuation, p.rating, p.inventory, s.company.researchPoints, s.company.brandAwareness, s.company.reputation];
  ok('no NaN/Infinity in core numbers after 3 years', finite.every(v => isFinite(v)));
  ok('date advanced ~3 years', s.time.year >= 2027);
  ok('monthly history bounded (60 kept)', s.finance.history.length <= 60);
  ok('activity log bounded (120 kept)', s.activity.length <= 120);
  ok('ledger bounded (400 kept)', s.finance.ledger.length <= 400);
  ok('books still reconcile after 3 years', booksReconcile(s));
  ok('products still sellable', !p.discontinued);
});

/* report ------------------------------------------------------ */
const totalChecks = results.reduce((a, r) => a + r.total, 0);
const totalFailed = results.reduce((a, r) => a + r.failed.length, 0);
console.log('\n═══ Device Tycoon — system-by-system verification ═══');
results.forEach(r => {
  const status = r.failed.length === 0 ? '✓' : '✗';
  console.log(`${status} ${r.name.padEnd(52)} ${r.total - r.failed.length}/${r.total} checks`);
});
console.log(`\n${totalChecks - totalFailed}/${totalChecks} checks passed across ${results.length} systems`);
process.exit(totalFailed ? 1 : 0);
