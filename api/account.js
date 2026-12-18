// POST /api/account — account management that needs the service key (Phase 2/7).
// Auth: user JWT. Actions: export (own data), delete (removes auth user; cascades).

import {ok, fail, verifyUser, rateLimit, SUPABASE_URL, SUPABASE_SERVICE_KEY, SUPABASE_ANON_KEY} from '../lib/dt/auth.js';
import {createDb} from '../lib/dt/db.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return fail(res, 405, 'method', 'Use POST');
  const ctx = await verifyUser(req);
  if (!ctx) return fail(res, 401, 'unauthorized', 'Sign in first');
  const rl = rateLimit(req, 'account', 10, 60e3);
  if (rl) return rl;

  const db = createDb();
  let body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch { return fail(res, 400, 'bad_json', 'Invalid JSON'); } }

  try {
    if (body.action === 'export') {
      const uid = ctx.user.id;
      const profile = await db.select('profiles', { id: `eq.${uid}`, limit: '1' });
      const companies = await db.select('companies', { user_id: `eq.${uid}` });
      const backups = await db.select('backup_records', { user_id: `eq.${uid}`, select: 'id,name,type,slot,created_at' });
      return ok(res, {
        profile: profile[0] || null,
        companies: companies.map(c => ({ id: c.id, name: c.name, slot: c.slot, version: c.version, absDay: c.abs_day })),
        backups,
      });
    }

    if (body.action === 'delete') {
      const uid = ctx.user.id;
      // Cascade removes companies, backups, events via FKs.
      const r = await fetch(`${SUPABASE_URL}/auth/v1/admin/users/${uid}`, {
        method: 'DELETE',
        headers: { apikey: SUPABASE_SERVICE_KEY, Authorization: `Bearer ${SUPABASE_SERVICE_KEY}` },
      });
      if (!r.ok) return fail(res, 500, 'delete_failed', `Could not delete account (${r.status})`);
      return ok(res, { ok: true });
    }

    return fail(res, 400, 'unknown_action', 'Unknown action');
  } catch (e) {
    return fail(res, 500, 'account_failed', e.message);
  }
};
