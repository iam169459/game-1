// POST /api/backup — backup management (Phase 5).
// Auth: user JWT. Every record is RLS-scoped to its owner; the service key is
// used only server-side, with user_id taken from the verified JWT, never the client.
//
// Actions (JSON body):
//   { action: 'list', companyId?, slot? }
//   { action: 'create', companyId, name?, type? }        (manual backup)
//   { action: 'restore', backupId }                       (auto pre-restore backup first)
//   { action: 'rename', backupId, name }
//   { action: 'delete', backupId }
//   { action: 'import', slot, state }                     (validate + upload a save file)
// GET /api/backup?id=<uuid> — download a validated backup file (owner only).

import {ok, fail, verifyUser, rateLimit} from '../lib/dt/auth.js';
import {createDb} from '../lib/dt/db.js';
import {absDayOf} from '../lib/dt/simulate.js';

// Save validation shared with the import path (Phase 3/5).
function validateState(state) {
  if (!state || typeof state !== 'object' || Array.isArray(state)) return 'Not a valid save (no object)';
  if (!state.meta || typeof state.meta !== 'object' || Array.isArray(state.meta)) return 'Not a valid save (missing meta)';
  if (!state.time || typeof state.time !== 'object') return 'Not a valid save (missing time)';
  const { year, month, day } = state.time;
  if (![year, month, day].every(Number.isInteger) || year < 1 || month < 1 || month > 12 || day < 1)
    return 'Not a valid save (invalid calendar date)';
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  if (day > days[month - 1]) return 'Not a valid save (invalid calendar date)';
  if (typeof state.money !== 'number' || !Number.isFinite(state.money)) return 'Not a valid save (bad money)';
  let size;
  try { size = JSON.stringify(state).length; } catch { return 'Not a valid save (cannot serialize)'; }
  if (size > 5 * 1024 * 1024) return 'Save is too large (maximum 5 MB)';
  const SAVE_VERSION = 9;
  if ((state.meta.version || 0) > SAVE_VERSION) return `Save is from a newer game version (v${state.meta.version})`;
  return null;
}

export default async function handler(req, res) {
  if (req.method === 'GET') {
    const ctx = await verifyUser(req);
    if (!ctx) return fail(res, 401, 'unauthorized', 'Sign in first');
    if (rateLimit(req, res, 'backup', 60, 60e3)) return;
    const db = createDb();
    const rows = await db.select('backup_records', {
      user_id: `eq.${ctx.user.id}`,
      id: `eq.${String(req.query.id)}`,
      limit: '1',
    });
    if (!rows.length) return fail(res, 404, 'not_found', 'Backup not found');
    res.setHeader('content-disposition', `attachment; filename="device-tycoon-backup.json"`);
    return ok(res, rows[0].state);
  }

  if (req.method !== 'POST') return fail(res, 405, 'method', 'Use POST');
  const ctx = await verifyUser(req);
  if (!ctx) return fail(res, 401, 'unauthorized', 'Sign in first');
  if (rateLimit(req, res, 'backup', 120, 60e3)) return;

  const db = createDb();
  let body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch { return fail(res, 400, 'bad_json', 'Invalid JSON'); } }
  const uid = ctx.user.id;

  try {
    switch (body.action) {
      case 'list': {
        const params = { user_id: `eq.${uid}`, order: 'created_at.desc', limit: '100' };
        if (body.companyId) params.company_id = `eq.${body.companyId}`;
        if (body.slot) params.slot = `eq.${body.slot}`;
        const rows = await db.select('backup_records', params);
        return ok(res, { backups: rows.map(r => ({ id: r.id, name: r.name, type: r.type, slot: r.slot, size: r.size, createdAt: r.created_at })) });
      }

      case 'create': {
        const comps = await db.select('companies', { id: `eq.${body.companyId}`, user_id: `eq.${uid}`, limit: '1' });
        if (!comps.length) return fail(res, 404, 'not_found', 'Company not found');
        const c = comps[0];
        const row = await db.insert('backup_records', {
          user_id: uid, company_id: c.id, slot: c.slot,
          type: body.type || 'manual',
          name: body.name || `${c.name} — manual save`,
          state: c.state, size: JSON.stringify(c.state).length,
        });
        return ok(res, { backup: row[0] && { id: row[0].id, name: row[0].name, createdAt: row[0].created_at } });
      }

      case 'restore': {
        const rows = await db.select('backup_records', { id: `eq.${body.backupId}`, user_id: `eq.${uid}`, limit: '1' });
        if (!rows.length) return fail(res, 404, 'not_found', 'Backup not found');
        const b = rows[0];
        const err = validateState(b.state);
        if (err) return fail(res, 422, 'invalid', err);
        const comps = await db.select('companies', { id: `eq.${b.company_id}`, user_id: `eq.${uid}`, limit: '1' });
        if (!comps.length) return fail(res, 404, 'not_found', 'Original company no longer exists');
        const c = comps[0];
        // Safety net: snapshot current state before overwriting (never restore without a recovery point).
        await db.insert('backup_records', {
          user_id: uid, company_id: c.id, slot: c.slot, type: 'pre_restore',
          name: `Auto — before restoring "${b.name}"`,
          state: c.state, size: JSON.stringify(c.state).length,
        });
        const restoredAt = new Date().toISOString();
        const changed = await db.update('companies', {
          state: b.state, version: c.version + 1, abs_day: absDayOf(b.state),
          last_sim_at: restoredAt, updated_at: restoredAt, active_until: null,
        }, { id: `eq.${c.id}`, user_id: `eq.${uid}`, version: `eq.${c.version}` });
        if (!changed.length) return fail(res, 409, 'conflict', 'Company changed during restore. Refresh and try again.');
        return ok(res, { ok: true, restored: b.name });
      }

      case 'rename': {
        await db.update('backup_records', { name: String(body.name || '').slice(0, 120) },
          { id: `eq.${body.backupId}`, user_id: `eq.${uid}` }, 'none');
        return ok(res, { ok: true });
      }

      case 'delete': {
        await db.del('backup_records', { id: `eq.${body.backupId}`, user_id: `eq.${uid}` });
        return ok(res, { ok: true });
      }

      case 'import': {
        const err = validateState(body.state);
        if (err) return fail(res, 422, 'invalid', err);
        const slot = [1, 2, 3].includes(body.slot) ? body.slot : 1;
        const existing = await db.select('companies', { user_id: `eq.${uid}`, slot: `eq.${slot}`, limit: '1' });
        if (existing.length) {
          const c = existing[0];
          // Keep the old cloud state as a recovery point before replacing it.
          await db.insert('backup_records', {
            user_id: uid, company_id: c.id, slot, type: 'pre_restore',
            name: `Auto — before import to slot ${slot}`,
            state: c.state, size: JSON.stringify(c.state).length,
          });
          const importedAt = new Date().toISOString();
          const changed = await db.update('companies', {
            state: body.state, version: c.version + 1, abs_day: absDayOf(body.state),
            last_sim_at: importedAt, updated_at: importedAt, active_until: null,
          }, { id: `eq.${c.id}`, user_id: `eq.${uid}`, version: `eq.${c.version}` });
          if (!changed.length) return fail(res, 409, 'conflict', 'Company changed during import. Refresh and try again.');
          return ok(res, { ok: true, companyId: c.id, replaced: true });
        }
        const name = (body.state.meta && body.state.meta.companyName) || body.state.companyName || `Slot ${slot}`;
        const row = await db.insert('companies', {
          user_id: uid, name: String(name).slice(0, 60), slot, state: body.state,
          speed: 1, paused: false, abs_day: absDayOf(body.state),
        });
        return ok(res, { ok: true, companyId: row[0].id, replaced: false });
      }

      default:
        return fail(res, 400, 'unknown_action', 'Unknown action');
    }
  } catch (e) {
    return fail(res, 500, 'backup_failed', e.message);
  }
};

export { validateState };
