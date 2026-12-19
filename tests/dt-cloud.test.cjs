// Cloud layer tests for Device Tycoon (Phases 3–6, 10).
// Runs the authoritative simulator headlessly against a fake in-memory database
// and checks the security helpers — no Supabase or network required.
'use strict';
const assert = require('assert');

// auth.js captures ADMIN_EMAILS at module load — set it before the ESM import.
process.env.ADMIN_EMAILS = 'boss@example.com';

let failures = 0;
let total = 0;
const check = (name, cond, detail) => {
  total++;
  if (cond) console.log('  ✔ ' + name + (detail ? ' — ' + detail : ''));
  else { failures++; console.log('  ✘ FAIL: ' + name + (detail ? ' — ' + detail : '')); }
};

// ---------- fake PostgREST adapter ----------
function fakeDb() {
  const tables = { companies: [], backup_records: [], simulation_events: [], simulation_ticks: [] };
  const parse = (v) => {
    if (v === 'is.null') return { op: 'isnull' };
    if (v.startsWith('eq.')) return { op: 'eq', val: v.slice(3) };
    if (v.startsWith('gt.')) return { op: 'gt', val: v.slice(3) };
    if (v.startsWith('lt.')) return { op: 'lt', val: v.slice(3) };
    return { op: 'raw', val: v };
  };
  const cmp = (a, op, b) => {
    if (op === 'isnull') return a == null;
    if (op === 'eq') return String(a) === String(b);
    if (op === 'gt') return String(a) > String(b);
    if (op === 'lt') return String(a) < String(b);
    return true;
  };
  const db = {
    tables,
    async select(table, params = {}) {
      let rows = [...tables[table]];
      for (const [k, v] of Object.entries(params)) {
        if (['order', 'limit', 'offset', 'select'].includes(k)) continue;
        const { op, val } = parse(v);
        if (op === 'raw' && v.startsWith('or.(')) {
          const parts = v.slice(4, -1).split(',');
          rows = rows.filter(r => parts.some(p => cmp(r[k], p.includes('is.null') ? 'isnull' : p.split('.')[0], p.includes('.') && !p.includes('is.null') ? p.split('.').slice(1).join('.') : null)));
          continue;
        }
        rows = rows.filter(r => cmp(r[k], op, val));
      }
      if (params.order) {
        const [col, dir] = params.order.split('.');
        rows.sort((a, b) => dir === 'desc' ? (String(b[col]) > String(a[col]) ? 1 : -1) : (String(a[col]) > String(b[col]) ? 1 : -1));
      }
      const off = Number(params.offset || 0);
      const lim = params.limit ? Number(params.limit) : Infinity;
      return rows.slice(off, off + lim);
    },
    async insert(table, row) {
      const r = { id: tables[table].length + 1 + '-' + Math.random().toString(36).slice(2, 7), ...row };
      tables[table].push(r);
      return [r];
    },
    async update(table, values, filters = {}, returning) {
      let updated = [];
      for (const r of tables[table]) {
        const match = Object.entries(filters).every(([k, v]) => {
          const { op, val } = parse(v);
          return cmp(r[k], op, val);
        });
        if (match) { Object.assign(r, values); updated.push(r); }
      }
      if (returning === 'none') return { count: updated.length };
      return updated;
    },
    async del(table, filters = {}) {
      const before = tables[table].length;
      tables[table] = tables[table].filter(r => !Object.entries(filters).every(([k, v]) => {
        const { op, val } = parse(v);
        return cmp(r[k], op, val);
      }));
      return tables[table].length < before;
    },
    async rpc() { return { accounts: 1, companies: tables.companies.length, active_players: 0, last_sim: null, ticks_24h: 0, failed_24h: 0, backups: tables.backup_records.length, backup_bytes: 0, events_unseen: 0 }; },
  };
  return db;
}

// ---------- load the real simulator (headless engine) ----------

(async () => {

// Shared libs are ESM ("type": "module") → dynamic import from this CJS test.
const simMod = await import('../lib/dt/simulate.js');
const { createSimulator, absDayOf, TICK_MS, MAX_DAYS_PER_RUN } = simMod;
const { loadEngine } = simMod;
const backupMod = await import('../api/backup.js');
const { validateState } = backupMod;
const auth = await import('../lib/dt/auth.js');

function makeCompany(db, { speed = 1, paused = false, lastSimAgoMs = 0 } = {}) {
  const sim = createSimulator({ db });
  const { E } = loadEngine();
  E.newGame('CloudTest', 3, 'standard');
  E.state.time.speed = speed;
  E.state.time.paused = paused;
  E.state.time.paused = paused;
  const state = JSON.parse(JSON.stringify(E.state));
  state.meta.version = 7;
  const company = {
    id: 'c-' + Math.random().toString(36).slice(2, 8),
    user_id: 'u-1',
    name: 'CloudTest',
    slot: 1,
    state,
    version: 1,
    speed, paused,
    abs_day: absDayOf(state),
    last_sim_at: new Date(Date.now() - lastSimAgoMs).toISOString(),
    active_until: null,
  };
  db.tables.companies.push(company);
  return { sim, company, E };
}

const DAY_MS = TICK_MS; // 1 game day at 1x

console.log('== Phase 4: authoritative simulation ==');
{
  const db = fakeDb();
  const { sim, company } = makeCompany(db, { speed: 1, lastSimAgoMs: 10 * DAY_MS });
  const r = await sim.processCompany(company, Date.now());
  check('speed 1 → 10 due days processed', r.processed === 10, `processed=${r.processed}`);
  check('abs_day advanced by 10', company.abs_day === absDayOf(company.state) && r.report && r.report.days === 10);
  check('version bumped', company.version === 2);
  check('offline report has real money delta', typeof r.report.money === 'number', `money=${r.report.money}`);
}
{
  const db = fakeDb();
  const { sim, company } = makeCompany(db, { speed: 2, lastSimAgoMs: 10 * DAY_MS });
  const r = await sim.processCompany(company, Date.now());
  check('speed 2 → 2× days for same elapsed time', r.processed === 20, `processed=${r.processed}`);
}
{
  const db = fakeDb();
  const { sim, company } = makeCompany(db, { speed: 4, lastSimAgoMs: 10 * DAY_MS });
  const r = await sim.processCompany(company, Date.now());
  check('speed 4 → 4× days for same elapsed time', r.processed === 40, `processed=${r.processed}`);
}
{
  const db = fakeDb();
  const { sim, company } = makeCompany(db, { speed: 1, paused: true, lastSimAgoMs: 100 * DAY_MS });
  const r = await sim.processCompany(company, Date.now());
  check('paused company processes nothing', r.processed === 0 && r.paused === true);
}
{
  const db = fakeDb();
  const { sim, company } = makeCompany(db, { speed: 1, lastSimAgoMs: 1000 * DAY_MS });
  const r = await sim.processCompany(company, Date.now());
  check('long absence is capped per run', r.processed === MAX_DAYS_PER_RUN, `processed=${r.processed}`);
  const again = await sim.processCompany(company, Date.now());
  check('remainder is resumed next run, nothing lost', again.processed > 0 && again.processed <= MAX_DAYS_PER_RUN, `second=${again.processed}`);
}
{
  // Idempotency: same elapsed time processed in one run vs two runs → identical result.
  const a = fakeDb(), b = fakeDb();
  const A = makeCompany(a, { speed: 1, lastSimAgoMs: 30 * DAY_MS });
  const B = makeCompany(b, { speed: 1, lastSimAgoMs: 15 * DAY_MS });
  const r1 = await A.sim.processCompany(A.company, Date.now());
  const r2 = await B.sim.processCompany(B.company, Date.now());
  const mid = Date.now() + 15 * DAY_MS; // impossible via processCompany (future), so advance manually:
  B.company.last_sim_at = new Date(Date.now()).toISOString();
  await B.sim.processCompany(B.company, Date.now() + 15 * DAY_MS);
  const mA = a.tables.companies[0].state.money, mB = b.tables.companies[0].state.money;
  check('catch-up is deterministic (1×30 days == 2×15 days)', mA === mB, `${mA} vs ${mB}`);
  check('re-running with no elapsed time processes nothing', r1.processed === 30 && (await A.sim.processCompany(A.company, Date.now() + 1)).processed === 0);
}
{
  // CAS conflict: another processor wins the version race. The table row is a
  // separate object (a real DB select returns a snapshot).
  const db = fakeDb();
  const { sim, company } = makeCompany(db, { speed: 1, lastSimAgoMs: 10 * DAY_MS });
  db.tables.companies[0] = { ...db.tables.companies[0], version: 99 };
  const r = await sim.processCompany(company, Date.now());
  check('stale version → conflict detected, nothing overwritten', r.conflict === true && db.tables.companies[0].version === 99);
}
{
  // Offline report reflects actual state deltas.
  const db = fakeDb();
  const { sim, company, E } = makeCompany(db, { speed: 1, lastSimAgoMs: 20 * DAY_MS });
  const moneyBefore = company.state.money;
  const r = await sim.processCompany(company, Date.now());
  check('report money delta equals state money delta', r.report.money === company.state.money - moneyBefore, `delta=${r.report.money}`);
  check('report valuation comes from the engine', r.report.valuation === E.valuation());
}
{
  const db = fakeDb();
  const { sim } = makeCompany(db, { speed: 1, lastSimAgoMs: 30 * DAY_MS });
  db.tables.companies[0].active_until = new Date(Date.now() + 60e3).toISOString(); // player online
  const out = await sim.processDue(Date.now());
  check('actively-played companies are skipped by the worker', out.scanned === 0 && out.processedDays === 0);
}

console.log('== Phase 5: backups & retention ==');
{
  const db = fakeDb();
  const { sim } = makeCompany(db, { speed: 1 });
  const c = db.tables.companies[0];
  const now = Date.now();
  for (let i = 0; i < 10; i++) db.tables.backup_records.push({ id: 'd' + i, user_id: 'u-1', company_id: c.id, slot: 1, type: 'auto_daily', name: 'd' + i, state: c.state, size: 10, created_at: new Date(now - (i + 1) * 24 * 3600e3).toISOString() });
  for (let i = 0; i < 6; i++) db.tables.backup_records.push({ id: 'w' + i, user_id: 'u-1', company_id: c.id, slot: 1, type: 'auto_weekly', name: 'w' + i, state: c.state, size: 10, created_at: new Date(now - (i + 1) * 7 * 24 * 3600e3).toISOString() });
  for (let i = 0; i < 5; i++) db.tables.backup_records.push({ id: 'm' + i, user_id: 'u-1', company_id: c.id, slot: 1, type: 'auto_monthly', name: 'm' + i, state: c.state, size: 10, created_at: new Date(now - (i + 1) * 31 * 24 * 3600e3).toISOString() });
  const r = await sim.retention();
  const count = (t) => db.tables.backup_records.filter(b => b.type === t).length;
  check('retention keeps 7 daily', count('auto_daily') === 7);
  check('retention keeps 4 weekly', count('auto_weekly') === 4);
  check('retention keeps 3 monthly', count('auto_monthly') === 3);
  check('retention deleted the excess (3+2+2)', r.deleted === 7);
}
{
  const db = fakeDb();
  const { sim } = makeCompany(db, { speed: 1 });
  const r1 = await sim.runBackups(Date.now());
  check('backup run creates a daily backup', r1.created >= 1 && db.tables.backup_records.some(b => b.type === 'auto_daily'));
  const r2 = await sim.runBackups(Date.now() + 3600e3);
  check('backup run is idempotent within its window', r2.created === 0, `created=${r2.created}`);
}

// Backup retention must never apply one player's limit to another player's company.
{
  const db = fakeDb();
  const { sim, company } = makeCompany(db, { speed: 1 });
  const other = { ...company, id: 'c-other', user_id: 'u-other', name: 'OtherCompany', slot: 1 };
  db.tables.companies.push(other);
  const now = Date.now();
  for (const c of [company, other]) {
    for (let i = 0; i < 10; i++) {
      db.tables.backup_records.push({
        id: c.id + '-d' + i, user_id: c.user_id, company_id: c.id, slot: 1,
        type: 'auto_daily', name: 'daily ' + i, state: c.state, size: 10,
        created_at: new Date(now - (i + 1) * 24 * 3600e3).toISOString(),
      });
    }
  }
  const r = await sim.retention();
  const count = c => db.tables.backup_records.filter(b => b.company_id === c.id && b.type === 'auto_daily').length;
  check('retention keeps 7 daily backups for the first company', count(company) === 7);
  check('retention independently keeps 7 daily backups for another account', count(other) === 7);
  check('retention deletes only each company excess', r.deleted === 6);
}

console.log('== Phase 3/5: save validation ==');
{
  const good = { meta: { version: 7, savedAt: 1 }, time: { year: 2025, month: 1, day: 2 }, money: 100 };
  check('valid save passes validation', validateState(good) === null);
  check('non-object rejected', typeof validateState(null) === 'string');
  check('missing meta rejected', typeof validateState({ time: { year: 1, month: 1, day: 1 }, money: 1 }) === 'string');
  check('missing time rejected', typeof validateState({ meta: { version: 7 }, money: 1 }) === 'string');
  check('bad money rejected', typeof validateState({ meta: { version: 7 }, time: { year: 2025, month: 1, day: 2 }, money: 'x' }) === 'string');
  check('future save version rejected', typeof validateState({ meta: { version: 10 }, time: { year: 2025, month: 1, day: 2 }, money: 1 }) === 'string');
  check('invalid calendar date rejected', typeof validateState({ meta: { version: 9 }, time: { year: 2025, month: 2, day: 30 }, money: 1 }) === 'string');
  check('older save versions accepted (migration)', validateState({ meta: { version: 3 }, time: { year: 2025, month: 1, day: 2 }, money: 1 }) === null);
}

console.log('== Phase 6: auth, cron & rate limiting ==');
{
  const req = (h, url) => ({ headers: h || {}, url: url || 'http://x/api/sim' });
  check('no token → unauthorized', (await auth.verifyUser(req())) === null);
  const oldCron = process.env.CRON_SECRET;
  process.env.CRON_SECRET = 'test-secret-123';
  check('cron secret accepted (Bearer)', auth.isCron(req({ authorization: 'Bearer test-secret-123' })) === true);
  check('cron secret accepted (?key= for external schedulers)', auth.isCron(req({}, 'http://x/api/sim?key=test-secret-123')) === true);
  check('wrong secret rejected', auth.isCron(req({ authorization: 'Bearer nope' })) === false);
  process.env.CRON_SECRET = oldCron;
  check('admin gate accepts listed email', auth.isAdmin({ email: 'boss@example.com' }) === true);
  check('admin gate rejects everyone else', auth.isAdmin({ email: 'other@example.com' }) === false);
}
{
  const fakeRes = () => { const r = { code: 0, body: '', statusCode(c) { r.code = c; return r; }, setHeader() {}, end(b) { r.body = b; } }; return r; };
  const req = () => ({ headers: { 'x-forwarded-for': '1.2.3.4' } });
  let blocked = null;
  for (let i = 0; i < 6; i++) blocked = auth.rateLimit(req(), fakeRes(), 'test-limiter', 5, 60e3);
  check('rate limiter blocks after the limit', blocked === true);
}

console.log('== Phase 4: api/sim wiring (user scoping) ==');
{
  const db = fakeDb();
  makeCompany(db, { speed: 1, lastSimAgoMs: 5 * DAY_MS });
  db.tables.companies[0].user_id = 'u-other';
  const sim = createSimulator({ db });
  const out = await sim.processDue(Date.now(), { userId: 'u-1' });
  check('user-scoped pass never touches other accounts', out.scanned === 0);
  const out2 = await sim.processDue(Date.now(), { userId: 'u-other' });
  check('owner pass processes their company', out2.processedDays === 5);
}

console.log(`\n${total - failures}/${total} checks passed`);
process.exit(failures ? 1 : 0);
})();
