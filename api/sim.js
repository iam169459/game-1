// POST /api/sim — authoritative simulation pass (Phase 4).
// Auth: cron secret (Vercel Cron / external scheduler) or user JWT (own companies only).
// GET  /api/sim — health check.

import {ok, fail, verifyUser, isCron, rateLimit} from '../lib/dt/auth.js';
import {createDb} from '../lib/dt/db.js';
import {createSimulator} from '../lib/dt/simulate.js';

export default async function handler(req, res) {
  if (req.method === 'GET') return ok(res, { ok: true, service: 'dt-sim', now: new Date().toISOString() });
  if (req.method !== 'POST') return fail(res, 405, 'method', 'Use POST');

  const rl = rateLimit(req, 'sim', 60, 60e3);
  if (rl) return rl;

  const nowMs = Date.now();
  const cron = isCron(req);
  let userId = null;

  if (!cron) {
    const ctx = await verifyUser(req);
    if (!ctx) return fail(res, 401, 'unauthorized', 'Sign in or provide the cron secret');
    userId = ctx.user.id;
  }

  try {
    const sim = createSimulator({ db: createDb() });
    const result = await sim.processDue(nowMs, { limit: 25, userId });

    if (cron && (req.query.mode === 'backup' || req.query.daily === '1')) {
      result.backups = await sim.runBackups(nowMs);
    }
    return ok(res, { ok: true, at: new Date(nowMs).toISOString(), ...result });
  } catch (e) {
    return fail(res, 500, 'sim_failed', e.message);
  }
};
