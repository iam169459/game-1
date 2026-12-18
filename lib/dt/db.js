// Thin PostgREST wrapper (Phase 6). Runs with the service key on the server,
// so it bypasses RLS — every query below MUST be scoped by user_id in code.

import {SUPABASE_URL, SUPABASE_SERVICE_KEY} from './auth.js';

function headers(extra = {}) {
  return {
    apikey: SUPABASE_SERVICE_KEY,
    Authorization: `Bearer ${SUPABASE_SERVICE_KEY}`,
    'content-type': 'application/json',
    ...extra,
  };
}

function qs(params) {
  const u = new URLSearchParams();
  for (const [k, v] of Object.entries(params || {})) {
    if (v !== undefined && v !== null) u.set(k, v);
  }
  return u.toString();
}

function createDb() {
  async function select(table, params = {}) {
    const r = await fetch(`${SUPABASE_URL}/rest/v1/${table}?${qs(params)}`, {
      headers: headers({ prefer: 'count=exact' }),
    });
    if (!r.ok) throw new Error(`select ${table}: ${r.status} ${await r.text()}`);
    return r.json();
  }

  async function insert(table, row, returning = 'representation') {
    const r = await fetch(`${SUPABASE_URL}/rest/v1/${table}`, {
      method: 'POST',
      headers: headers({ prefer: `return=${returning}` }),
      body: JSON.stringify(row),
    });
    if (!r.ok) throw new Error(`insert ${table}: ${r.status} ${await r.text()}`);
    if (returning === 'representation') return r.json();
    return null;
  }

  // Optimistic update: filters should include the version check (CAS).
  async function update(table, values, filters = {}, returning = 'representation') {
    const r = await fetch(`${SUPABASE_URL}/rest/v1/${table}?${qs(filters)}`, {
      method: 'PATCH',
      headers: headers({ prefer: `return=${returning}` }),
      body: JSON.stringify(values),
    });
    if (!r.ok) throw new Error(`update ${table}: ${r.status} ${await r.text()}`);
    if (returning === 'representation') return r.json();
    const count = r.headers.get('content-range');
    return { count: count ? Number(count.split('/')[1]) : 0 };
  }

  async function del(table, filters = {}) {
    const r = await fetch(`${SUPABASE_URL}/rest/v1/${table}?${qs(filters)}`, { method: 'DELETE', headers: headers() });
    if (!r.ok) throw new Error(`delete ${table}: ${r.status} ${await r.text()}`);
    return true;
  }

  async function rpc(fn, args) {
    const r = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${fn}`, {
      method: 'POST',
      headers: headers(),
      body: JSON.stringify(args || {}),
    });
    if (!r.ok) throw new Error(`rpc ${fn}: ${r.status} ${await r.text()}`);
    return r.json();
  }

  return { select, insert, update, del, rpc };
}

export { createDb };
