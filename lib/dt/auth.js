// Shared helpers for Device Tycoon API functions (Phases 2 & 6).
// Auth = Supabase JWT verification via /auth/v1/user (no extra deps).

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY;
const SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_KEY;
const ADMIN_EMAILS = (process.env.ADMIN_EMAILS || '')
  .split(',').map(s => s.trim().toLowerCase()).filter(Boolean);

function json(res, status, body) {
  res.statusCode = status;
  res.setHeader('content-type', 'application/json');
  res.end(JSON.stringify(body));
}

function ok(res, body) { json(res, 200, body); }

function fail(res, status, code, message) { json(res, status, { error: code, message }); }

// --- in-memory per-IP rate limiter (best effort per serverless instance) ---
// Returns true when the request was rejected (the 429 has been sent).
const buckets = new Map();
function rateLimit(req, res, key, limit, windowMs) {
  const ip = (req.headers['x-forwarded-for'] || req.headers['x-real-ip'] || 'local')
    .toString().split(',')[0].trim();
  const now = Date.now();
  const id = key + ':' + ip;
  const b = buckets.get(id);
  if (!b || now - b.start > windowMs) {
    buckets.set(id, { start: now, n: 1 });
    return false;
  }
  b.n += 1;
  if (b.n > limit) {
    json(res, 429, { error: 'rate_limited', message: 'Too many requests. Try again shortly.' });
    return true;
  }
  return false;
}

// Verify a Bearer token by asking Supabase who it belongs to.
// Returns { user } or null. Never trusts client-supplied user IDs.
async function verifyUser(req) {
  const auth = req.headers.authorization || '';
  if (!auth.startsWith('Bearer ')) return null;
  const token = auth.slice(7);
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) return null;
  try {
    const r = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
      headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${token}` },
    });
    if (!r.ok) return null;
    const user = await r.json();
    if (!user || !user.id) return null;
    return { user, token, email: (user.email || '').toLowerCase() };
  } catch {
    return null;
  }
}

function isAdmin(ctx) { return ctx && ADMIN_EMAILS.includes(ctx.email); }

// Cron authentication: Vercel Cron sends `Authorization: Bearer $CRON_SECRET`
// when the env var is set. `?key=` is accepted for external schedulers.
function isCron(req) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const auth = req.headers.authorization || '';
  if (auth === `Bearer ${secret}`) return true;
  try {
    const url = new URL(req.url, 'http://x');
    return url.searchParams.get('key') === secret;
  } catch { return false; }
}

export { json, ok, fail, rateLimit, verifyUser, isAdmin, isCron,  SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_KEY, ADMIN_EMAILS };
