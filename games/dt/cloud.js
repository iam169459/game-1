// Device Tycoon cloud sync (Phases 2, 3, 4 client side, 5, 7, 8).
// Activates only when /api/config.js provides a Supabase URL; otherwise the
// game runs in local mode exactly as before.

(function () {
  const supa = window.DT_SUPA;
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmtM = (n) => {
    const v = Number(n) || 0;
    if (Math.abs(v) >= 1e9) return '$' + (v / 1e9).toFixed(2) + 'B';
    if (Math.abs(v) >= 1e6) return '$' + (v / 1e6).toFixed(2) + 'M';
    if (Math.abs(v) >= 1e3) return '$' + (v / 1e3).toFixed(1) + 'K';
    return '$' + Math.round(v);
  };
  const fmtDate = (iso) => iso ? new Date(iso).toLocaleString() : '—';
  const ago = (iso) => {
    if (!iso) return 'never';
    const s = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
    if (s < 60) return s + 's ago';
    if (s < 3600) return Math.floor(s / 60) + 'm ago';
    if (s < 86400) return Math.floor(s / 3600) + 'h ago';
    return Math.floor(s / 86400) + 'd ago';
  };

  function absDayOf(state) {
    return window.DT_DATA.absoluteDay(state.time.year, state.time.month, state.time.day);
  }

  function rowDay(row) {
    if (!row || !row.state || !row.state.time) return Number(row && row.abs_day) || 0;
    return absDayOf(row.state);
  }

  const C = {
    mode: 'local',
    user: null,
    row: null,
    status: { lastSave: null, lastBackup: null, lastSim: null, errors: [], syncing: false },
    onState: null,       // UI hook: re-render after adopting remote state
    _hb: null,
    _booting: false,
  };

  const configured = () => !!(supa.cfg && supa.cfg.url);
  const playing = () => !!(window.DT_ENGINE && window.DT_ENGINE.state && !C._booting);
  const api = async (path, body) => {
    if (!supa.request) throw new Error('Cloud API unavailable');
    await supa.ensureSession().catch(() => null);
    const token = supa.session && supa.session.access_token;
    if (!token) throw new Error('Your session expired. Please sign in again.');
    const r = await fetch(path, {
      method: 'POST',
      headers: { 'content-type': 'application/json', Authorization: 'Bearer ' + token },
      body: JSON.stringify(body || {}),
    });
    return { ok: r.ok, status: r.status, data: await r.json().catch(() => ({})) };
  };

  function err(...args) { C.status.errors.unshift(args.join(' ')); C.status.errors = C.status.errors.slice(0, 5); C.emitChange(); }
  C.emitChange = () => { if (typeof window.DT_UI !== 'undefined' && window.DT_UI.render) window.DT_UI.render(false); };
  function toast(icon, text, kind) { if (window.DT_UI && window.DT_UI.toast) window.DT_UI.toast(icon, text, kind); }
  function modal(title, html, actions) { if (window.DT_UI && window.DT_UI.modal) window.DT_UI.modal(title, html, actions); }
  function closeModal() { if (window.DT_UI && window.DT_UI.closeModal) window.DT_UI.closeModal(); }

  // ================= status pill =================
  C.pill = function () {
    if (!configured()) return `<span class="dt-cloud-pill" title="Cloud not configured">💻 Local mode</span>`;
    if (!C.user) return `<button class="dt-cloud-pill dt-cloud-btn" onclick="DT_CLOUD.showAuthModal()">☁️ Sign in</button>`;
    const st = C.status.errors.length ? '⚠️ Sync error' : (C.status.lastSave ? '☁️ Saved ' + ago(C.status.lastSave) : '☁️ Synced');
    return `<button class="dt-cloud-pill dt-cloud-btn" onclick="DT_UI.nav('cloud')">${st}</button>`;
  };

  // ================= boot =================
  C.init = async function () {
    if (!configured()) { C.mode = 'local'; return; }
    C.mode = 'cloud';
    const s = await supa.ensureSession().catch(() => null);
    if (s && s.user) { C.user = s.user; await afterLogin(); }
  };

  async function afterLogin() {
    try {
      // Process any elapsed offline time before loading the cloud company.
      // The endpoint is user-scoped and is also safe to call when nothing is due.
      const catchup = await api('/api/sim', {});
      if (!catchup.ok) throw new Error((catchup.data && catchup.data.message) || 'Could not process offline progress');
      const rows = await supa.rest('companies', { params: { order: 'slot' } });
      if (!rows.length && playing() && window.DT_ENGINE.state.meta && !window.DT_ENGINE.state.meta.cloudId) {
        await offerMigration(rows);
      } else if (rows.length) {
        if (playing()) await chooseCompany(rows);
        else await playCompany(rows[0]);
        await showOfflineReports();
      } else if (!playing()) {
        await playCompany(null); // no company yet — will create on first save
      }
      startHeartbeat();
      C.emitChange();
    } catch (e) { err('Cloud load failed: ' + e.message); }
  }

  async function chooseCompany(rows) {
    if (!rows.length) return;
    if (rows.length === 1) return adoptRow(rows[0]);
    modal('☁️ Choose a company', `<p class="dt-muted">Your account has several companies. Which one do you want to play now?</p>` +
      rows.map(r => `<button class="dt-btn dt-full" onclick="DT_CLOUD._pickCompany('${r.id}')">${esc(r.name)} — Slot ${r.slot} (day ${rowDay(r) + 1}, ${ago(r.updated_at)})</button>`).join(''), []);
  }
  C._pickCompany = async function (id) {
    closeModal();
    const rows = await supa.rest('companies', { params: { id: 'eq.' + id } });
    if (rows.length) await adoptRow(rows[0]);
  };

  // ================= adopt / load server state =================
  async function adoptRow(row, { silent } = {}) {
    const E = window.DT_ENGINE;
    C._booting = true;
    try {
      const migrated = E.migrate(row.state);
      if (!migrated) throw new Error('Cloud save incompatible');
      E.state = migrated;
      row.state = migrated;
      row.abs_day = absDayOf(migrated);
      E.setSpeed(row.paused ? 0 : (row.speed || 1));
      C.row = row;
      C.status.lastSim = row.last_sim_at;
      if (!silent) toast('☁️', `Loaded "${row.name}" from the cloud (day ${rowDay(row) + 1})`, 'success');
      if (C.onState) C.onState();
    } finally { C._booting = false; }
  }

  C.playCompany = playCompany;
  async function playCompany(row) {
    if (row) return adoptRow(row);
    // No cloud company yet: create one from the current game (fresh or local startup game).
    const E = window.DT_ENGINE;
    if (!E.state) return;
    const state = JSON.parse(JSON.stringify(E.state));
    state.meta = state.meta || {};
    state.meta.version = window.DT_DATA.SAVE_VERSION; state.meta.savedAt = Date.now();
    const slot = 1;
    const name = (state.meta.companyName || 'My Company').slice(0, 60);
    const created = await supa.rest('companies', {
      method: 'POST', prefer: 'return=representation',
      body: { user_id: C.user.id, name, slot, state, speed: 1, paused: true, abs_day: absDayOf(state) },
    });
    if (created && created.length) { C.row = created[0]; toast('☁️', 'Company connected to the cloud', 'success'); }
  }

  // ================= local save migration (Phase 3) =================
  async function offerMigration() {
    const slots = [];
    for (let i = 1; i <= 3; i++) {
      const raw = localStorage.getItem('dtc-slot-' + i);
      if (raw) { try { slots.push({ slot: i, data: JSON.parse(raw) }); } catch { /* skip */ } }
    }
    const rawAuto = localStorage.getItem('dtc-slot-auto');
    if (rawAuto) { try { slots.push({ slot: 'auto', data: JSON.parse(rawAuto) }); } catch { /* skip */ } }
    if (!slots.length) return;
    modal('☁️ Found local saves', `
      <p class="dt-muted">Welcome, <strong>${esc(username())}</strong>! We found Device Tycoon saves on this device.
      Upload them to your account so you can continue on any computer. Your local copies are kept as backups.</p>
      ${slots.map(s => `<label class="dt-check"><input type="checkbox" class="dt-mig-slot" value="${s.slot}" checked> Slot ${s.slot}: ${esc(s.data.meta && s.data.meta.companyName || 'Company')} — day ${s.data.time.day}</label>`).join('')}
      <p class="dt-muted dt-small">Saves are validated and verified after upload.</p>`,
      [{ label: 'Upload to cloud', primary: true, onClick: () => { const picked = [...document.querySelectorAll('.dt-mig-slot:checked')].map(x => x.value); closeModal(); migrateSlots(picked); } }]);
  }
  async function migrateSlots(slots) {
    let okN = 0, failN = 0;
    const usedSlots = new Set();
    for (const slot of slots) {
      const raw = localStorage.getItem('dtc-slot-' + slot);
      if (!raw) { failN++; continue; }
      let state;
      try { state = JSON.parse(raw); } catch { failN++; continue; }
      if (!state || !state.meta || !state.time || typeof state.money !== 'number' || (state.meta.version || 0) > window.DT_DATA.SAVE_VERSION) { failN++; continue; }
      // The browser has three manual slots plus an autosave slot, while cloud
      // companies are limited to three slots. Map autosave to the first free
      // slot instead of blindly colliding with manual slot 1.
      let useSlot = slot === 'auto' ? [1, 2, 3].find(n => !usedSlots.has(n)) : Number(slot);
      if (![1, 2, 3].includes(useSlot) || usedSlots.has(useSlot)) { failN++; continue; }
      usedSlots.add(useSlot);
      try {
        const name = (state.meta.companyName || 'Slot ' + useSlot).slice(0, 60);
        const created = await supa.rest('companies', {
          method: 'POST', prefer: 'return=representation',
          body: { user_id: C.user.id, name, slot: useSlot, state, speed: 1, paused: true, abs_day: absDayOf(state) },
        });
        const saved = created && created[0];
        if (!saved) throw new Error('upload failed');
        const verify = await supa.rest('companies', { params: { id: 'eq.' + saved.id } });
        if (!verify.length || JSON.stringify(verify[0].state) !== JSON.stringify(state)) throw new Error('verification failed');
        okN++;
        if (!C.row) await adoptRow(saved, { silent: true });
      } catch (e) { failN++; err('Migration of slot ' + slot + ': ' + e.message); }
    }
    toast(okN ? '☁️' : '⚠️', okN ? `Uploaded ${okN} save${okN > 1 ? 's' : ''} to your account${failN ? ` (${failN} failed)` : ''}` : 'Migration failed — local saves kept', okN ? 'success' : 'warn');
    C.emitChange();
  }

  // ================= push / pull =================
  async function pull() {
    const rows = await supa.rest('companies', { params: { id: 'eq.' + C.row.id } });
    return rows[0] || null;
  }

  C.pushSave = async function (reason) {
    if (!configured() || !C.user || !playing() || C._booting) return;
    if (!C.row) return playCompany(null);
    await supa.ensureSession().catch(() => null);
    if (!supa.session || !supa.session.access_token) throw new Error('Session expired; sign in again to sync.');
    const E = window.DT_ENGINE;
    const state = JSON.parse(JSON.stringify(E.state));
    state.meta = state.meta || {};
    const savedAt = new Date().toISOString();
    state.meta.version = window.DT_DATA.SAVE_VERSION; state.meta.savedAt = Date.now();
    C.status.syncing = true; C.emitChange();
    try {
      const updated = await supa.rest('companies', {
        method: 'PATCH', prefer: 'return=representation',
        params: { id: 'eq.' + C.row.id, version: 'eq.' + C.row.version },
        // The state snapshot and simulation frontier must move together. Otherwise
        // the worker can replay days already simulated in this browser.
        body: {
          state, version: C.row.version + 1, abs_day: absDayOf(state),
          speed: state.time.speed || 1, paused: !!state.time.paused,
          last_sim_at: savedAt, active_until: new Date(Date.now() + 180e3).toISOString(),
          updated_at: savedAt
        },
      });
      if (updated && updated.length) {
        C.row = updated[0];
        C.status.lastSave = new Date().toISOString();
      } else {
        const remote = await pull();
        if (remote) { C.row = remote; await handleConflict(remote, state); }
      }
    } catch (e) { err('Save upload failed: ' + e.message); }
    C.status.syncing = false; C.emitChange();
  };

  async function handleConflict(remote, localState) {
    const remoteDay = rowDay(remote);
    if (remoteDay >= absDayOf(localState)) {
      modal('⚠️ Save conflict', `
        <p>This company was updated from another device or by the background simulation
        while your browser had an older copy.</p>
        <p class="dt-muted dt-small">Cloud copy: <strong>day ${remoteDay + 1}</strong> (${ago(remote.updated_at)}) ·
        Your copy: <strong>day ${absDayOf(localState) + 1}</strong></p>`,
        [
          { label: 'Load cloud version', primary: true, onClick: async () => { closeModal(); await adoptRow(remote); } },
          { label: 'Keep mine (cloud is backed up first)', onClick: () => overwriteCloud(localState) },
        ]);
    } else {
      await overwriteCloud(localState); // local is strictly newer — safe to push
    }
  }

  async function overwriteCloud(localState) {
    try {
      const safety = await api('/api/backup', {
        action: 'create', companyId: C.row.id,
        name: `Safety copy before overwrite (${new Date().toLocaleString()})`,
        type: 'pre_restore'
      });
      if (!safety.ok) throw new Error('Could not create the safety backup; cloud copy was not overwritten.');
      const savedAt = new Date().toISOString();
      const updated = await supa.rest('companies', {
        method: 'PATCH', prefer: 'return=representation',
        params: { id: 'eq.' + C.row.id, version: 'eq.' + C.row.version },
        body: {
          state: localState, version: C.row.version + 1, abs_day: absDayOf(localState),
          speed: localState.time.speed || 1, paused: !!localState.time.paused,
          last_sim_at: savedAt, active_until: new Date(Date.now() + 180e3).toISOString(),
          updated_at: savedAt
        },
      });
      if (updated && updated.length) { C.row = updated[0]; C.status.lastSave = new Date().toISOString(); toast('☁️', 'Cloud updated (old copy kept as backup)', 'success'); }
    } catch (e) { err('Overwrite failed: ' + e.message); }
    C.emitChange();
  }

  // ================= heartbeat (Phase 4 client side) =================
  function startHeartbeat() {
    if (C._hb) clearInterval(C._hb);
    C._hb = setInterval(heartbeat, 60e3);
    window.addEventListener('pagehide', () => { if (playing()) C.pushSave('pagehide'); });
  }

  async function heartbeat() {
    if (!C.user || C._booting) return;
    try {
      await supa.ensureSession().catch(() => null);
      if (!supa.session || !supa.session.access_token) return;
      if (playing() && C.row) {
        // A heartbeat is also a durable snapshot. It advances last_sim_at with
        // exactly the state the worker will resume from when this tab disappears.
        await C.pushSave('heartbeat');
        C.status.lastSim = C.row && C.row.last_sim_at;
      } else {
        const rows = await supa.rest('companies', { params: { order: 'updated_at.desc', limit: '10' } });
        if (rows.length) C.status.lastSim = rows[0].last_sim_at;
      }
      C.emitChange();
    } catch (e) { err('Heartbeat failed: ' + e.message); }
  }

  // Called on engine 'time' events (speed/pause changes) and 'saved' (autosave).
  C.onSpeedChange = function () { if (C.user && playing()) C.pushSave('speed'); };
  C.onLocalSave = function () { if (C.user) C.pushSave('saved'); };

  // ================= offline reports (Phase 8) =================
  async function showOfflineReports() {
    try {
      const events = await supa.rest('simulation_events', { params: { seen: 'eq.false', order: 'created_at.desc', limit: '5' } });
      if (!events.length) return;
      const html = events.map(ev => {
        const d = ev.data || {};
        return `<div class="dt-card dt-offline-card">
          <strong>${d.days ? '⏱️ ' + d.days + ' in-game day' + (d.days > 1 ? 's' : '') + ' passed' : '📊 Company update'}</strong>
          <div class="dt-small dt-muted">${fmtDate(ev.created_at)}</div>
          <div>💰 Cash ${d.money >= 0 ? '+' : ''}${fmtM(d.money)}</div>
          <div>📦 ${d.unitsSold || 0} units sold · ${fmtM(d.revenue || 0)} revenue</div>
          ${d.researchDone ? `<div>🔬 ${d.researchDone} research completed</div>` : ''}
          <div>🏛️ Valuation ${fmtM(d.valuation || 0)} (was ${fmtM(d.valuationBefore || 0)})</div>
        </div>`;
      }).join('');
      modal('👋 Welcome back!', `<p class="dt-muted">Your company kept operating while you were away.</p>` + html, []);
      await supa.rest('simulation_events', { method: 'PATCH', params: { seen: 'eq.false', id: 'in.(' + events.map(e => e.id).join(',') + ')' }, body: { seen: true } });
    } catch (e) { err('Offline report failed: ' + e.message); }
  }

  // ================= auth (Phase 2 & 7) =================
  const username = () => (C.user && C.user.user_metadata && C.user.user_metadata.username) || (C.user && C.user.email || '').split('@')[0] || 'Player';
  const authMessage = (text) => {
    const el = $('dt-auth-msg');
    if (el) el.textContent = text;
    else toast('⚠️', text, 'warn');
  };
  const confirmationError = (error) => !!(error && ((error.data && error.data.error_code === 'email_not_confirmed') || /confirm/i.test(error.message || '')));

  C.showAuthModal = function () {
    modal('☁️ Cloud account', `
      <div id="dt-auth-tabs">
        <label class="dt-label">Email</label><input id="dt-auth-email" class="dt-input" type="email" placeholder="you@example.com">
        <label class="dt-label">Password</label><input id="dt-auth-pass" class="dt-input" type="password" placeholder="At least 6 characters">
        <label class="dt-label">Username <span class="dt-muted dt-small">(sign-up only)</span></label><input id="dt-auth-user" class="dt-input" placeholder="e.g. techboss">
        <div id="dt-auth-msg" class="dt-muted dt-small" style="margin-top:8px"></div>
      </div>`, [
      { label: 'Sign in', primary: true, onClick: doLogin },
      { label: 'Create account', onClick: doSignup },
      { label: 'Resend confirmation', onClick: doResend },
      { label: 'Forgot password', onClick: doReset },
    ]);
  };

  async function doLogin() {
    const email = $('dt-auth-email').value.trim(), pass = $('dt-auth-pass').value;
    if (!email || !pass) return authMessage('Enter your email and password.');
    authMessage('Signing in…');
    try {
      await supa.login(email, pass);
      if (!supa.session || !supa.session.user) throw new Error('Sign-in response was incomplete');
      C.user = supa.session.user;
      closeModal(); toast('☁️', 'Signed in as ' + username(), 'success');
      await afterLogin();
      if (C.onState) C.onState();
    } catch (e) {
      authMessage('⚠️ ' + e.message + (confirmationError(e) ? ' Use Resend confirmation to get a new link.' : ''));
    }
  }
  async function doSignup() {
    const email = $('dt-auth-email').value.trim(), pass = $('dt-auth-pass').value, uname = $('dt-auth-user').value.trim();
    if (!email || !pass) return authMessage('Enter your email and password.');
    authMessage('Creating account…');
    try {
      await supa.signup(email, pass, uname || email.split('@')[0]);
      if (supa.session && supa.session.user) {
        C.user = supa.session.user;
        closeModal(); toast('☁️', 'Account created and signed in', 'success');
        await afterLogin();
        if (C.onState) C.onState();
      } else {
        authMessage('✉️ Check your inbox to confirm your email, then sign in. If it does not arrive, use Resend confirmation.');
      }
    } catch (e) { authMessage('⚠️ ' + e.message); }
  }
  async function doResend() {
    const email = $('dt-auth-email').value.trim();
    if (!email) return authMessage('Enter your email first.');
    authMessage('Sending confirmation email…');
    try {
      await supa.resendConfirmation(email);
      authMessage('✉️ Confirmation email sent. Check your inbox and spam folder.');
    } catch (e) { authMessage('⚠️ ' + e.message); }
  }
  async function doReset() {
    const email = $('dt-auth-email').value.trim();
    if (!email) return authMessage('Enter your email first.');
    try { await supa.resetPassword(email); authMessage('✉️ Password recovery email sent.'); }
    catch (e) { authMessage('⚠️ ' + e.message); }
  }

  C.logout = async function () {
    // Commit the latest live state before ending the session.
    if (C.user && playing() && C.row) {
      try {
        await C.pushSave('logout');
        if (C.row) {
          await supa.rest('companies', {
            method: 'PATCH',
            params: { id: 'eq.' + C.row.id, version: 'eq.' + C.row.version },
            body: { active_until: new Date().toISOString() },
          });
        }
      } catch (e) { err('Could not finish cloud save before logout: ' + e.message); }
    }
    await supa.logout('local');
    C.user = null; C.row = null;
    toast('☁️', 'Signed out — your last cloud save is preserved', 'success');
    C.emitChange();
  };

  // ================= account management =================
  C.changeUsername = async function () {
    const v = prompt('New username:'); if (!v) return;
    try {
      await supa.rest('profiles', { method: 'PATCH', params: { id: 'eq.' + C.user.id }, body: { username: v } });
      await supa.updateUser({ data: { username: v } });
      C.user.user_metadata = { ...(C.user.user_metadata || {}), username: v };
      toast('✅', 'Username updated', 'success'); C.emitChange();
    } catch (e) { toast('⚠️', e.message, 'warn'); }
  };
  C.changePassword = async function () {
    const v = prompt('New password (min 6 characters):'); if (!v) return;
    try { await supa.updateUser({ password: v }); toast('✅', 'Password updated', 'success'); }
    catch (e) { toast('⚠️', e.message, 'warn'); }
  };
  C.signOutAll = async function () {
    if (!confirm('Sign out on ALL devices?')) return;
    await supa.logout('global');
    C.user = null; C.row = null; C.emitChange();
    toast('☁️', 'Signed out everywhere', 'success');
  };
  C.deleteAccount = async function () {
    if (!confirm('Permanently delete your account and ALL cloud companies and backups? This cannot be undone.')) return;
    if (!confirm('Really sure? Download a backup first if in doubt.')) return;
    const r = await api('/api/account', { action: 'delete' });
    if (r.ok) { await supa.logout('local'); C.user = null; C.row = null; alert('Account deleted.'); location.reload(); }
    else toast('⚠️', (r.data && r.data.message) || 'Deletion failed', 'warn');
  };
  C.exportData = async function () {
    const r = await api('/api/account', { action: 'export' });
    if (!r.ok) return toast('⚠️', 'Export failed', 'warn');
    const blob = new Blob([JSON.stringify(r.data, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = 'device-tycoon-account-export.json'; a.click();
  };

  // ================= backups (Phase 5) =================
  C.listBackups = async function () {
    try {
      const r = await api('/api/backup', { action: 'list', companyId: C.row ? C.row.id : undefined });
      if (r.ok) { C.status.lastBackup = r.data.backups[0] ? r.data.backups[0].createdAt : C.status.lastBackup; return r.data.backups; }
    } catch (e) { err('Backup list failed: ' + e.message); }
    return [];
  };

  C.createBackup = async function () {
    if (!C.user) return toast('⚠️', 'Sign in to create cloud backups', 'warn');
    if (!C.row) return toast('⚠️', 'No cloud company yet', 'warn');
    // Snapshot the live in-memory game first so a manual backup is not stale.
    await C.pushSave('manual-backup');
    if (!C.row) return toast('⚠️', 'Cloud save is not available', 'warn');
    const r = await api('/api/backup', {
      action: 'create', companyId: C.row.id,
      name: `${(window.DT_ENGINE.state.meta.companyName || 'Company')} — manual save`,
      type: 'manual'
    });
    toast(r.ok ? '💾' : '⚠️', r.ok ? 'Backup created' : ((r.data && r.data.message) || 'Backup failed'), r.ok ? 'success' : 'warn');
    C.emitChange();
  };

  C.downloadBackup = async function (id) {
    const r = await fetch('/api/backup?id=' + id, { headers: { Authorization: 'Bearer ' + (supa.session && supa.session.access_token) } });
    if (!r.ok) return toast('⚠️', 'Download failed', 'warn');
    const blob = new Blob([await r.text()], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = 'device-tycoon-backup.json'; a.click();
  };

  C.restoreBackup = async function (id, name) {
    if (!confirm(`Restore "${name}"? Your current progress is backed up automatically first.`)) return;
    const r = await api('/api/backup', { action: 'restore', backupId: id });
    if (!r.ok) return toast('⚠️', (r.data && r.data.message) || 'Restore failed', 'warn');
    toast('✅', 'Backup restored', 'success');
    const rows = await pull().catch(() => null);
    if (rows) await adoptRow(rows);
  };

  C.renameBackup = async function (id) {
    const v = prompt('New backup name:'); if (!v) return;
    await api('/api/backup', { action: 'rename', backupId: id, name: v });
    C.emitChange();
  };

  C.deleteBackup = async function (id) {
    if (!confirm('Delete this backup?')) return;
    await api('/api/backup', { action: 'delete', backupId: id });
    C.emitChange();
  };

  C.uploadBackupFile = async function (input) {
    const file = input.files[0]; if (!file) return;
    let state;
    try { state = JSON.parse(await file.text()); }
    catch { return toast('⚠️', 'Not a valid save file (bad JSON)', 'warn'); }
    if (!state || !state.meta || !state.time || typeof state.money !== 'number')
      return toast('⚠️', 'Not a valid Device Tycoon save', 'warn');
    if ((state.meta.version || 0) > window.DT_DATA.SAVE_VERSION) return toast('⚠️', 'Save is from a newer game version', 'warn');
    const slot = C.row ? C.row.slot : 1;
    const r = await api('/api/backup', { action: 'import', slot, state });
    if (r.ok) {
      toast('☁️', r.data.replaced ? 'Backup imported (old cloud state kept as recovery point)' : 'Backup imported', 'success');
      const rows = await pull().catch(() => null);
      if (rows) await adoptRow(rows);
    } else toast('⚠️', (r.data && r.data.message) || 'Import failed', 'warn');
  };

  // ================= admin (Phase 9) =================
  C.adminStats = null;
  C.loadAdmin = async function () {
    const r = await fetch('/api/admin', { headers: { Authorization: 'Bearer ' + (supa.session && supa.session.access_token) } });
    if (r.status === 403) return (C.isAdmin = false, null);
    if (!r.ok) return null;
    C.isAdmin = true;
    const data = await r.json();
    C.adminStats = data.stats;
    return data.stats;
  };

  // ================= view (Phase 7) =================
  C.renderView = function () {
    if (!configured()) {
      return `<h3 class="dt-h3">☁️ Cloud &amp; Backups</h3>
        <div class="dt-card"><p>Cloud features are not configured on this deployment. The game runs in
        <strong>local mode</strong> — saves live in this browser only, on the Settings page.</p>
        <p class="dt-muted dt-small">To enable accounts, cloud saves and 24/7 simulation, configure Supabase
        (see DEPLOYMENT.md in the repository).</p></div>`;
    }
    if (!C.user) {
      return `<h3 class="dt-h3">☁️ Cloud &amp; Backups</h3>
        <div class="dt-card">
          <p>Sign in to sync your company across devices, get automatic backups, and let your company
          keep running while you're offline.</p>
          <button class="dt-btn dt-btn-primary" onclick="DT_CLOUD.showAuthModal()">☁️ Sign in / Create account</button>
          <p class="dt-muted dt-small">Your current local game keeps working and can be migrated to your account afterwards.</p>
        </div>`;
    }

    const backNote = `Automatic backups: last 7 daily · 4 weekly · 3 monthly, plus a safety copy before every restore/import/overwrite.`;
    return `
      ${sectionTitleSafe('👤 Account')}
      <div class="dt-card dt-row">
        <div><strong>${esc(username())}</strong><div class="dt-muted dt-small">${esc(C.user.email || '')} · member since ${fmtDate(C.user.created_at)}</div></div>
        <div class="dt-actions">
          <button class="dt-btn" onclick="DT_CLOUD.changeUsername()">Rename</button>
          <button class="dt-btn" onclick="DT_CLOUD.changePassword()">Password</button>
          <button class="dt-btn" onclick="DT_CLOUD.exportData()">⬇️ Export data</button>
          <button class="dt-btn" onclick="DT_CLOUD.signOutAll()">Sign out all</button>
          <button class="dt-btn" onclick="DT_CLOUD.logout()">Sign out</button>
          <button class="dt-btn dt-btn-danger" onclick="DT_CLOUD.deleteAccount()">Delete account</button>
        </div>
      </div>
      ${sectionTitleSafe('🔄 Sync status')}
      <div class="dt-card">
        <div class="dt-grid-3">
          <div><div class="dt-muted dt-small">Last cloud save</div><strong>${ago(C.status.lastSave)}</strong></div>
          <div><div class="dt-muted dt-small">Last simulation</div><strong>${ago(C.status.lastSim)}</strong></div>
          <div><div class="dt-muted dt-small">Last backup</div><strong>${ago(C.status.lastBackup)}</strong></div>
        </div>
        ${C.status.errors.length ? `<p class="dt-small" style="color:var(--dt-bad)">⚠️ ${esc(C.status.errors[0])}</p>` : '<p class="dt-muted dt-small">✅ Everything synced.</p>'}
      </div>
      ${sectionTitleSafe('💾 Backups')}
      <div class="dt-card">
        <div class="dt-actions" style="margin-bottom:8px">
          <button class="dt-btn dt-btn-primary" onclick="DT_CLOUD.createBackup()">＋ New backup</button>
          <label class="dt-btn" style="cursor:pointer">⬆️ Upload backup file<input type="file" accept=".json,application/json" style="display:none" onchange="DT_CLOUD.uploadBackupFile(this)"></label>
        </div>
        <div id="dt-backup-list">Loading…</div>
        <p class="dt-muted dt-small">${backNote}</p>
      </div>
      <div id="dt-admin-section"></div>`;
  };

  function sectionTitleSafe(t) { return `<h3 class="dt-h3">${t}</h3>`; }

  C.afterRender = async function () {
    if (window.DT_UI.currentView !== 'cloud' || !C.user) return;
    const list = $('dt-backup-list');
    if (list) {
      const backups = await C.listBackups();
      list.innerHTML = backups.length ? backups.map(b => `<div class="dt-row dt-brow">
        <div><strong>${esc(b.name)}</strong><div class="dt-muted dt-small">${b.type} · ${(b.size / 1024).toFixed(1)} KB · ${fmtDate(b.createdAt)}</div></div>
        <div class="dt-actions">
          <button class="dt-btn" onclick="DT_CLOUD.downloadBackup('${b.id}')">⬇️</button>
          <button class="dt-btn" onclick="DT_CLOUD.restoreBackup('${b.id}','${esc(b.name).replace(/'/g, '')}')">Restore</button>
          <button class="dt-btn" onclick="DT_CLOUD.renameBackup('${b.id}')">✏️</button>
          <button class="dt-btn" onclick="DT_CLOUD.deleteBackup('${b.id}')">🗑️</button>
        </div></div>`).join('') : '<p class="dt-muted">No backups yet.</p>';
    }
    const adminEl = $('dt-admin-section');
    if (adminEl && !adminEl.dataset.done) {
      adminEl.dataset.done = '1';
      const stats = await C.loadAdmin();
      if (stats) {
        adminEl.innerHTML = sectionTitleSafe('🛡️ Admin monitoring') + `<div class="dt-card"><div class="dt-grid-3">
          <div><div class="dt-muted dt-small">Accounts</div><strong>${stats.accounts}</strong></div>
          <div><div class="dt-muted dt-small">Companies</div><strong>${stats.companies}</strong></div>
          <div><div class="dt-muted dt-small">Active players (15m)</div><strong>${stats.active_players}</strong></div>
          <div><div class="dt-muted dt-small">Last sim run</div><strong>${ago(stats.last_sim)}</strong></div>
          <div><div class="dt-muted dt-small">Sim runs (24h)</div><strong>${stats.ticks_24h}</strong></div>
          <div><div class="dt-muted dt-small">Backups</div><strong>${stats.backups} (${(stats.backup_bytes / 1024 / 1024).toFixed(1)} MB)</strong></div>
        </div></div>`;
      }
    }
  };

  window.DT_CLOUD = C;
})();
