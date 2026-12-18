// GET /api/admin — monitoring stats (Phase 9). ADMIN_EMAILS only.
// No private player data is returned — aggregate counters only.

import {ok, fail, verifyUser, isAdmin, rateLimit} from '../lib/dt/auth.js';
import {createDb} from '../lib/dt/db.js';

export default async function handler(req, res) {
  if (req.method !== 'GET') return fail(res, 405, 'method', 'Use GET');
  const ctx = await verifyUser(req);
  if (!ctx) return fail(res, 401, 'unauthorized', 'Sign in first');
  if (rateLimit(req, res, 'admin', 30, 60e3)) return;
  if (!isAdmin(ctx)) return fail(res, 403, 'forbidden', 'Admins only');
  try {
    const db = createDb();
    const stats = await db.rpc('admin_stats');
    return ok(res, { admin: ctx.email, stats });
  } catch (e) {
    return fail(res, 500, 'admin_failed', e.message);
  }
};
