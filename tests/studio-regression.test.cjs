'use strict';
const fs = require('fs');
const path = require('path');
const assert = require('assert');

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
const check = (name, condition) => {
  try { assert.ok(condition); console.log('  ✔ ' + name); }
  catch (e) { failures++; console.log('  ✘ FAIL: ' + name + ' — ' + e.message); }
};
const parts = { processor: 'p_a2', ram: 'r_2', storage: 's_2', display: 'd_2', battery: 'b_2', camera: 'c_2', materials: 'm_2', connectivity: 'w_2', os: 'os:stock' };
const addDesign = () => {
  const stats = E.computeDesign('smartphone', parts);
  E.state.designs.push({ id: 'regression_design', type: 'smartphone', name: 'Regression One', parts, ...stats });
};
const prepareFactory = () => {
  E.buildFactory('asia', 'Regression Plant', 2);
  E.hireWorkerBatch(E.state.factories[0].id, 12);
};

E.on('notify', () => {});
E.newGame('Regression', 0, 'standard');
E.setSpeed(1);
E.state.time.year = 2024;
E.state.time.month = 2;
E.state.time.day = 28;
E.tick();
check('leap year includes February 29', E.state.time.month === 2 && E.state.time.day === 29);
E.tick();
check('leap year rolls into March 1', E.state.time.month === 3 && E.state.time.day === 1);
check('browser and server calendar helpers agree', D.absoluteDay(2024, 3, 1) - D.absoluteDay(2024, 2, 28) === 2);

E.newGame('Draft', 0, 'standard');
addDesign();
prepareFactory();
E.addProductionJob(E.state.factories[0].id, 'regression_design', 500);
for (let i = 0; i < 4; i++) E.tickProduction();
const draft = E.state.products[0];
check('production creates a draft instead of a live product', draft && !draft.active && draft.launchedDay === null);
check('draft stock is produced', draft.units > 0);
E.tickSales();
check('draft stock cannot sell before launch', draft.sold === 0);
const launch = E.launchProduct('regression_design', 300, null);
check('launch activates the existing draft and preserves stock', launch.ok && launch.product === draft && draft.active && draft.units > 0);
check('explicit empty launch regions are rejected', !E.launchProduct('regression_design', 300, []).ok);

E.newGame('Loans', 0, 'standard');
const loan = E.takeLoan(120000);
check('valid loan is accepted', loan.ok);
const cashAfterLoan = E.state.money;
E.monthClose();
const history = E.state.finance.history.at(-1);
check('loan principal reduces cash as well as interest', E.state.money === cashAfterLoan - history.interest - history.debtPrincipal);
check('loan balance decreases by principal only', E.state.finance.loans[0].remaining === 110000);
check('invalid loan amounts are rejected', !E.takeLoan(-100).ok && !E.takeLoan('abc').ok);

E.newGame('Inputs', 0, 'standard');
addDesign();
prepareFactory();
const moneyBeforeInvalidDesign = E.state.money;
check('zero design budget is rejected without charging cash', !E.startDesignProject({ type: 'smartphone', name: 'Broken Design', parts, budget: 0 }).ok && E.state.money === moneyBeforeInvalidDesign);
check('missing design config is rejected safely', !E.startDesignProject().ok);
check('production quantity validation rejects zero and negative values', !E.addProductionJob(E.state.factories[0].id, 'regression_design', 0).ok && !E.addProductionJob(E.state.factories[0].id, 'regression_design', -20).ok);
check('OS project requires a compatible device', !E.startOsProject('Broken OS', 20000, 'ui', []).ok);
check('OS project rejects invalid budgets', !E.startOsProject('Broken OS', -100, 'ui', ['smartphone']).ok);
check('chip project rejects invalid core counts', !E.startChipProject('Broken Chip', 'arm', 0, 2.4, 'n28', 'none', 'Broken').ok);
check('factory line validation rejects invalid values', !E.buildFactory('asia', 'Broken Plant', 0).ok);
check('campaign region validation rejects locked regions', !E.startCampaign('social', 'sa', null).ok);
check('region unlock validation handles unknown regions', !E.unlockRegion('moon').ok);

E.newGame('People', 0, 'standard');
E.state.employees.push({ id: 'emp_regression', name: 'Ada Lovelace', role: 'engineer', skill: 80, exp: 4, salary: 5000, satisfaction: 80, level: 1 });
const promoted = E.promote('emp_regression');
check('promotion improves employee level and skill', promoted.ok && E.state.employees[0].level === 2 && E.state.employees[0].skill === 85);
check('promotion cost is included in monthly R&D', E.state.finance.monthRnD === promoted.cost);
check('invalid raise is rejected', !E.raise('emp_regression', -0.1).ok);
check('raise returns a useful result', E.raise('emp_regression', 0.1).ok);

const exported = E.exportSave();
check('save export returns JSON', exported.ok && JSON.parse(exported.data).meta.companyName === 'People');
E.newGame('Other', 1, 'hard');
const imported = E.importSave(exported.data);
check('save import restores the company', imported.ok && E.state.meta.companyName === 'People');
check('invalid save import is rejected without replacing state', !E.importSave('{bad json').ok && E.state.meta.companyName === 'People');

E.newGame('Lifecycle', 0, 'standard');
addDesign();
const live = E.launchProduct('regression_design', 300, null).product;
check('product can be discontinued', E.discontinueProduct(live.id).ok && !live.active && live.discontinued);
const relaunched = E.relaunchProduct(live.id, 325, null);
check('archived product can be relaunched', relaunched.ok && relaunched.product === live && live.active && !live.discontinued && live.price === 325);
E.discontinueProduct(live.id);
check('zero-price and empty-region relaunches are rejected', !E.relaunchProduct(live.id, 0, null).ok && !E.relaunchProduct(live.id, 325, []).ok && !live.active);

E.newGame('Migration', 0, 'standard');
const oldSave = JSON.parse(E.exportSave().data);
oldSave.meta.version = 7;
oldSave.employees = [{ id: 'old_employee', name: 'Old Employee', role: 'worker', skill: 50, salary: 1000, satisfaction: 70 }];
oldSave.products = [{ id: 'old_product', designId: 'old_design', active: false, launchedDay: 10 }];
const migrated = E.importSave(oldSave);
check('v7 saves migrate to the current version', migrated.ok && E.state.meta.version === D.SAVE_VERSION);
check('migration adds employee levels and product lifecycle fields', E.state.employees[0].level === 1 && E.state.products[0].discontinued === true);

console.log('');
E.setSpeed(0);
if (failures) { console.log('❌ ' + failures + ' REGRESSION FAILURES'); process.exit(1); }
console.log('✅ Studio regression tests passed');
process.exit(0);
