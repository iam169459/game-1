// Authoritative server-side simulation (Phase 4).
// Reuses the game's own engine headlessly: engine.tick() === one game day.
// Catch-up is idempotent — work always resumes from persisted day state.

import fs from 'node:fs';
import path from 'node:path';

const TICK_MS = 1600;          // 1 game day at 1x speed
const MAX_DAYS_PER_RUN = 120;  // per-run cap; remainder is processed next run
const MIN_DAYS_FOR_REPORT = 1; // offline report written for any background progress

let _engine = null;
function loadEngine() {
  if (_engine) return _engine;
  const win = { DT_DATA: null, DT_ENGINE: null };
  globalThis.window = win;
  globalThis.localStorage = {
    _m: {},
    getItem(k) { return this._m[k] ?? null; },
    setItem(k, v) { this._m[k] = String(v); },
    removeItem(k) { delete this._m[k]; },
  };
  const base = path.join(path.dirname(new URL(import.meta.url).pathname), '..', '..', 'games', 'dt');
  // eslint-disable-next-line no-eval
  eval(fs.readFileSync(path.join(base, 'data.js'), 'utf8'));
  // eslint-disable-next-line no-eval
  eval(fs.readFileSync(path.join(base, 'engine.js'), 'utf8'));
  _engine = { E: win.DT_ENGINE, D: win.DT_DATA };
  return _engine;
}

// Canonical absolute day counter (deterministic, independent of Date objects).
function absDayOf(state) {
  const { year, month, day } = state.time;
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const monthDays = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  const priorYear = year - 1;
  const priorDays = year * 365 + Math.floor(priorYear / 4) - Math.floor(priorYear / 100) + Math.floor(priorYear / 400);
  return priorDays + monthDays.slice(0, month - 1).reduce((a, b) => a + b, 0) + day - 1;
}

function snapshot(E) {
  const s = E.state;
  return {
    money: s.money,
    units: s.totals.unitsSold,
    revenue: s.totals.revenue,
    research: s.research.unlocked.length,
    valuation: E.valuation(),
  };
}

function createSimulator({ db }) {
  // Process one company forward to now. Returns { processed, report?, conflict? }.
  async function processCompany(company, nowMs) {
    if (company.paused) return { processed: 0, paused: true };
    const speed = [1, 2, 4].includes(company.speed) ? company.speed : 1;
    const last = Math.min(new Date(company.last_sim_at).getTime() || nowMs, nowMs);
    const due = Math.floor((nowMs - last) / (TICK_MS / speed));
    if (due <= 0) return { processed: 0 };

    const { E } = loadEngine();
    E.state = E.migrate(company.state);
    if (!E.state) throw new Error('company state corrupt (migrate failed)');
    E.state.time.paused = false; // row.paused already gates; migrate() forces pause for safe loading
    const beforeAbs = absDayOf(E.state);
    const before = snapshot(E);

    const days = Math.min(due, MAX_DAYS_PER_RUN);
    for (let i = 0; i < days; i++) E.tick();

    const after = snapshot(E);
    const afterAbs = absDayOf(E.state);
    const processed = afterAbs - beforeAbs;

    // Optimistic persist — if the version moved underneath us, another
    // processor won; our ticks were identical work, so skip persisting.
    // last_sim_at moves to the frontier of PROCESSED days (last + days×ms/day),
    // so a capped run leaves the remaining time owed, never discarded.
    const frontier = Math.min(last + processed * (TICK_MS / speed), nowMs);
    const rows = await db.update('companies', {
      state: E.state,
      version: company.version + 1,
      abs_day: afterAbs,
      last_sim_at: new Date(frontier).toISOString(),
    }, { id: `eq.${company.id}`, version: `eq.${company.version}` }, 'representation');

    if (!rows.length) return { processed: 0, conflict: true };

    const report = processed >= MIN_DAYS_FOR_REPORT ? {
      kind: 'offline_report',
      days: processed,
      money: after.money - before.money,
      unitsSold: after.units - before.units,
      revenue: after.revenue - before.revenue,
      researchDone: after.research - before.research,
      valuation: after.valuation,
      valuationBefore: before.valuation,
    } : null;

    await db.insert('simulation_ticks', {
      company_id: company.id,
      from_day: beforeAbs,
      to_day: afterAbs,
      duration_ms: Math.max(0, nowMs - last),
    }).catch(() => {});

    if (report) {
      await db.insert('simulation_events', {
        user_id: company.user_id,
        company_id: company.id,
        kind: 'offline_report',
        data: report,
      }).catch(() => {});
    }

    return { processed, report };
  }

  // Process all due companies (paused / actively-played companies are skipped).
  async function processDue(nowMs, { limit = 25, userId = null } = {}) {
    const params = {
      paused: 'eq.false',
      active_until: 'or.(is.null,lt.' + new Date(nowMs).toISOString() + ')',
      order: 'last_sim_at.asc',
      limit: String(limit),
    };
    if (userId) params.user_id = `eq.${userId}`;
    const due = await db.select('companies', params);
    const out = { scanned: due.length, processedDays: 0, errors: 0, conflict: 0, reports: [] };
    for (const c of due) {
      try {
        const r = await processCompany(c, nowMs);
        if (r.conflict) out.conflict++;
        else {
          out.processedDays += r.processed;
          if (r.report) out.reports.push(r.report);
        }
      } catch (e) {
        out.errors++;
        await db.insert('simulation_ticks', {
          company_id: c.id, from_day: c.abs_day, to_day: c.abs_day, duration_ms: -1,
        }).catch(() => {});
        // eslint-disable-next-line no-console
        console.error('sim error', c.id, e.message);
      }
    }
    return out;
  }

  // Scheduled backups (Phase 5) + retention. Idempotent: a daily/weekly/monthly
  // backup is only created if none of that type exists for the company within
  // its window (24h / 7d / 31d).
  async function runBackups(nowMs) {
    const now = new Date(nowMs);
    const want = [{ type: 'auto_daily', win: 24 * 3600e3 }];
    if (now.getUTCDay() === 0) want.push({ type: 'auto_weekly', win: 7 * 24 * 3600e3 });
    if (now.getUTCDate() === 1) want.push({ type: 'auto_monthly', win: 31 * 24 * 3600e3 });

    // Page through every company; a hard 200-row limit silently skipped later accounts.
    const companies = [];
    for (let offset = 0; ; offset += 200) {
      const page = await db.select('companies', {
        order: 'last_sim_at.asc', limit: '200', offset: String(offset),
      });
      companies.push(...page);
      if (page.length < 200) break;
    }
    let created = 0;
    for (const c of companies) {
      for (const w of want) {
        const existing = await db.select('backup_records', {
          company_id: `eq.${c.id}`, type: `eq.${w.type}`,
          created_at: `gt.${new Date(nowMs - w.win).toISOString()}`,
          limit: '1',
        });
        if (existing.length) continue;
        await db.insert('backup_records', {
          user_id: c.user_id, company_id: c.id, slot: c.slot, type: w.type,
          name: `${c.name} — ${w.type.replace('auto_', '')} (${now.toISOString().slice(0, 10)})`,
          state: c.state, size: JSON.stringify(c.state).length,
        });
        created++;
      }
    }
    return { created, ...await retention() };
  }

  // Retention is enforced per company. Never apply a global offset by backup
  // type: that would keep only the newest backups across the entire player base
  // and delete other players' valid recovery points.
  async function retention() {
    const policy = { auto_daily: 7, auto_weekly: 4, auto_monthly: 3 };
    const companies = [];
    for (let offset = 0; ; offset += 500) {
      const page = await db.select('companies', {
        select: 'id,user_id', limit: '500', offset: String(offset),
      });
      companies.push(...page);
      if (page.length < 500) break;
    }
    let deleted = 0;
    for (const company of companies) {
      for (const [type, keep] of Object.entries(policy)) {
        const extra = await db.select('backup_records', {
          user_id: `eq.${company.user_id}`,
          company_id: `eq.${company.id}`,
          type: `eq.${type}`,
          order: 'created_at.desc',
          offset: String(keep),
        });
        for (const b of extra) {
          await db.del('backup_records', {
            id: `eq.${b.id}`,
            user_id: `eq.${company.user_id}`,
            company_id: `eq.${company.id}`,
          });
          deleted++;
        }
      }
    }
    // Trim tick journal older than 7 days.
    await db.del('simulation_ticks', { processed_at: `lt.${new Date(Date.now() - 7 * 24 * 3600e3).toISOString()}` }).catch(() => {});
    return { deleted };
  }

  return { processCompany, processDue, runBackups, retention, absDayOf, snapshot };
}

export { createSimulator, loadEngine, absDayOf, TICK_MS, MAX_DAYS_PER_RUN };
