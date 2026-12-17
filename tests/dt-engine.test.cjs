// Headless simulation test for Device Tycoon (Phase 14)
// Runs the engine without a DOM and plays a scripted strategy.
'use strict';
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const window = { DT_DATA: null, DT_ENGINE: null };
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

let failures = 0;
let s = null;
const check = (name, cond, detail) => {
  if (cond) console.log('  ✔ ' + name + (detail ? ' — ' + detail : ''));
  else { failures++; console.log('  ✘ FAIL: ' + name + (detail ? ' — ' + detail : '')); }
};

console.log('== Phase 1: game foundation ==');
E.on('notify', () => {});
E.newGame('TestCorp', 3, 'standard');
s = E.state;
check('state created with starting money', s.money === 600000, '$' + s.money);
check('3 regions unlocked at start', s.regionsUnlocked.length === 3);
E.setSpeed(1);
check('speed 1 → timer running', E.timer !== null);
E.setSpeed(4); E.setSpeed(2); E.setSpeed(0);
check('pause works', s.time.paused && E.timer === null);
E.setSpeed(1);
check('date advances', (E.dateLabel().length > 0));

// manual save / load roundtrip
s.designs.push({ id: 'dsn_x', type: 'smartphone', name: 'RoundTrip', parts: { processor: 'p_a2', ram: 'r_2', storage: 's_2', display: 'd_2', battery: 'b_2', camera: 'c_2', materials: 'm_2', connectivity: 'w_2', os: 'os:stock' }, perf: 40, quality: 50, appeal: 45, createdAt: 1 });
E.saveTo(1);
const moneyBefore = s.money;
s.money = 1;
E.loadFrom(1);
s = E.state;
check('manual save/load restores money', E.state.money === moneyBefore, '$' + E.state.money);
check('save roundtrip keeps designs', s.designs.some(d => d.name === 'RoundTrip'));
E.setSpeed(1);
// invalid save rejected
global.localStorage.setItem('dtc-slot-2', '{not json');
const r2 = E.loadFrom(2);
check('corrupted save rejected + removed', !r2.ok && !global.localStorage.getItem('dtc-slot-2'));

console.log('== Phase 2: design studio ==');
E.state.designs = E.state.designs.filter(d => d.name !== 'RoundTrip');
const parts1 = { processor: 'p_a2', ram: 'r_2', storage: 's_2', display: 'd_2', battery: 'b_2', camera: 'c_2', materials: 'm_2', connectivity: 'w_2', os: 'os:stock' };
const stats1 = E.computeDesign('smartphone', parts1);
check('design stats computed', stats1 && stats1.perf > 20 && stats1.perf < 80, JSON.stringify(stats1));
check('P2: power draw computed', stats1.power > 0 && stats1.power < 140, 'power ' + stats1.power);
check('P2: battery life computed', stats1.batteryLife > 0, stats1.batteryLife + ' h');
const cost1 = E.deviceCost({ type: 'smartphone', parts: parts1, ...stats1 });
check('unit cost computed', cost1 > 80 && cost1 < 400, '$' + cost1);
// better parts → better value
const parts2 = { processor: 'p_a4', ram: 'r_3', storage: 's_3', display: 'd_3', battery: 'b_3', camera: 'c_3', materials: 'm_3', connectivity: 'w_3', os: 'os:licensed' };
const stats2 = E.computeDesign('smartphone', parts2);
check('better components give better stats', stats2.perf > stats1.perf && stats2.quality > stats1.quality);
// P2: cooling reduces power draw
const lapBase = { processor: 'p_a4', ram: 'r_3', storage: 's_3', display: 'd_3', battery: 'b_3', materials: 'm_3', connectivity: 'w_3', cooling: 'k_1', os: 'os:stock' };
const lapWeak = E.computeDesign('laptop', lapBase);
const lapStrong = E.computeDesign('laptop', { ...lapBase, cooling: 'k_4' });
check('P2: better cooling lowers power draw', lapStrong.power < lapWeak.power, `${lapStrong.power} < ${lapWeak.power}`);
// P2: appearance & colors raise appeal
const withMeta = E.computeDesign('smartphone', parts1, { appearance: 'luxury', colors: ['Midnight Black', 'Ocean Blue', 'Rose Pink'] });
check('P2: appearance & colors raise appeal', withMeta.appeal > stats1.appeal, `${withMeta.appeal} > ${stats1.appeal}`);
E.state.designs.push({ id: 'dsn_1', type: 'smartphone', name: 'TestOne', parts: parts1, createdAt: 1, ...stats1 });
E.state.designs.push({ id: 'dsn_2', type: 'smartphone', name: 'TestPro', parts: parts2, createdAt: 1, ...stats2 });

console.log('== Phase 5+9: factory, production, launch, sales ==');
const rf = E.buildFactory('asia', 'Test Works', 2);
check('factory built', rf.ok && E.state.factories.length === 1, 'money now $' + E.state.money);
const f = E.state.factories[0];
E.hireWorkerBatch(f.id, 12);
check('workers hired', E.state.employees.filter(e => e.role === 'worker').length === 12);
const launch = E.launchProduct('dsn_1', 260, null);
check('product launched', launch.ok && E.state.products.length === 1);
const job = E.addProductionJob(f.id, 'dsn_1', 3000);
check('production job queued', job.ok && f.jobs.length === 1);

// run 60 days: production + sales should occur
let sawSale = false, sawProduction = false;
for (let i = 0; i < 60; i++) {
  E.tick();
  const p = E.state.products[0];
  if (p.sold > 0) sawSale = true;
  if (p.units > 0 || p.sold > 0) sawProduction = true;
}
const p = E.state.products[0];
check('production happened (units built)', sawProduction, fmt(p.units) + ' units in stock');
check('sales happened (units sold)', sawSale, fmt(p.sold) + ' sold, revenue $' + Math.round(p.revenue).toLocaleString());
check('production consumed into jobs', f.jobs.length === 0 || f.jobs.every(j => j.done > 0));
check('finance month revenue recorded', E.state.finance.history.some(h => h.revenue > 0));

console.log('== Phase 6: employees ==');
E.state.candidates.forEach(c => { if (c.role === 'engineer' || c.role === 'researcher') E.hire(c.id, null); });
check('candidates hired into staff', E.state.employees.some(e => e.role === 'engineer' || e.role === 'researcher'));
const emp0 = E.state.employees.find(e => e.role === 'worker');
const satBefore = emp0.satisfaction;
for (let i = 0; i < 40; i++) E.tickEmployees();
check('employee satisfaction drifts', emp0.satisfaction !== satBefore);
const tr = E.train(emp0.id);
check('training raises skill', tr.ok);

console.log('== Phase 7: research ==');
const st1 = E.researchState('proc1');
check('tier-1 research available', st1 === 'available');
check('tier-3 research locked by prereq', E.researchState('proc3') === 'locked');
E.startResearch('proc1');
const rp = E.researchPointsPerDay();
check('research points generated by staff', rp.total > 0, rp.total + ' RP/day');
// fast-forward until complete
let researchDone = false;
for (let i = 0; i < 400 && !researchDone; i++) { E.tickProjects(); if (E.researchState('proc1') === 'done') researchDone = true; }
check('research completes', researchDone);
check('research unlocks tech tier', E.state.tech.processor >= 2);
check('new component tier unlocked', E.availableComponents('processor').some(c => c.id === 'p_a3'));
check('mod research applied (none on proc1) & tree progression possible', E.researchState('proc2') === 'available');

console.log('== Phase 3: processor development ==');
const chipDays1 = Math.round((25 + 6 * 2 + (4 - 2) * 8 + 1 * 4));
const chipR = E.startChipProject('Fusion X1', 'arm', 6, 2.8, 'n12', 'integrated', 'Fusion');
check('chip project started', chipR.ok, 'cost $' + (600000 - E.state.money > 0 ? 'ok' : 'ok'));
check('P3: family reuse shortens future chip projects', E.state.chipProjects[0].days === chipDays1, `${E.state.chipProjects[0].days} vs base ${chipDays1}`);
let chipDone = false;
for (let i = 0; i < 300 && !chipDone; i++) { E.tickProjects(); if (E.state.chips.length >= 1) chipDone = true; }
check('chip development completes', chipDone);
E.state.money = Math.max(E.state.money, 600000);
E.startChipProject('Fusion X2', 'arm', 6, 2.8, 'n12', 'integrated', 'Fusion');
check('P3: second chip in family has shorter dev time', E.state.chipProjects.some(p => p.name === 'Fusion X2' && p.days < chipDays1), (E.state.chipProjects.find(p => p.name === 'Fusion X2') || {}).days + ' < ' + chipDays1);
let chip2Done = false;
for (let i = 0; i < 300 && !chip2Done; i++) { E.tickProjects(); if (E.state.chips.length >= 2) chip2Done = true; }
check('P3: family second chip completes', chip2Done);
check('custom chip available as component', E.availableComponents('processor').some(c => c.id.startsWith('chip:')));
const chip = E.state.chips[0];
check('chip stats derived from config', chip.perf > 10 && chip.efficiency > 10, `perf ${chip.perf} eff ${chip.efficiency}`);
check('P3: chip carries gpu/heat/complexity/family', chip.gpu >= 30 && chip.heat > 0 && chip.complexity >= 1 && chip.complexity <= 10 && chip.family === 'Fusion', `gpu ${chip.gpu}, heat ${chip.heat}, cx ${chip.complexity}`);
const perfWithChip = E.computeDesign('smartphone', { ...parts2, processor: 'chip:' + chip.id });
check('custom chip influences device performance', perfWithChip && perfWithChip.perf !== stats2.perf, 'perf ' + perfWithChip.perf + ' vs ' + stats2.perf);

console.log('== P3: heat, throttling & GPU gating ==');
E.state.tech.processor = 1;
const gated = E.startChipProject('GatedChip', 'arm', 4, 2.4, 'n28', 'halo', 'Gated');
check('P3: halo GPU gated by processor research', !gated.ok && /research/i.test(gated.error), gated.error || 'allowed');
E.state.tech.processor = 4;
E.state.money = Math.max(E.state.money, 1200000);
const hotR = E.startChipProject('Inferno X1', 'x86', 16, 3.8, 'n28', 'halo', 'Inferno');
check('P3: hot flagship chip project starts', hotR.ok);
let hotDone = false;
for (let i = 0; i < 300 && !hotDone; i++) { E.tickProjects(); if (E.state.chips.some(c => c.name === 'Inferno X1')) hotDone = true; }
check('P3: hot chip completes', hotDone);
const hot = E.state.chips.find(c => c.name === 'Inferno X1');
check('P3: hot chip has high heat', hot.heat >= 90, 'heat ' + hot.heat);
const hotSmart = E.computeDesign('smartphone', { ...parts2, processor: 'chip:' + hot.id });
check('P3: hot chip throttles in fanless smartphone', hotSmart.throttle > 0, `throttle ${hotSmart.throttle}, perf ${hotSmart.perf}`);
check('P3: GPU raises device appeal', hotSmart.appeal > stats2.appeal, `${hotSmart.appeal} > ${stats2.appeal}`);
const hotLapCool = E.computeDesign('laptop', { ...lapBase, cooling: 'k_4', processor: 'chip:' + hot.id });
const hotLapWeak = E.computeDesign('laptop', { ...lapBase, cooling: 'k_1', processor: 'chip:' + hot.id });
check('P3: strong cooling throttles less than weak', hotLapCool.throttle < hotLapWeak.throttle, `${hotLapCool.throttle} < ${hotLapWeak.throttle}`);
check('P3: weak cooling still throttles hot chip', hotLapWeak.throttle > 0, 'throttle ' + hotLapWeak.throttle);

console.log('== Phase 4: OS development ==');
const osR = E.startOsProject('TestOS', 60000, 'ui');
check('OS project started', osR.ok);
E.state.employees.push({ id: 'pg1', name: 'Dev One', role: 'programmer', skill: 70, exp: 3, salary: 4400, satisfaction: 80 });
let osDone = false;
for (let i = 0; i < 400 && !osDone; i++) { E.tickProjects(); if (E.state.osReleases.length) osDone = true; }
check('OS development completes', osDone);
const os = E.state.osReleases[0];
check('OS quality computed from focus work', os.quality > 20, 'quality ' + os.quality);
check('OS available as component', E.availableComponents('os').some(c => c.id === 'os:' + os.id));
check('P4: default OS supports all device types', Array.isArray(os.compat) && os.compat.length === Object.keys(D.DEVICE_TYPES).length);
const osUpd = E.pushOsUpdate(os.id);
check('OS update bumps version & quality', osUpd.ok && os.version === '1.1' && os.quality > 20);

console.log('== P4: OS compatibility, teams & licensing ==');
const compatR = E.startOsProject('PhoneOS', 24000, 'ui', ['smartphone']);
check('P4: compat-limited OS project starts', compatR.ok);
const compatProj = E.state.osProjects.find(p => p.name === 'PhoneOS');
check('P4: compat list stored', compatProj && compatProj.compat.length === 1 && compatProj.compat[0] === 'smartphone');
check('P4: narrower compat shortens dev time', compatProj.daysNeeded === Math.round(24000 / 2500), compatProj.daysNeeded + ' days');
E.startOsProject('PadOS', 24000, 'ui', ['tablet', 'smartphone']);
let phoneOsDone = false;
for (let i = 0; i < 400 && !phoneOsDone; i++) { E.tickProjects(); if (E.state.osReleases.some(o => o.name === 'PhoneOS')) phoneOsDone = true; }
check('P4: compat-limited OS releases', phoneOsDone);
const phoneOs = E.state.osReleases.find(o => o.name === 'PhoneOS');
const misStats = E.computeDesign('tablet', { ...parts1, os: 'os:' + phoneOs.id });
check('P4: incompatible OS flagged', misStats.osMismatch === true);
const okStats = E.computeDesign('smartphone', { ...parts1, os: 'os:' + phoneOs.id });
check('P4: compatible OS unpenalized', okStats.osMismatch === false);
// programmer assignment
E.state.money = Math.max(E.state.money, 200000);
E.startOsProject('TeamOS', 24000, 'ui', ['tablet']);
const proj2 = E.state.osProjects.find(p => p.name === 'TeamOS');
E.assignProgrammer('pg1', proj2.id);
const powerAssigned = E.osProjectPower(proj2);
E.assignProgrammer('pg1', null);
const powerPool = E.osProjectPower(proj2);
check('P4: assigned programmer gives focus bonus', powerAssigned > powerPool, `${powerAssigned.toFixed(1)} > ${powerPool.toFixed(1)}`);
E.startOsProject('PadOS2', 24000, 'ui', ['tablet']);
const powerSplit = E.osProjectPower(proj2);
check('P4: unassigned programmers split across projects', powerSplit < powerPool, `${powerSplit.toFixed(1)} < ${powerPool.toFixed(1)}`);
E.state.osProjects = E.state.osProjects.filter(p => p.name !== 'PadOS2');
// licensing
check('P4: licensing requires quality 55+', !E.licenseOs(phoneOs.id).ok, E.licenseOs(phoneOs.id).error);
os.quality = 70;
const techBefore = E.state.competitors[0].techLevel;
const lic = E.licenseOs(os.id);
check('P4: licensing deal created', lic.ok && lic.monthly > 0, '$' + (lic.monthly || 0) + '/mo');
check('P4: competitors learn from licensed OS', E.state.competitors[0].techLevel > techBefore);
check('P4: double licensing rejected', !E.licenseOs(os.id).ok);
let licClosed = false;
for (let i = 0; i < 40 && !licClosed; i++) { const h0 = E.state.finance.history.length; E.tick(); if (E.state.finance.history.length > h0) licClosed = true; }
const licRow = E.state.finance.history[E.state.finance.history.length - 1];
check('P4: licensing income credited at month close', licClosed && licRow.licensing === lic.monthly, 'licensing ' + fmt(licRow.licensing || 0));
check('P4: P&L consistent with licensing', licRow.profit === licRow.revenue + licRow.licensing - licRow.cogs - licRow.marketing - licRow.rnd - licRow.salaries - licRow.upkeep - licRow.interest - licRow.tax);
E.state.osLicenses[0].monthsLeft = 1;
let expClosed = false;
for (let i = 0; i < 40 && !expClosed; i++) { const h0 = E.state.finance.history.length; E.tick(); if (E.state.finance.history.length > h0) expClosed = true; }
check('P4: licensing deal expires after term', E.state.osLicenses.length === 0);

console.log('== Phase 8: competitors ==');
for (let i = 0; i < 400; i++) E.tickCompetitors();
const releases = E.state.competitors.reduce((a, c) => a + c.products.length, 0);
check('competitors release products over time', releases >= 3, releases + ' products');
const comp = E.state.competitors[0];
check('competitor tech level evolves', comp.techLevel > 1.2, comp.techLevel.toFixed(2));
const share = E.marketShareByType('smartphone');
check('market share computed across players & competitors', share.length > 1 && Math.abs(share.reduce((a, e) => a + e.share, 0) - 1) < 0.001);
check('player present in smartphone market', share.some(e => e.player));

console.log('== Phase 9: marketing ==');
const camp = E.startCampaign('social', 'na', null);
check('campaign starts and costs money', camp.ok);
check('campaign active with days left', E.state.campaigns.length === 1 && E.state.campaigns[0].daysLeft > 0);

console.log('== Phase 11: world ==');
E.state.money = 1000000;
const ur = E.unlockRegion('sa');
check('region unlock works', ur.ok && E.state.regionsUnlocked.includes('sa'));
const ur2 = E.unlockRegion('sa');
check('cannot double-unlock region', !ur2.ok);

console.log('== Phase 10: finance ==');
E.state.finance.loans = [];
const loanR = E.takeLoan(500000);
check('loan taken', loanR.ok && E.state.finance.loans.length === 1);
const revBefore = E.state.finance.monthRevenue;
const day = E.state.time.day;
// force a month close by ticking until day 30 close
let closed = false;
for (let i = 0; i < 40 && !closed; i++) { const h0 = E.state.finance.history.length; E.tick(); if (E.state.finance.history.length > h0) closed = true; }
check('monthly financial report generated', closed);
const lastH = E.state.finance.history[E.state.finance.history.length - 1];
check('P&L internally consistent', lastH.profit === lastH.revenue + (lastH.licensing || 0) - lastH.cogs - lastH.marketing - lastH.rnd - lastH.salaries - lastH.upkeep - lastH.interest - lastH.tax, JSON.stringify(lastH));
check('salaries charged monthly', lastH.salaries > 0, fmt(lastH.salaries));
check('loan interest charged', lastH.interest > 0);
const val = E.valuation();
check('valuation computed', val > 0, '$' + val.toLocaleString());
check('company tier derived from valuation', E.companyTier().name.length > 0);

console.log('== Phase 13: save slots & migration ==');
E.setSpeed(0);
E.saveTo(3);
const snap = JSON.stringify(E.state);
E.newGame('Other', 1, 'hard');
check('new game resets state', E.state.meta.companyName === 'Other' && E.state.money === 320000);
E.loadFrom(3);
check('loading slot restores company', E.state.meta.companyName === 'TestCorp');
E.setSpeed(1);
check('autosave slot exists', E.listSaves().some(x => x.slot === 'auto' && x.exists));
// migration: simulate old version save
const old = JSON.parse(snap);
old.meta.version = 0;
global.localStorage.setItem('dtc-slot-2', JSON.stringify(old));
const mig = E.loadFrom(2);
check('old-version save migrates forward', mig.ok && E.state.meta.version === D.SAVE_VERSION);
// future version rejected
const fut = JSON.parse(snap);
fut.meta.version = 99;
global.localStorage.setItem('dtc-slot-2', JSON.stringify(fut));
check('future-version save rejected', !E.loadFrom(2).ok);

console.log('== P2: design projects ==');
E.newGame('DesCo', 0, 'standard');
const DS = E.state;
const dParts = { processor: 'p_a2', ram: 'r_2', storage: 's_2', display: 'd_2', battery: 'b_2', camera: 'c_2', materials: 'm_2', connectivity: 'w_2', os: 'os:stock' };
const dMoney0 = DS.money;
const dRes = E.startDesignProject({ type: 'smartphone', name: 'Proj One', model: 'P1', generation: 2, parts: dParts, appearance: 'minimal', colors: ['Midnight Black', 'Ocean Blue'], segment: 'premium', budget: 60000 });
check('P2: design project starts', dRes.ok);
check('P2: dev budget charged up front', DS.money === dMoney0 - 60000, '$' + DS.money);
check('P2: project days derived from budget', DS.designProjects[0].days === 12, DS.designProjects[0].days + ' days');
check('P2: missing name rejected', !E.startDesignProject({ type: 'smartphone', name: '', parts: dParts, budget: 60000 }).ok);
DS.money = 5000;
check('P2: insufficient funds rejected', !E.startDesignProject({ type: 'smartphone', name: 'Broke', parts: dParts, budget: 60000 }).ok);
DS.money = 500000;
const badParts = E.startDesignProject({ type: 'smartphone', name: 'NoComp', parts: {}, budget: 60000 });
check('P2: incomplete components rejected', !badParts.ok, badParts.error);
let designDone = false;
for (let i = 0; i < 40 && !designDone; i++) { E.tickProjects(); if (DS.designs.length) designDone = true; }
check('P2: design project completes into a design', designDone);
const dDesign = DS.designs[0];
check('P2: design carries metadata', dDesign.model === 'P1' && dDesign.generation === 2 && dDesign.segment === 'premium' && dDesign.appearance === 'minimal');
check('P2: completed design has power & battery stats', dDesign.power > 0 && dDesign.batteryLife > 0, `power ${dDesign.power}, ${dDesign.batteryLife} h`);
check('P2: polish budget lifted quality', dDesign.quality >= 30, 'quality ' + dDesign.quality);
const dSpecs = E.deviceSpecs(dDesign);
check('P2: deviceSpecs returns dims & weight', dSpecs && dSpecs.weight.includes(' g') && dSpecs.dims.length > 0, JSON.stringify(dSpecs));

console.log('== Long-run balance: scripted strategy, 24 months ==');
E.newGame('BalanceCo', 2, 'standard');
const S = E.state;
// design a decent phone
const bp = { processor: 'p_a2', ram: 'r_2', storage: 's_2', display: 'd_2', battery: 'b_2', camera: 'c_2', materials: 'm_2', connectivity: 'w_2', os: 'os:stock' };
const st = E.computeDesign('smartphone', bp);
S.designs.push({ id: 'dsn_bp', type: 'smartphone', name: 'Balance One', parts: bp, ...st });
E.buildFactory('asia', 'Plant A', 2);
E.hireWorkerBatch(S.factories[0].id, 12);
// hire staff
S.candidates.slice(0, 4).forEach(c => E.hire(c.id, null));
E.launchProduct('dsn_bp', Math.round(D.DEVICE_TYPES.smartphone.refPrice * (0.45 + E.designValue({ ...st }) / 100 * 1.15)), null);
E.addProductionJob(S.factories[0].id, 'dsn_bp', 4000);
E.setSpeed(1);
let minMoney = S.money, maxMoney = S.money;
for (let i = 0; i < 730; i++) {
  E.tick();
  if (S.factories[0].jobs.length === 0 && S.products[0].units < 1500) E.addProductionJob(S.factories[0].id, 'dsn_bp', 4000);
  minMoney = Math.min(minMoney, S.money); maxMoney = Math.max(maxMoney, S.money);
  if (S.money < -50000 && !S.finance.loans.length) E.takeLoan(300000);
}
const sold = S.products[0].sold;
const profit = S.money - 600000;
console.log(`   after 24 months: sold=${fmt(sold)} units, cash=$${Math.round(S.money).toLocaleString()}, money range [${Math.round(minMoney).toLocaleString()}, ${Math.round(maxMoney).toLocaleString()}], valuation=$${E.valuation().toLocaleString()}, tier=${E.companyTier().name}`);
check('game is playable: units sold over 2 years', sold > 20000, fmt(sold));
check('no bankruptcy death spiral (money > -$100K)', S.money > -100000, '$' + Math.round(S.money).toLocaleString());
check('simulation grew the company or stayed viable', E.valuation() > 200000, '$' + E.valuation().toLocaleString());
check('competitors kept evolving', S.competitors[0].techLevel > 1.5, S.competitors[0].techLevel.toFixed(2));
check('monthly history accumulated', S.finance.history.length >= 20, S.finance.history.length + ' months');
check('notifications generated', S.notifications.length > 5);

console.log('== P1: engine correctness & clock ==');
// B4 — real calendar
E.newGame('Cal', 0, 'standard');
E.setSpeed(1);
E.state.time.day = 27; E.state.time.month = 2;
E.tick(); E.tick(); E.tick();
check('no Feb 30 — Feb 27 rolls into Mar 2', E.state.time.month === 3 && E.state.time.day === 2, E.dateLabel());
const labels = new Set();
for (let i = 0; i < 365; i++) { E.tick(); labels.add(E.dateLabel().split(',')[0]); }
const invalid = [...labels].filter(l => /^(Feb 29|Feb 30|Feb 31|Apr 31|Jun 31|Sep 31|Nov 31)$/.test(l));
check('full year of dates contains no invalid dates', invalid.length === 0, invalid.join(', ') || 'all valid');
check('year advanced after 365+ days', E.state.time.year === 2027, E.dateLabel());
// weekly processing
E.newGame('Week', 0, 'standard');
E.setSpeed(1);
let weeks = 0;
E.on('week', () => weeks++);
for (let i = 0; i < 21; i++) E.tick();
check('weekly hook fires every 7 days', weeks === 3, weeks + ' weeks in 21 days');
check('weekday cycles 0-6', E.state.time.weekday === 3, 'weekday ' + E.state.time.weekday);

// B1/B2 — deterministic market comparison harness
function marketRun(days, opts) {
  E.newGame('Mkt', 0, 'standard');
  const S = E.state;
  const bp = { processor: 'p_a1', ram: 'r_1', storage: 's_1', display: 'd_1', battery: 'b_1', camera: 'c_1', materials: 'm_1', connectivity: 'w_1', os: 'os:stock' };
  const st = E.computeDesign('smartphone', bp);
  S.designs.push({ id: 'dsn_mkt', type: 'smartphone', name: 'Mkt One', parts: bp, ...st });
  E.launchProduct('dsn_mkt', 600, null);
  S.competitors.forEach((c, i) => {
    c.nextReleaseIn = 9999;
    c.products = i < 2 ? [{ id: 'cp' + i, type: 'smartphone', name: 'Rival' + i, value: 90, price: 480, momentum: 1.0, active: true, releasedDay: 1 }] : [];
  });
  if (opts.campaign) E.startCampaign('global', 'all', null);
  if (opts.event) S.marketEvent = { id: 'viral', name: 'Viral Review', mult: 1.0, playerBoost: 25, daysLeft: days + 5 };
  E.setSpeed(1);
  let sold = 0;
  for (let i = 0; i < days; i++) {
    S.products.forEach(p => { p.units += 100000; });
    E.tick();
    if (!opts.event && S.marketEvent) S.marketEvent = null;
    sold = S.products[0].sold;
  }
  return sold;
}
const base = marketRun(30, {});
const boosted = marketRun(30, { campaign: true });
check('B1: campaign increases sales', boosted > base * 1.03, `base ${fmt(base)} → campaign ${fmt(boosted)} (+${Math.round((boosted / base - 1) * 100)}%)`);
const viral = marketRun(30, { event: true });
check('B2: viral review event increases sales', viral > base * 1.1, `base ${fmt(base)} → viral ${fmt(viral)} (+${Math.round((viral / base - 1) * 100)}%)`);

// P2 — segment demand: budget vs flagship at identical price & specs
function segmentRun(seg) {
  E.newGame('SegCo', 0, 'standard');
  const S = E.state;
  const bp = { processor: 'p_a1', ram: 'r_1', storage: 's_1', display: 'd_1', battery: 'b_1', camera: 'c_1', materials: 'm_1', connectivity: 'w_1', os: 'os:stock' };
  const st = E.computeDesign('smartphone', bp);
  S.designs.push({ id: 'dsn_seg', type: 'smartphone', name: 'Seg One', parts: bp, segment: seg, ...st });
  E.launchProduct('dsn_seg', 480, null);
  S.competitors.forEach(c => { c.nextReleaseIn = 9999; c.products = []; });
  E.setSpeed(1);
  for (let i = 0; i < 30; i++) {
    S.products.forEach(p => { p.units += 100000; });
    E.tick();
    if (S.marketEvent) S.marketEvent = null;
  }
  return S.products[0].sold;
}
const budgetSold = segmentRun('budget');
const flagSold = segmentRun('flagship');
check('P2: budget segment outsells flagship at same price', budgetSold > flagSold * 1.5, `budget ${fmt(budgetSold)} vs flagship ${fmt(flagSold)}`);
const segMid = segmentRun('mid');
check('P2: mid segment sits between budget and flagship', segMid > flagSold && segMid < budgetSold, `mid ${fmt(segMid)}`);

// B5 — transactional component purchasing
E.newGame('Tx', 0, 'standard');
const txParts = { processor: 'p_a4', ram: 'r_3', storage: 's_3', display: 'd_3', battery: 'b_3', camera: 'c_3', materials: 'm_3', connectivity: 'w_3', os: 'os:stock' };
const txDesign = { type: 'smartphone', parts: txParts, perf: 50, quality: 50, appeal: 50 };
const fullBill = (() => {
  let bill = 0;
  for (const part of D.DEVICE_TYPES.smartphone.parts) {
    const comp = E.componentById(txParts[part]);
    bill += comp.cost * 100;
  }
  return bill;
})();
E.state.money = Math.floor(fullBill * 0.5);
const p1MoneyBefore = E.state.money;
const p1InvBefore = JSON.stringify(E.state.inventory);
const txResult = E.consumeComponents(txDesign, 100);
check('B5: insufficient funds → whole transaction refused', txResult === false);
check('B5: no partial purchases (money unchanged)', E.state.money === p1MoneyBefore, '$' + E.state.money + ' vs $' + p1MoneyBefore);
check('B5: inventory untouched', JSON.stringify(E.state.inventory) === p1InvBefore);
E.state.money = fullBill * 2;
check('B5: sufficient funds → transaction succeeds', E.consumeComponents(txDesign, 100) === true);
check('B5: components consumed from inventory', Object.values(E.state.inventory).every(v => v >= 0));

// B6 — per-segment share
E.newGame('Share', 0, 'standard');
const shS = E.state;
const shParts = { processor: 'p_a2', ram: 'r_2', storage: 's_2', display: 'd_2', battery: 'b_2', camera: 'c_2', materials: 'm_2', connectivity: 'w_2', os: 'os:stock' };
const shSt = E.computeDesign('smartphone', shParts);
shS.designs.push({ id: 'dsn_sh', type: 'smartphone', name: 'Sh One', parts: shParts, ...shSt });
E.launchProduct('dsn_sh', 400, null);
shS.competitors.forEach(c => { c.nextReleaseIn = 9999; c.products = []; });
shS.products[0].units = 100000;
const shPhone = E.playerShare('smartphone');
check('B6: per-segment share computed', shPhone > 0.9 && shPhone <= 1, Math.round(shPhone * 100) + '%');
check('B6: empty segment share is 0', E.playerShare('console') === 0);
const shAvg = E.playerShare();
check('B6: overall share averages across segments', shAvg > 0 && shAvg <= 1, Math.round(shAvg * 100) + '%');

// Save migration v1 → v2 (calendar clamp)
E.newGame('Mig', 0, 'standard');
E.setSpeed(0);
E.state.time.day = 30; E.state.time.month = 2;
E.saveTo(2);
const migRaw = JSON.parse(global.localStorage.getItem('dtc-slot-2'));
migRaw.meta.version = 1;
global.localStorage.setItem('dtc-slot-2', JSON.stringify(migRaw));
E.loadFrom(2);
check('v1 save migrates: Feb 30 clamped to Feb 28', E.state.time.day === 28 && E.state.time.month === 2, E.dateLabel());
check('v1 save migrates: version bumped to current', E.state.meta.version === D.SAVE_VERSION, 'v' + E.state.meta.version);
check('migrated save has weekday', typeof E.state.time.weekday === 'number');

// P2 — migration v2 → v3: design/project field defaults
E.newGame('Mig3', 0, 'standard');
E.setSpeed(0);
E.state.designs.push({ id: 'dsn_old', type: 'laptop', name: 'OldLap', parts: { processor: 'p_a2', ram: 'r_2', storage: 's_2', display: 'd_2', battery: 'b_2', materials: 'm_2', connectivity: 'w_2', cooling: 'k_1' }, perf: 50, quality: 50, appeal: 50, createdAt: 1 });
E.saveTo(2);
const raw3 = JSON.parse(global.localStorage.getItem('dtc-slot-2'));
raw3.meta.version = 2;
delete raw3.designProjects;
global.localStorage.setItem('dtc-slot-2', JSON.stringify(raw3));
E.loadFrom(2);
const migDesign = E.state.designs.find(d => d.name === 'OldLap');
check('v2→v3: design gains model/generation/segment defaults', migDesign.model === 'OldLap' && migDesign.generation === 1 && migDesign.segment === 'mid');
check('v2→v3: design gains appearance/colors defaults', migDesign.appearance === 'classic' && Array.isArray(migDesign.colors));
check('v2→v3: designProjects initialized to empty array', Array.isArray(E.state.designProjects));
check('v2→v3: version bumped to current', E.state.meta.version === D.SAVE_VERSION, 'v' + E.state.meta.version);

// P2/P3 — migration v3 → v4: chip field defaults
E.newGame('Mig4', 0, 'standard');
E.setSpeed(0);
E.state.chips.push({ id: 'chip_old', name: 'OldChip', arch: 'ARM', node: '12 nm', cores: 4, clock: 2.0, perf: 50, efficiency: 50, quality: 50, appeal: 45, unitCost: 30 });
E.saveTo(2);
const raw4 = JSON.parse(global.localStorage.getItem('dtc-slot-2'));
raw4.meta.version = 3;
global.localStorage.setItem('dtc-slot-2', JSON.stringify(raw4));
E.loadFrom(2);
const migChip = E.state.chips.find(c => c.name === 'OldChip');
check('v3→v4: chip gains family/gpu/heat/complexity defaults', migChip.family === 'OldChip' && migChip.gpu != null && migChip.heat != null && migChip.complexity === 5, `gpu ${migChip.gpu}, heat ${migChip.heat}`);
check('v3→v4: version bumped to current', E.state.meta.version === D.SAVE_VERSION, 'v' + E.state.meta.version);

// P4 — migration v4 → v5: OS compat + licenses defaults
E.newGame('Mig5', 0, 'standard');
E.setSpeed(0);
E.state.osReleases.push({ id: 'os_old', name: 'OldOS', version: '1.0', quality: 60, appeal: 50, licenseCost: 8, bugs: 5, releasedDay: 1 });
E.saveTo(2);
const raw5 = JSON.parse(global.localStorage.getItem('dtc-slot-2'));
raw5.meta.version = 4;
delete raw5.osLicenses;
global.localStorage.setItem('dtc-slot-2', JSON.stringify(raw5));
E.loadFrom(2);
const migOs = E.state.osReleases.find(o => o.name === 'OldOS');
check('v4→v5: OS gains full device compat', Array.isArray(migOs.compat) && migOs.compat.length === Object.keys(D.DEVICE_TYPES).length);
check('v4→v5: osLicenses initialized', Array.isArray(E.state.osLicenses));
check('v4→v5: version bumped to current', E.state.meta.version === D.SAVE_VERSION, 'v' + E.state.meta.version);

// P5 — migration v5 → v6: cooling tech default
E.newGame('Mig6', 0, 'standard');
E.setSpeed(0);
delete E.state.tech.cooling;
E.saveTo(2);
const raw6 = JSON.parse(global.localStorage.getItem('dtc-slot-2'));
raw6.meta.version = 5;
global.localStorage.setItem('dtc-slot-2', JSON.stringify(raw6));
E.loadFrom(2);
check('v5→v6: cooling tech defaulted to 1', E.state.tech.cooling === 1);
check('v5→v6: version bumped to current', E.state.meta.version === D.SAVE_VERSION, 'v' + E.state.meta.version);

console.log('== P6: factory management ==');
E.newGame('FacCo', 0, 'standard');
const F = E.state;
E.buildFactory('asia', 'Plant X', 2);
const fac = F.factories[0];
F.money = Math.max(F.money, 1000000);
const up0 = fac.unitsPerLine;
const upMoney = F.money;
check('P6: upgrade raises units/line & charges', E.upgradeFactory(fac.id).ok && fac.unitsPerLine === up0 + 80 && F.money < upMoney);
fac.upgrades = 5;
check('P6: upgrade capped at 5', !E.upgradeFactory(fac.id).ok);
fac.upgrades = 0;
const def0 = E.defectRate(fac);
check('P6: QC investment lowers defect rate', E.investQC(fac.id).ok && E.defectRate(fac) < def0, `${(def0 * 100).toFixed(1)}% → ${(E.defectRate(fac) * 100).toFixed(1)}%`);
fac.qc = 3;
check('P6: QC capped at level 3', !E.investQC(fac.id).ok);
fac.qc = 0;
fac.efficiency = 1;
E.monthClose();
check('P6: efficiency decays monthly', fac.efficiency < 1, 'efficiency ' + fac.efficiency);
F.money = Math.max(F.money, 200000);
check('P6: repair restores efficiency', E.repairFactory(fac.id).ok && fac.efficiency === 1);
check('P6: repair rejected when not needed', !E.repairFactory(fac.id).ok);
const cap0 = E.warehouseCap();
check('P6: warehouse cap = base + factory storage', cap0 === 25000 + 10000, String(cap0));
check('P6: warehouse expansion raises cap', E.expandWarehouse().ok && E.warehouseCap() === cap0 + 10000);
F.inventory.p_a1 = E.warehouseCap() - E.inventoryTotal();
const txDesign2 = { type: 'smartphone', parts: { processor: 'p_a1', ram: 'r_1', storage: 's_1', display: 'd_1', battery: 'b_1', camera: 'c_1', materials: 'm_1', connectivity: 'w_1', os: 'os:stock' }, perf: 30, quality: 40, appeal: 30 };
const invSnapshot = JSON.stringify(F.inventory);
check('P6: production stalls when warehouse full', E.consumeComponents(txDesign2, 100) === false);
check('P6: inventory unchanged on stall', JSON.stringify(F.inventory) === invSnapshot);
F.inventory.p_a1 = 5000;
check('P6: consumption works within capacity', E.consumeComponents(txDesign2, 100) === true);
check('P6: warehouse expansion rejected without funds', (() => { F.money = 0; return !E.expandWarehouse().ok; })());

// P6 — migration v6 → v7: factory/warehouse defaults
E.newGame('Mig7', 0, 'standard');
E.setSpeed(0);
E.state.factories.push({ id: 'fac_old', name: 'OldFac', region: 'asia', lines: 1, unitsPerLine: 220, efficiency: 1, upkeep: 100, jobs: [] });
E.saveTo(2);
const raw7 = JSON.parse(global.localStorage.getItem('dtc-slot-2'));
raw7.meta.version = 6;
global.localStorage.setItem('dtc-slot-2', JSON.stringify(raw7));
E.loadFrom(2);
const migFac = E.state.factories.find(f => f.name === 'OldFac');
check('v6→v7: factory gains upgrades/qc defaults', migFac.upgrades === 0 && migFac.qc === 0);
check('v6→v7: warehouseExtra defaulted', E.state.warehouseExtra === 0);
check('v6→v7: version bumped to current', E.state.meta.version === D.SAVE_VERSION, 'v' + E.state.meta.version);

console.log('== P5: research expansion ==');
E.newGame('ResCo', 0, 'standard');
const RS = E.state;
check('P5: only tier-1 cooling components at start', !E.availableComponents('cooling').some(c => ['k_3', 'k_4', 'k_5'].includes(c.id)));
check('P5: cooling research branch available', E.researchState('cool1') === 'available');
check('P5: cooling research starts', E.startResearch('cool1').ok);
E.startResearch('ai1');
RS.money = Math.max(RS.money, 400000);
const rushC1 = E.rushResearch('cool1');
E.tickProjects();
check('P5: rushed cooling research done', rushC1.ok && E.researchState('cool1') === 'done');
check('P5: cooling tier 2 unlocked by research', E.availableComponents('cooling').some(c => c.id === 'k_3') && RS.tech.cooling >= 2);
check('P5: cooling tier 3 still locked', !E.availableComponents('cooling').some(c => c.id === 'k_4'));
// staff requirements
check('P5: staff requirement blocks research', (() => { const r = E.startResearch('cool2'); return !r.ok && /Engineer/.test(r.error); })(), 'blocked with 0 engineers');
RS.employees.push({ id: 'eng_a', name: 'Eng A', role: 'engineer', skill: 50, exp: 1, salary: 4600, satisfaction: 80 });
check('P5: research allowed once staff minimum met', E.startResearch('cool2').ok);
RS.money = Math.max(RS.money, 400000);
const ai1Proj = RS.research.active.find(p => p.id === 'ai1');
const expectedRushCost = Math.ceil(ai1Proj.points - ai1Proj.progress) * 250;
const rushBefore = RS.money;
const rush = E.rushResearch('ai1');
check('P5: rush completes research instantly', rush.ok && rush.cost === expectedRushCost && RS.money === rushBefore - rush.cost, 'cost $' + (rush.cost || 0));
E.tickProjects();
check('P5: rushed research marked done', E.researchState('ai1') === 'done');
check('P5: ai2 locked by staff (needs 2 researchers)', (() => { const r = E.startResearch('ai2'); return !r.ok && /Researcher/.test(r.error); })());
RS.employees.push({ id: 'res_a', name: 'Res A', role: 'researcher', skill: 50, exp: 1, salary: 5200, satisfaction: 80 });
check('P5: one researcher still not enough', (() => { const r = E.startResearch('ai2'); return !r.ok && /Researcher/.test(r.error); })());
RS.employees.push({ id: 'res_b', name: 'Res B', role: 'researcher', skill: 50, exp: 1, salary: 5200, satisfaction: 80 });
check('P5: ai2 starts once researchers hired', E.startResearch('ai2').ok);
check('P5: rush rejects non-active node', !E.rushResearch('cool3').ok);


// ---------- Advisor: suggestion bar ----------
console.log('== Advisor: suggestion bar ==');
E.newGame('AdvisorCorp', 3, 'standard');
const AS = E.state;
const ids = () => E.suggestions().map(x => x.id);
const byId = id => E.suggestions().find(x => x.id === id);

check('advisor: flagged to design a first device', ids().includes('first-design'));
check('advisor: sorted by severity, max 4', (() => {
  const rank = { critical: 0, warn: 1, info: 2 };
  const list = E.suggestions();
  return list.length <= 4 && list.every((x, i, a) => !i || rank[a[i - 1].severity] <= rank[x.severity]);
})());

const advParts = { processor: 'p_a2', ram: 'r_2', storage: 's_2', display: 'd_2', battery: 'b_2', camera: 'c_2', materials: 'm_2', connectivity: 'w_2', os: 'os:stock' };
check('advisor: design project starts', E.startDesignProject({ type: 'smartphone', name: 'Adv 1', model: 'A1', generation: 1, budget: 60000, parts: advParts, appearance: 'classic', colors: ['Black'], segment: 'mid' }).ok);
let advDone = false;
for (let i = 0; i < 40 && !advDone; i++) { E.tickProjects(); if (AS.designs.length) advDone = true; }
check('advisor: design finished → launch suggestion', advDone && ids().includes('not-launched'));

const advLaunch = E.launchProduct(AS.designs[0].id, Math.round(D.DEVICE_TYPES.smartphone.refPrice), null);
check('advisor: launch ok', advLaunch.ok);
check('advisor: no factory flagged once product exists', ids().includes('no-factory'));

check('advisor: factory built', E.buildFactory('asia', 'Adv Plant', 2).ok);
const advF = AS.factories[0];
check('advisor: missing workers flagged', ids().includes('no-workers') && !ids().includes('no-factory'));

E.hireWorkerBatch(advF.id, 4);
check('advisor: workers hired → worker suggestion gone', !ids().includes('no-workers'));
check('advisor: empty stock with no jobs flagged', ids().includes('no-jobs'));

check('advisor: production job accepted', E.addProductionJob(advF.id, AS.designs[0].id, 500).ok);
check('advisor: production job clears the no-jobs flag', !ids().includes('no-jobs'));

// overpriced suggestion
const advProd = AS.products.find(p => p.active);
advProd.price = Math.round(D.DEVICE_TYPES.smartphone.refPrice * 3);
const op = byId('overpriced-' + advProd.id);
check('advisor: overpriced product flagged', !!op && op.severity === 'warn');

const advA = E.suggestions().map(x => x.id), advB = E.suggestions().map(x => x.id);
check('advisor: ids unique', new Set(advA).size === advA.length);
check('advisor: ids stable across reads', JSON.stringify(advA) === JSON.stringify(advB));
check('advisor: every suggestion has a nav target', E.suggestions().every(x => typeof x.view === 'string' && x.text && x.icon));


function fmt(n) { return Math.round(n).toLocaleString(); }

console.log('');
if (failures) { console.log('❌ ' + failures + ' FAILURES'); process.exit(1); }
else { console.log('✅ All headless engine tests passed'); process.exit(0); }
