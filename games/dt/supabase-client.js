// Minimal fetch-based Supabase client (Phases 2 & 3).
// No SDK dependency: talks to Supabase Auth + PostgREST over REST so the game
// keeps its zero-build-step purity. Sessions live in localStorage so login
// survives reloads and works across devices.

(function () {
  const cfg = (typeof window !== 'undefined' && window.DT_CLOUD_CONFIG) || {};
  const SESSION_KEY = 'dt-supabase-auth';

  let session = null;

  function loadSession() {
    try {
      const raw = localStorage.getItem(SESSION_KEY);
      session = raw ? JSON.parse(raw) : null;
    } catch { session = null; }
    return session;
  }

  function saveSession(s) {
    session = s;
    if (s) localStorage.setItem(SESSION_KEY, JSON.stringify(s));
    else localStorage.removeItem(SESSION_KEY);
  }

  function appUrl() {
    return window.location.origin + window.location.pathname;
  }

  async function request(path, opts = {}) {
    if (!cfg.url) throw new Error('Cloud not configured');
    const requestPath = opts.redirectTo ? path + (path.includes('?') ? '&' : '?') + 'redirect_to=' + encodeURIComponent(opts.redirectTo) : path;
    const r = await fetch(cfg.url + requestPath, {
      method: opts.method || 'GET',
      headers: {
        apikey: cfg.anon,
        'content-type': 'application/json',
        ...(session ? { Authorization: `Bearer ${session.access_token}` } : {}),
        ...(opts.headers || {}),
      },
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
    });
    const text = await r.text();
    let data = null;
    try { data = text ? JSON.parse(text) : null; } catch { data = text; }
    if (!r.ok) {
      const err = new Error((data && (data.error_description || data.msg || data.message)) || `Request failed (${r.status})`);
      err.status = r.status;
      err.data = data;
      throw err;
    }
    return data;
  }

  async function signup(email, password, username) {
    const data = await request('/auth/v1/signup', { method: 'POST', body: { email, password, data: { username } }, redirectTo: appUrl() });
    const session = data && (data.access_token ? data : data.session);
    if (session && session.access_token) saveSession(session);
    return data;
  }

  async function login(email, password) {
    const data = await request('/auth/v1/token?grant_type=password', { method: 'POST', body: { email, password } });
    saveSession(data);
    return data;
  }

  async function refresh() {
    if (!session || !session.refresh_token) return null;
    try {
      const data = await request('/auth/v1/token?grant_type=refresh_token', { method: 'POST', body: { refresh_token: session.refresh_token } });
      saveSession(data);
      return data;
    } catch (e) {
      if (e.status === 400 || e.status === 401) saveSession(null);
      throw e;
    }
  }

  async function logout(scope) {
    try { await request(`/auth/v1/logout?scope=${scope || 'local'}`, { method: 'POST' }); } catch { /* ignore */ }
    saveSession(null);
  }

  // Make sure we have a live token; refresh when close to expiry.
  async function ensureSession() {
    if (!session) return null;
    const expiresAt = (session.expires_at || 0) * 1000;
    if (Date.now() > expiresAt - 60e3) {
      try { await refresh(); } catch { return null; }
    }
    return session;
  }

  async function updateUser(attrs) { return request('/auth/v1/user', { method: 'PUT', body: attrs }); }

  function resetPassword(email) {
    return request('/auth/v1/recover', { method: 'POST', body: { email }, redirectTo: appUrl() });
  }

  function resendConfirmation(email) {
    return request('/auth/v1/resend', { method: 'POST', body: { type: 'signup', email }, redirectTo: appUrl() });
  }

  // PostgREST with RLS (client uses the user's own token).
  async function rest(table, opts = {}) {
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries(opts.params || {})) if (v !== undefined) params.set(k, v);
    const headers = {};
    if (opts.prefer) headers.prefer = opts.prefer;
    return request(`/rest/v1/${table}?${params}`, {
      method: opts.method || 'GET',
      body: opts.body,
      headers,
    });
  }

  loadSession();

  window.DT_SUPA = { cfg, get session() { return session || loadSession(); }, loadSession, saveSession,
    signup, login, refresh, logout, ensureSession, updateUser, resetPassword, resendConfirmation, rest, request };
})();
