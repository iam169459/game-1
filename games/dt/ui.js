(function () {
  'use strict';

  const E = window.DT_ENGINE;
  const D = window.DT_DATA;

  const UI = {};
  window.DT_UI = UI;
  UI.currentView = 'dashboard';
  UI.lastRender = 0;

  // ---------- helpers ----------
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmtM = (n) => {
    const sign = n < 0 ? '-' : '';
    n = Math.abs(Math.round(n));
    if (n >= 1e9) return sign + '$' + (n / 1e9).toFixed(2) + 'B';
    if (n >= 1e6) return sign + '$' + (n / 1e6).toFixed(2) + 'M';
    if (n >= 1e4) return sign + '$' + (n / 1e3).toFixed(1) + 'K';
    return sign + '$' + n.toLocaleString();
  };
  const fmtN = (n) => Math.round(n).toLocaleString();
  const pct = (n) => Math.round(n * 100) + '%';
  const bar = (v, color) => `<div class="dt-bar"><div style="width:${clamp(v, 0, 100)}%;background:${color || 'var(--dt-accent)'}"></div></div>`;

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  UI.esc = esc; UI.fmtM = fmtM; UI.fmtN = fmtN; UI.$ = $;

  // ---------- toasts & modal ----------
  UI.toast = function (icon, text, kind) {
    const wrap = $('dt-toasts');
    if (!wrap) return;
    const t = document.createElement('div');
    t.className = 'dt-toast dt-toast-' + (kind || 'info');
    t.innerHTML = `<span class="dt-toast-icon">${icon}</span><span>${esc(text)}</span>`;
    wrap.appendChild(t);
    setTimeout(() => { t.classList.add('dt-out'); setTimeout(() => t.remove(), 350); }, 4200);
  };

  UI.modal = function (title, bodyHTML, actions) {
    closeModal();
    const wrap = document.createElement('div');
    wrap.id = 'dt-modal';
    wrap.className = 'dt-modal-wrap';
    wrap.addEventListener('click', (e) => { if (e.target === wrap) closeModal(); });
    const btns = (actions || []).map((a, i) => `<button class="dt-btn ${a.primary ? 'dt-btn-primary' : ''}" data-modal-btn="${i}">${esc(a.label)}</button>`).join('');
    wrap.innerHTML = `<div class="dt-modal"><div class="dt-modal-head"><h3>${esc(title)}</h3><button class="dt-modal-x" onclick="DT_UI.closeModal()">✕</button></div><div class="dt-modal-body">${bodyHTML}</div><div class="dt-modal-foot">${btns}</div></div>`;
    document.body.appendChild(wrap);
    (actions || []).forEach((a, i) => {
      wrap.querySelector(`[data-modal-btn="${i}"]`).addEventListener('click', () => a.onClick && a.onClick(wrap));
    });
  };

  UI.closeModal = closeModal;
  function closeModal() { UI.destroyViewer('specViewer'); UI.specDesignId = null; const m = $('dt-modal'); if (m) m.remove(); }

  UI.confirmModal = function (title, text, onYes) {
    UI.modal(title, `<p>${esc(text)}</p>`, [
      { label: 'Cancel' },
      { label: 'Confirm', primary: true, onClick: () => { closeModal(); onYes(); } }
    ]);
  };

  // ---------- charts ----------
  function prepCanvas(cv) {
    if (!cv || !cv.getContext) return null;
    const ctx = cv.getContext('2d');
    if (!ctx) return null;
    const r = window.devicePixelRatio || 1;
    const w = cv.clientWidth || cv.width;
    const h = cv.clientHeight || cv.height;
    cv.width = w * r; cv.height = h * r;
    ctx.scale(r, r);
    return { ctx, w, h };
  }

  UI.lineChart = function (canvasId, series, colors) {
    const cv = $(canvasId);
    const p = prepCanvas(cv);
    if (!p) return;
    const { ctx, w, h } = p;
    const css = getComputedStyle(document.body);
    const grid = css.getPropertyValue('--dt-grid') || '#2a2f4a';
    const text = css.getPropertyValue('--dt-muted') || '#9aa0c3';
    ctx.clearRect(0, 0, w, h);
    const all = series.flatMap(s => s.values).filter(v => isFinite(v));
    if (all.length < 2) { ctx.fillStyle = text; ctx.font = '12px sans-serif'; ctx.fillText('Not enough data yet', 10, h / 2); return; }
    const min = Math.min(0, ...all), max = Math.max(...all) || 1;
    const px = (i, n) => 8 + (i / Math.max(1, n - 1)) * (w - 16);
    const py = (v) => h - 20 - ((v - min) / (max - min || 1)) * (h - 34);
    ctx.strokeStyle = grid; ctx.lineWidth = 1;
    for (let g = 0; g <= 3; g++) {
      const y = 10 + (g / 3) * (h - 30);
      ctx.beginPath(); ctx.moveTo(8, y); ctx.lineTo(w - 8, y); ctx.stroke();
      ctx.fillStyle = text; ctx.font = '10px sans-serif';
      ctx.fillText(fmtM(max - (g / 3) * (max - min)), 10, y - 3);
    }
    series.forEach((s, si) => {
      if (s.values.length < 2) return;
      ctx.strokeStyle = (colors && colors[si]) || '#7c5cff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      s.values.forEach((v, i) => { i ? ctx.lineTo(px(i, s.values.length), py(v)) : ctx.moveTo(px(0, s.values.length), py(v)); });
      ctx.stroke();
    });
    if (series[0].labels) {
      ctx.fillStyle = text; ctx.font = '10px sans-serif';
      const step = Math.ceil(series[0].labels.length / 6);
      series[0].labels.forEach((l, i) => { if (i % step === 0) ctx.fillText(l, px(i, series[0].labels.length) - 10, h - 6); });
    }
  };

  UI.donutChart = function (canvasId, entries) {
    const cv = $(canvasId);
    const p = prepCanvas(cv);
    if (!p) return;
    const { ctx, w, h } = p;
    ctx.clearRect(0, 0, w, h);
    const total = entries.reduce((a, e) => a + e.value, 0);
    if (!total) { ctx.fillStyle = '#9aa0c3'; ctx.font = '12px sans-serif'; ctx.fillText('No market data', 10, h / 2); return; }
    const cx = Math.min(w * 0.28, h / 2 + 10), cy = h / 2, r = Math.min(cy - 8, w * 0.26);
    let a0 = -Math.PI / 2;
    for (const e of entries) {
      const a1 = a0 + (e.value / total) * Math.PI * 2;
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.arc(cx, cy, r, a0, a1); ctx.closePath();
      ctx.fillStyle = e.color || '#7c5cff'; ctx.fill();
      a0 = a1;
    }
    ctx.globalCompositeOperation = 'destination-out';
    ctx.beginPath(); ctx.arc(cx, cy, r * 0.55, 0, Math.PI * 2); ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
  };

  // ---------- topbar / nav ----------
  const NAV = [
    { id: 'dashboard', icon: '📊', label: 'Dashboard', group: 'Company' },
    { id: 'achievements', icon: '🏆', label: 'Achievements', group: 'Company' },
    { id: 'products', icon: '📦', label: 'Products', group: 'Company' },
    { id: 'design', icon: '✏️', label: 'Design Studio', group: 'Create' },
    { id: 'chips', icon: '💾', label: 'Chip Lab', group: 'Create' },
    { id: 'oslab', icon: '💽', label: 'OS Lab', group: 'Create' },
    { id: 'research', icon: '🔬', label: 'Research', group: 'R&D' },
    { id: 'factories', icon: '🏭', label: 'Factories', group: 'Operations' },
    { id: 'employees', icon: '👥', label: 'Employees', group: 'Operations' },
    { id: 'marketing', icon: '📣', label: 'Marketing', group: 'Market' },
    { id: 'market', icon: '🌐', label: 'Market', group: 'Market' },
    { id: 'community', icon: '🤝', label: 'Community', group: 'Market' },
    { id: 'world', icon: '🗺️', label: 'World', group: 'Market' },
    { id: 'finance', icon: '💰', label: 'Finance', group: 'Company' },
    { id: 'settings', icon: '⚙️', label: 'Settings', group: 'Company' },
    { id: 'cloud', icon: '☁️', label: 'Cloud & Backups', group: 'Company' }
  ];

  UI.buildShell = function () {
    const groups = {};
    NAV.forEach(n => (groups[n.group] = groups[n.group] || []).push(n));
    $('dt-sidebar').innerHTML =
      `<div class="dt-logo"><span id="dt-logo-icon">📱</span><div><strong id="dt-sb-company">Company</strong><div class="dt-sb-tier" id="dt-sb-tier"></div></div></div>` +
      `<div class="dt-sidebar-caption">WORKSPACE</div>` +
      Object.entries(groups).map(([g, items]) =>
        `<div class="dt-nav-group"><div class="dt-nav-group-label">${g}</div>` +
        items.map(n => `<button class="dt-nav-btn" data-view="${n.id}" onclick="DT_UI.nav('${n.id}')"><span>${n.icon}</span>${n.label}</button>`).join('') +
        `</div>`).join('') +
      `<div class="dt-sidebar-foot"><span class="dt-status-dot"></span><div><strong>Company OS</strong><div class="dt-muted dt-small">Autosave is on</div></div></div>`;
    UI.nav('dashboard', true);
  };

  UI.nav = function (view, force) {
    UI.currentView = view;
    document.querySelectorAll('.dt-nav-btn').forEach(b => b.classList.toggle('active', b.dataset.view === view));
    UI.render(true);
    if (window.innerWidth < 900) $('dt-sidebar').classList.remove('open');
    const scrim = $('dt-sidebar-scrim');
    if (scrim) scrim.classList.remove('show');
  };

  UI.toggleSidebar = function () {
    const sidebar = $('dt-sidebar');
    const scrim = $('dt-sidebar-scrim');
    if (!sidebar) return;
    sidebar.classList.toggle('open');
    if (scrim) scrim.classList.toggle('show', sidebar.classList.contains('open'));
  };

  UI.updateTopbar = function () {
    const s = E.state;
    if (!s) return;
    $('dt-date').textContent = E.dateLabel();
    $('dt-money').textContent = fmtM(s.money);
    $('dt-money').className = 'dt-topbar-money' + (s.money < 0 ? ' dt-neg' : '');
    $('dt-rep').textContent = '⭐ ' + Math.round(s.reputation);
    const cloudEl = $('dt-cloud');
    if (cloudEl && window.DT_CLOUD) cloudEl.innerHTML = window.DT_CLOUD.pill();
    $('dt-sb-company').textContent = s.meta.companyName;
    const topCompany = $('dt-topbar-company');
    if (topCompany) topCompany.textContent = s.meta.companyName;
    $('dt-logo-icon').textContent = D.LOGOS[s.meta.logo] || s.meta.logo;
    const tier = E.companyTier();
    $('dt-sb-tier').textContent = tier.icon + ' ' + tier.name;
    document.querySelectorAll('[data-speed]').forEach(b => {
      const active = Number(b.dataset.speed) === (s.time.paused ? 0 : s.time.speed);
      b.classList.toggle('active', active);
      b.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
  };

  UI.destroyViewer = function (name) {
    const controller = UI[name];
    if (controller && controller.destroy) controller.destroy();
    UI[name] = null;
  };

  UI.destroyViewers = function () {
    UI.destroyViewer('designViewer');
    UI.destroyViewer('dashboardViewer');
    UI.destroyViewer('specViewer');
  };

  UI.mountViewer = function (canvasId, design, name) {
    if (!window.DT_VIEWER) return null;
    const canvas = $(canvasId);
    if (!canvas) return null;
    const controller = window.DT_VIEWER.mount(canvas, design, { autoRotate: !document.body.classList.contains('dt-reduced-motion'), reducedMotion: document.body.classList.contains('dt-reduced-motion') });
    if (name) UI[name] = controller;
    return controller;
  };

  UI.viewerAction = function (action, name) {
    const controller = UI[name];
    if (controller && typeof controller[action] === 'function') controller[action]();
  };

  // ---------- render loop ----------
  UI.render = function (force) {
    const s = E.state;
    if (!s || !$('dt-view')) return;
    const t = Date.now();
    if (!force && t - UI.lastRender < 400) return;
    const active = document.activeElement;
    const editing = active && $('dt-view').contains(active) && /INPUT|SELECT|TEXTAREA/.test(active.tagName);
    if (!force && (editing || (UI.currentView === 'design' && UI.designViewer))) {
      UI.updateTopbar();
      UI.updateAdvisor();
      return;
    }
    UI.lastRender = t;
    const openSpecDesign = $('dt-spec-3d') ? UI.specDesignId : null;
    UI.destroyViewers();
    UI.updateTopbar();
    UI.updateAdvisor();
    const view = UI.views[UI.currentView] || UI.views.dashboard;
    const meta = {
      dashboard: ['Company overview', 'Your business at a glance'],
      achievements: ['Achievements', 'Badges, milestones and company progression'],
      products: ['Product portfolio', 'Launch, price and manage every device'],
      design: ['3D Design Studio', 'Configure components and preview your product in 3D'],
      chips: ['Chip Lab', 'Design custom processors and graphics'],
      oslab: ['OS Lab', 'Build software and license it to the market'],
      research: ['Research', 'Unlock the next generation of technology'],
      factories: ['Operations', 'Factories, production lines and inventory'],
      employees: ['People', 'Build your team and develop your people'],
      marketing: ['Marketing', 'Campaigns and regional brand strength'],
      market: ['Market intelligence', 'Competitors, share and market events'],
      community: ['Community', 'Seasons, design challenges and friend leaderboards'],
      world: ['Global expansion', 'New regions, factories and brand presence'],
      finance: ['Finance', 'Cash flow, profitability and debt'],
      settings: ['Settings', 'Company identity, appearance and save data'],
      cloud: ['Cloud & backups', 'Sync and recover your company saves']
    }[UI.currentView] || ['Device Tycoon', 'Company management simulation'];
    $('dt-view').innerHTML = `<div class="dt-page-head"><div><div class="dt-eyebrow">DEVICE TYCOON · COMPANY OS</div><h1>${meta[0]}</h1><p>${meta[1]}</p></div><div class="dt-page-status"><span class="dt-status-dot"></span>${s.time.paused ? 'Simulation paused' : 'Live simulation'}</div></div>` + view();
    UI.afterRender();
    if (openSpecDesign) {
      const design = s.designs.find(d => d.id === openSpecDesign);
      if (design) UI.mountViewer('dt-spec-3d', design, 'specViewer');
    }
  };
  UI.advisorDismissed = (() => {
    try { return JSON.parse(localStorage.getItem('dt-advisor-dismissed') || '{}'); } catch (e) { return {}; }
  })();
  UI.updateAdvisor = function () {
    const el = $('dt-advisor');
    if (!el || !E.state) return;
    const list = (E.suggestions() || []).filter(x => !UI.advisorDismissed[x.id]);
    if (!list.length) { el.innerHTML = ''; return; }
    el.innerHTML =
      `<div class="dt-adv-head">💡 Suggestions</div>` +
      list.map(x =>
        `<div class="dt-advisor-item dt-adv-${x.severity}">` +
        `<span class="dt-adv-icon">${x.icon}</span>` +
        `<span class="dt-adv-text">${x.text}</span>` +
        `<button class="dt-adv-go" onclick="DT_UI.nav('${x.view}')">Go →</button>` +
        `<button class="dt-adv-x" title="Dismiss" onclick="DT_UI.dismissSuggestion('${x.id}')">✕</button>` +
        `</div>`).join('');
  };
  UI.dismissSuggestion = function (id) {
    UI.advisorDismissed[id] = true;
    try { localStorage.setItem('dt-advisor-dismissed', JSON.stringify(UI.advisorDismissed)); } catch (e) {}
    UI.updateAdvisor();
  };

  UI.afterRender = function () {
    const s = E.state;
    if (UI.currentView === 'dashboard') {
      UI.lineChart('dt-chart-valuation', [{ values: s.valuationHistory.map(v => v.value), labels: s.valuationHistory.map(v => v.label) }]);
      const spotlight = s.designs[s.designs.length - 1] || { type: 'smartphone', name: 'Nova X1', colors: ['Ocean Blue'], appearance: 'futuristic' };
      UI.mountViewer('dt-dashboard-3d', spotlight, 'dashboardViewer');
    } else if (UI.currentView === 'finance') {
      UI.lineChart('dt-chart-fin', [
        { values: s.finance.history.map(h => h.revenue), labels: s.finance.history.map(h => h.label) },
        { values: s.finance.history.map(h => h.profit), labels: s.finance.history.map(h => h.label) }
      ], ['#69db7c', '#ff6b6b']);
    } else if (UI.currentView === 'market') {
      const t = UI.marketTab || 'smartphone';
      const entries = E.marketShareByType(t).map(e => ({ value: e.attr, color: e.color }));
      UI.donutChart('dt-chart-share', entries);
    } else if (UI.currentView === 'design') {
      UI.updateDesignPreview();
    } else if (UI.currentView === 'cloud') {
      if (window.DT_CLOUD) window.DT_CLOUD.afterRender();
    } else if (UI.currentView === 'factories') {
      if (window.DT_3D) UI.mountFactoryFloors();
    } else if (UI.currentView === 'community' && window.DT_COMMUNITY) {
      window.DT_COMMUNITY.afterRender();
    }
  };

  UI.mountFactoryFloors = function () {
    const s = E.state;
    s.factories.forEach(f => {
      const cv = document.getElementById('dt3d-floor-' + f.id);
      if (!cv) return;
      const active = f.jobs[0];
      const design = active ? s.designs.find(d => d.id === active.designId) : null;
      window.DT_3D.mountFactory('floor-' + f.id, cv, f, {
        paused: s.time.paused,
        speed: s.time.speed,
        jobs: f.jobs.slice(0, f.lines).map(j => j.done < j.qty),
        jobLabel: active ? `${design ? design.name : '?'} ${Math.round(active.done / active.qty * 100)}%` : 'idle',
        doneLast: Math.min(6, Math.floor(f.jobs.reduce((a, j) => a + (j.done || 0), 0) / 400))
      });
    });
  };

  UI.marketTab = 'smartphone';

  // ============================================================
  // VIEWS
  // ============================================================
  UI.views = {};

  const statCard = (label, value, sub, cls) => `<div class="dt-card dt-stat ${cls || ''}"><div class="dt-stat-label">${label}</div><div class="dt-stat-value">${value}</div><div class="dt-stat-sub">${sub || ''}</div></div>`;
  const sectionTitle = (t) => `<h3 class="dt-h3">${t}</h3>`;

  UI.views.dashboard = function () {
    const s = E.state;
    const tier = E.companyTier();
    const activeProjects = s.research.active.length + s.chipProjects.length + s.osProjects.length;
    const lastFin = s.finance.history[s.finance.history.length - 1];
    const spotlight = s.designs[s.designs.length - 1] || { type: 'smartphone', name: 'Nova X1', colors: ['Ocean Blue'], appearance: 'futuristic' };
    const nextMilestone = E.achievementProgress().find(item => !item.unlocked);
    const tutorialActive = !!(window.DT_ONBOARDING && window.DT_ONBOARDING.active);
    return `
      <div class="dt-welcome dt-card">
        <div><div class="dt-eyebrow">${tier.icon} ${tier.name.toUpperCase()}</div><h2>Welcome back, ${esc(s.meta.companyName)}.</h2><p>Turn bold ideas into a global technology company.</p></div>
        <div class="dt-actions"><button class="dt-btn dt-btn-primary" onclick="DT_UI.nav('design')">✏️ Design a device</button><button class="dt-btn" onclick="DT_UI.nav('finance')">View finances</button></div>
      </div>
      <div class="dt-card dt-dashboard-onboarding">
        <div><div class="dt-eyebrow">${tutorialActive ? 'GUIDED START' : 'NEXT MILESTONE'}</div><strong>${tutorialActive ? 'Keep building your company' : nextMilestone ? `${nextMilestone.icon} ${esc(nextMilestone.name)}` : 'All milestones unlocked'}</strong><p class="dt-muted dt-small">${tutorialActive ? 'Your next company action is ready.' : nextMilestone ? esc(nextMilestone.description) : 'You have completed every company milestone.'}</p>${!tutorialActive && nextMilestone ? `<div class="dt-next-progress">${bar(nextMilestone.current / nextMilestone.target * 100)}<span class="dt-muted dt-small">${nextMilestone.current.toLocaleString()} / ${nextMilestone.target.toLocaleString()}</span></div>` : ''}</div>
        <div class="dt-actions">${window.DT_ONBOARDING ? `<button class="dt-btn dt-btn-primary" onclick="DT_ONBOARDING.${tutorialActive ? 'go' : 'start(true)'}">${tutorialActive ? 'Continue tutorial' : 'Replay tutorial'}</button>` : ''}<button class="dt-btn" onclick="DT_UI.nav('achievements')">View milestones</button></div>
      </div>
      <div class="dt-cards">
        ${statCard('Cash on hand', fmtM(s.money), lastFin ? `Last month profit: ${fmtM(lastFin.profit)}` : 'Build your first product', 'dt-stat-accent')}
        ${statCard('Company valuation', fmtM(E.valuation()), tier.next ? `Next tier at ${fmtM(tier.next)}` : 'You have reached the top tier')}
        ${statCard('Brand reputation', Math.round(s.reputation) + ' / 100', bar(s.reputation, '#ffd43b'))}
        ${statCard('Units sold', fmtN(s.totals.unitsSold), 'Lifetime · ' + fmtM(s.totals.revenue) + ' revenue')}
      </div>
      <div class="dt-dashboard-grid">
        <div class="dt-card dt-chart-card"><div class="dt-card-head"><div><h3 class="dt-h3">Company valuation</h3><p class="dt-muted dt-small">Track the value of your business over time</p></div><span class="dt-badge">${tier.name}</span></div><canvas id="dt-chart-valuation" style="width:100%;height:190px"></canvas></div>
        <div class="dt-card dt-spotlight"><div class="dt-card-head"><div><h3 class="dt-h3">Product spotlight</h3><p class="dt-muted dt-small">Interactive 3D preview</p></div><span class="dt-badge dt-badge-purple">3D</span></div><canvas id="dt-dashboard-3d" class="dt-3d-canvas" aria-label="3D product preview"></canvas><div class="dt-spotlight-name">${esc(spotlight.name || D.DEVICE_TYPES[spotlight.type].name)}</div></div>
      </div>
      <div class="dt-dashboard-grid dt-dashboard-lower">
        <div>
          ${sectionTitle('Operations pulse')}
          <div class="dt-card">
            ${activeProjects === 0 ? '<p class="dt-muted">No active projects. Start research, a chip, or an OS project.</p>' : `
              ${s.research.active.map(p => `<div class="dt-row-mini"><span>🔬 ${esc(D.RESEARCH.find(r => r.id === p.id)?.name || p.id)}</span>${bar(p.progress / p.points * 100)}</div>`).join('')}
              ${s.chipProjects.map(p => `<div class="dt-row-mini"><span>💾 Chip: ${esc(p.name)}</span>${bar(p.progress / p.days * 100, '#4dd7fa')}</div>`).join('')}
              ${s.osProjects.map(p => `<div class="dt-row-mini"><span>💽 OS: ${esc(p.name)} ${esc(p.version)}</span>${bar(p.progress / p.daysNeeded * 100, '#c77dff')}</div>`).join('')}`}
            <div class="dt-actions dt-quick-actions"><button class="dt-btn" onclick="DT_UI.nav('research')">Start research</button><button class="dt-btn" onclick="DT_UI.nav('factories')">Manage factories</button><button class="dt-btn" onclick="DT_UI.nav('employees')">Manage people</button></div>
          </div>
        </div>
        <div>
          ${sectionTitle('Activity')}
          <div class="dt-card dt-feed">
            ${s.notifications.length ? s.notifications.slice(0, 8).map(n => `<div class="dt-feed-item"><span>${n.icon}</span><div><div>${esc(n.text)}</div><time>Day ${n.day}</time></div></div>`).join('') : '<p class="dt-muted">Nothing yet — time to build something!</p>'}
          </div>
        </div>
      </div>`;
  };

  // ---------- products ----------
  UI.views.products = function () {
    const s = E.state;
    const rows = s.products.map(p => {
      const d = s.designs.find(x => x.id === p.designId);
      const type = D.DEVICE_TYPES[p.type] || { icon: '📦', name: p.type };
      const seg = D.SEGMENTS[p.segment || 'mid'] || D.SEGMENTS.mid;
      const status = p.discontinued ? 'Archived' : p.active ? 'Live' : 'Draft';
      const statusClass = p.discontinued ? 'dt-badge-muted' : p.active ? 'dt-badge-green' : 'dt-badge-purple';
      return `<tr>
        <td><strong>${esc(p.name)}</strong><div class="dt-muted dt-small">${type.icon} ${type.name} · Gen ${p.generation || 1} · ${seg.name}${p.model && p.model !== p.name ? ' · ' + esc(p.model) : ''}</div></td>
        <td><span class="dt-badge ${statusClass}">${status}</span></td>
        <td>${fmtM(p.price)}<div class="dt-muted dt-small">cost ${fmtM(d ? E.deviceCost(d) || 0 : 0)}</div></td>
        <td>${fmtN(p.units)}</td>
        <td>${fmtN(p.sold)}</td>
        <td>${fmtM(p.revenue)}</td>
        <td>${p.review ? '⭐ ' + p.review : '—'}</td>
        <td>${Number(p.momentum || 1).toFixed(2)}×</td>
        <td class="dt-actions">
          ${d ? `<button class="dt-btn" onclick="DT_UI.specModal('${d.id}')">Specs</button>` : ''}
          ${p.discontinued ? `<button class="dt-btn dt-btn-primary" onclick="DT_UI.relaunch('${p.id}')">Relaunch</button>` : p.active ? `<button class="dt-btn" onclick="DT_UI.priceModal('${p.id}')">Price</button><button class="dt-btn" onclick="DT_UI.discontinue('${p.id}')">Stop</button>` : `<button class="dt-btn dt-btn-primary" onclick="DT_UI.launchModal('${p.designId}')">Launch</button>`}
        </td></tr>`;
    }).join('');
    const designCards = s.designs.map(d => {
      const t = D.DEVICE_TYPES[d.type];
      const value = E.designValue(d);
      const cost = E.deviceCost(d);
      const seg = D.SEGMENTS[d.segment || 'mid'] || D.SEGMENTS.mid;
      const live = s.products.find(p => p.designId === d.id && p.active);
      const draft = s.products.find(p => p.designId === d.id && !p.active && !p.discontinued);
      const archived = s.products.find(p => p.designId === d.id && p.discontinued);
      const action = live ? '<span class="dt-badge dt-badge-green">On sale</span>' : draft ? `<button class="dt-btn dt-btn-primary" onclick="DT_UI.launchModal('${d.id}')">🚀 Launch draft</button>` : archived ? `<button class="dt-btn dt-btn-primary" onclick="DT_UI.relaunch('${archived.id}')">Relaunch</button>` : `<button class="dt-btn dt-btn-primary" onclick="DT_UI.launchModal('${d.id}')">🚀 Launch</button>`;
      return `<div class="dt-card dt-design-card">
        <div class="dt-design-head"><span class="dt-design-icon">${t.icon}</span><div><strong>${esc(d.name)}</strong><div class="dt-muted dt-small">${t.name} · Gen ${d.generation || 1} · ${seg.name}${d.model && d.model !== d.name ? ' · ' + esc(d.model) : ''}</div></div></div>
        <div class="dt-specs">
          <span>⚡ Perf ${d.perf}</span><span>🛡️ Quality ${d.quality}</span><span>✨ Appeal ${d.appeal}</span><span>💎 Value ${value}</span>
        </div>
        <div class="dt-specs"><span>🧾 Cost ${fmtM(cost || 0)}</span><span>🏷️ Suggested ${fmtM(Math.round(t.refPrice * (0.45 + value / 100 * 1.15) * seg.fairMult))}</span></div>
        <div class="dt-actions">${action}<button class="dt-btn" onclick="DT_UI.view3DModal('${d.id}')">🧊 3D</button><button class="dt-btn" onclick="DT_UI.specModal('${d.id}')">3D specs</button></div>
      </div>`;
    }).join('');
    const liveCount = s.products.filter(p => p.active).length;
    const draftCount = s.products.filter(p => !p.active && !p.discontinued).length;
    const archivedCount = s.products.filter(p => p.discontinued).length;
    return `
      <div class="dt-cards">
        ${statCard('Live products', liveCount, 'Generating revenue')}
        ${statCard('Ready drafts', draftCount, 'Stock waiting for launch')}
        ${statCard('Archived', archivedCount, 'Relaunch when ready')}
      </div>
      ${sectionTitle('Product portfolio')}
      <div class="dt-card dt-table-wrap">${s.products.length ? `<table class="dt-table"><thead><tr><th>Product</th><th>Status</th><th>Price</th><th>Stock</th><th>Sold</th><th>Revenue</th><th>Review</th><th>Momentum</th><th></th></tr></thead><tbody>${rows}</tbody></table>` : '<p class="dt-muted">No products yet. Design something, build units in a factory, then launch.</p>'}</div>
      ${sectionTitle('Design library')}
      <div class="dt-grid-2">${designCards || '<p class="dt-muted">No designs yet — open the Design Studio.</p>'}</div>`;
  };

  UI.launchModal = function (designId) {
    const s = E.state;
    const d = s.designs.find(x => x.id === designId);
    if (!d) return;
    const cost = E.deviceCost(d);
    const value = E.designValue(d);
    const suggested = Math.round(D.DEVICE_TYPES[d.type].refPrice * (0.45 + value / 100 * 1.15));
    const regionBoxes = s.regionsUnlocked.map(rid => {
      const r = D.REGIONS.find(x => x.id === rid);
      return `<label class="dt-check"><input type="checkbox" value="${rid}" checked> ${esc(r.name)}</label>`;
    }).join('');
    UI.modal('Launch ' + d.name, `
      <p class="dt-muted">Unit cost ${fmtM(cost)} · Value ${value}/100 · Suggested price ${fmtM(suggested)}</p>
      <label class="dt-label">Launch price</label>
      <input id="dt-launch-price" class="dt-input" type="number" value="${suggested}" min="1">
      <label class="dt-label">Regions</label>
      <div class="dt-checks">${regionBoxes}</div>`,
      [{ label: 'Cancel' }, {
        label: '🚀 Launch', primary: true, onClick: (wrap) => {
          const price = Number(wrap.querySelector('#dt-launch-price').value) || suggested;
          const regions = [...wrap.querySelectorAll('.dt-checks input:checked')].map(i => i.value);
          const r = E.launchProduct(designId, price, regions);
          if (!r.ok) return UI.toast('⚠️', r.error, 'warn');
          closeModal(); UI.render(true);
        }
      }]);
  };

  UI.specModal = function (designId) {
    const s = E.state;
    const d = s.designs.find(x => x.id === designId);
    if (!d) return;
    const t = D.DEVICE_TYPES[d.type];
    const seg = D.SEGMENTS[d.segment || 'mid'] || D.SEGMENTS.mid;
    const specs = E.deviceSpecs(d) || {};
    const ap = d.appearance ? (D.APPEARANCES.find(a => a.id === d.appearance) || {}).name : null;
    const compRows = t.parts.map(part => {
      const c = E.componentById(d.parts[part]);
      return c ? `<tr><td>${D.PART_NAMES[part]}</td><td>${esc(c.name)}</td><td>P${c.perf} Q${c.quality} A${c.appeal}</td></tr>` : '';
    }).join('');
    UI.modal(d.name + ' — specifications', `
      <div class="dt-3d-frame dt-spec-3d"><canvas id="dt-spec-3d" class="dt-3d-canvas" aria-label="3D product specifications preview"></canvas><div class="dt-3d-badge">INTERACTIVE 3D</div></div>
      <div class="dt-specs">
        <span>📦 ${t.name} · Gen ${d.generation || 1}</span>
        <span>🎯 ${seg.name} segment</span>
        ${d.model && d.model !== d.name ? `<span>🏷️ Model ${esc(d.model)}</span>` : ''}
        <span>✒️ ${ap || 'Classic'} design</span>
        <span>🎨 ${d.colors && d.colors.length ? d.colors.length : 1} color option(s)</span>
      </div>
      <div class="dt-specs">
        <span>⚡ Perf ${d.perf}</span><span>🛡️ Quality ${d.quality}</span><span>✨ Appeal ${d.appeal}</span>
        <span>🌡️ Power ${d.power != null ? d.power : '—'}</span>
        ${d.batteryLife != null ? `<span>🔋 ≈ ${d.batteryLife} h</span>` : ''}
        ${specs.dims ? `<span>📏 ${specs.dims}</span>` : ''}${specs.weight ? `<span>⚖️ ${specs.weight}</span>` : ''}
      </div>
      <table class="dt-table"><thead><tr><th>Part</th><th>Component</th><th>Rating</th></tr></thead><tbody>${compRows}</tbody></table>`,
      [{ label: 'Close' }]);
    UI.specDesignId = designId;
    UI.mountViewer('dt-spec-3d', d, 'specViewer');
  };

  UI.view3DModal = function (designId) {
    const s = E.state;
    const d = s.designs.find(x => x.id === designId);
    if (!d) return;
    const t = D.DEVICE_TYPES[d.type];
    const ap = d.appearance ? (D.APPEARANCES.find(a => a.id === d.appearance) || {}).name : null;
    const colorBtns = (d.colors && d.colors.length ? d.colors : ['Midnight Black']).map((c, i) =>
      `<button class="dt-btn${i === 0 ? ' dt-btn-primary' : ''}" onclick="DT_UI.set3DColor('${esc(c)}')">${esc(c)}</button>`).join('');
    UI.modal(t.icon + ' ' + d.name + ' — 3D view', `
      <div id="dt3d-modal"></div>
      <p class="dt-muted dt-small">${t.name} · ${ap || 'Classic'} design · drag the model to rotate it</p>
      <div class="dt-actions">${colorBtns}</div>`,
      [{ label: 'Close' }]);
    if (window.DT_3D) window.DT_3D.mountDevice('modal-3d', $('dt3d-modal'), { type: d.type, appearance: d.appearance, colors: d.colors && d.colors.length ? d.colors : ['Midnight Black'] });
  };

  UI.set3DColor = function (color) {
    if (window.DT_3D) window.DT_3D.recolor('modal-3d', color);
  };

  UI.priceModal = function (productId) {
    const s = E.state;
    const p = s.products.find(x => x.id === productId);
    if (!p) return;
    UI.modal('Adjust price — ' + p.name, `
      <label class="dt-label">New price (current ${fmtM(p.price)})</label>
      <input id="dt-new-price" class="dt-input" type="number" value="${p.price}" min="1">`,
      [{ label: 'Cancel' }, {
        label: 'Apply', primary: true, onClick: (wrap) => {
          const v = Number(wrap.querySelector('#dt-new-price').value);
          if (!Number.isFinite(v) || v < 1) return UI.toast('⚠️', 'Price must be at least $1', 'warn');
          p.price = Math.round(v);
          p.momentum = clamp(p.momentum - 0.05, 0.7, 1.5);
          closeModal(); UI.render(true);
        }
      }]);
  };

  UI.relaunch = function (productId) {
    const p = E.state.products.find(x => x.id === productId);
    if (!p) return;
    const regionBoxes = E.state.regionsUnlocked.map(rid => {
      const r = D.REGIONS.find(x => x.id === rid);
      return `<label class="dt-check"><input type="checkbox" value="${rid}" ${!p.regions || p.regions.includes(rid) ? 'checked' : ''}> ${esc(r.name)}</label>`;
    }).join('');
    UI.modal('Relaunch ' + p.name, `
      <p class="dt-muted">Bring this archived product back with a fresh price and launch plan.</p>
      <label class="dt-label">Launch price</label><input id="dt-relaunch-price" class="dt-input" type="number" value="${p.price}" min="1">
      <label class="dt-label">Regions</label><div class="dt-checks">${regionBoxes}</div>`,
      [{ label: 'Cancel' }, { label: 'Relaunch product', primary: true, onClick: (wrap) => {
        const price = Number(wrap.querySelector('#dt-relaunch-price').value);
        const regions = [...wrap.querySelectorAll('.dt-checks input:checked')].map(i => i.value);
        const r = E.relaunchProduct(productId, price, regions);
        if (!r.ok) return UI.toast('⚠️', r.error, 'warn');
        closeModal(); UI.render(true);
      } }]);
  };

  UI.discontinue = function (productId) {
    UI.confirmModal('Discontinue product', 'Stop selling this product? Remaining stock stays in inventory and the product can be relaunched later.', () => {
      const r = E.discontinueProduct(productId);
      if (!r.ok) UI.toast('⚠️', r.error, 'warn');
      UI.render(true);
    });
  };

  // ---------- design studio (Phase 2/STEP 3) ----------
  UI.designState = { type: 'smartphone', parts: {}, appearance: 'classic', colors: ['Midnight Black'], segment: 'mid', budget: 60000, generation: 1 };
  UI.views.design = function () {
    if (!UI.designState.parts || UI.designState._type !== UI.designState.type) {
      UI.resetDesignParts();
    }
    const s = E.state;
    const typeSel = Object.entries(D.DEVICE_TYPES).map(([k, t]) => `<option value="${k}" ${UI.designState.type === k ? 'selected' : ''}>${t.icon} ${t.name}</option>`).join('');
    const t = D.DEVICE_TYPES[UI.designState.type];
    const partRows = t.parts.map(part => {
      const comps = E.availableComponents(part);
      const opts = comps.map(c => `<option value="${c.id}" ${UI.designState.parts[part] === c.id ? 'selected' : ''}>${esc(c.name)} — ${fmtM(c.cost)} · P${c.perf} Q${c.quality} A${c.appeal}</option>`).join('');
      return `<label class="dt-label">${D.PART_NAMES[part]}</label><select class="dt-input" data-part="${part}" onchange="DT_UI.designPart('${part}', this.value)">${opts}</select>`;
    }).join('');
    const osOpts = E.availableComponents('os').map(c => {
      let hint = '';
      if (c.id.startsWith('os:')) {
        const rel = s.osReleases.find(o => o.id === c.id.slice(3));
        if (rel && Array.isArray(rel.compat) && !rel.compat.includes(UI.designState.type)) hint = ' ⚠️ incompatible';
        else if (rel) hint = ` (${rel.compat.length} types)`;
      }
      return `<option value="${c.id}" ${UI.designState.parts.os === c.id ? 'selected' : ''}>${esc(c.name)}${hint} — ${fmtM(c.cost)} · Q${c.quality} A${c.appeal}</option>`;
    }).join('');
    const segOpts = Object.entries(D.SEGMENTS).map(([k, sg]) => `<option value="${k}" ${UI.designState.segment === k ? 'selected' : ''}>${sg.name} — demand ×${sg.demandMult}, price tolerance ×${sg.fairMult}</option>`).join('');
    const apOpts = D.APPEARANCES.map(a => `<option value="${a.id}" ${UI.designState.appearance === a.id ? 'selected' : ''}>${a.name} — appeal +${a.appeal}, cost +${fmtM(a.cost)}</option>`).join('');
    const colorBoxes = D.COLORS.map(c => `<label class="dt-check"><input type="checkbox" ${UI.designState.colors.includes(c) ? 'checked' : ''} onchange="DT_UI.designColor('${c}', this.checked)"> ${c}</label>`).join('');
    const days = clamp(Math.round(UI.designState.budget / 5000), 5, 40);
    const polish = clamp(Math.round(UI.designState.budget / 20000), 0, 10);
    const projCards = s.designProjects.map(p => `<div class="dt-card dt-row"><div><strong>${esc(p.name)}</strong><div class="dt-muted dt-small">${D.DEVICE_TYPES[p.type].icon} ${D.DEVICE_TYPES[p.type].name} · Gen ${p.generation} · ${D.SEGMENTS[p.segment].name} · budget ${fmtM(p.budget)}</div></div><div style="flex:1;max-width:220px">${bar(p.progress / p.days * 100, '#7c5cff')}<span class="dt-muted dt-small">${Math.max(1, Math.ceil((p.days - p.progress) / engineRate()))} days left</span></div></div>`).join('');
    return `
      ${projCards ? sectionTitle('Development in progress') + projCards : ''}
      <div class="dt-cols">
        <div>
          ${sectionTitle('1 · Product & market')}
          <div class="dt-card">
            <label class="dt-label">Type</label><select class="dt-input" onchange="DT_UI.designType(this.value)">${typeSel}</select>
            <label class="dt-label">Product name</label><input id="dt-design-name" class="dt-input" placeholder="e.g. Nova X1" maxlength="28">
            <label class="dt-label">Model name</label><input id="dt-design-model" class="dt-input" placeholder="e.g. NX-100" maxlength="20">
            <label class="dt-label">Generation</label><input id="dt-design-gen" class="dt-input" type="number" min="1" max="99" value="${UI.designState.generation}" oninput="DT_UI.designState.generation=+this.value; DT_UI.updateDesignPreview()">
            <label class="dt-label">Target segment</label><select id="dt-design-segment" class="dt-input" onchange="DT_UI.designState.segment=this.value; DT_UI.updateDesignPreview()">${segOpts}</select>
          </div>
          ${sectionTitle('2 · Pick components')}
          <div class="dt-card">${partRows}
            <label class="dt-label">Operating System</label>
            <select class="dt-input" onchange="DT_UI.designPart('os', this.value)">${osOpts}</select>
          </div>
          ${sectionTitle('3 · Appearance & budget')}
          <div class="dt-card">
            <label class="dt-label">Design language</label><select class="dt-input" onchange="DT_UI.designState.appearance=this.value; DT_UI.updateDesignPreview()">${apOpts}</select>
            <label class="dt-label">Color options</label><div class="dt-check-grid">${colorBoxes}</div>
            <label class="dt-label">Development budget: <span id="dt-design-budget-v">${fmtM(UI.designState.budget)}</span></label>
            <input type="range" min="20000" max="200000" step="5000" value="${UI.designState.budget}" class="dt-range" oninput="DT_UI.designState.budget=+this.value; DT_UI.$('dt-design-budget-v').textContent=DT_UI.fmtM(this.value); DT_UI.updateDesignPreview()">
            <p class="dt-muted dt-small">≈ ${days} dev days · polish +${polish} to quality &amp; appeal · paid up front</p>
          </div>
        </div>
        <div>
          ${sectionTitle('4 · Review & start development')}
          <div class="dt-card" id="dt-design-preview"></div>
          <div class="dt-card">
            <p class="dt-muted dt-small">Higher-tier components unlock through Research. Cooling lowers power draw and extends battery life. Your designers raise appeal; your own OS affects quality &amp; appeal; your chips appear in the processor list.</p>
            <button class="dt-btn dt-btn-primary dt-full" onclick="DT_UI.startDesign()">📐 Start development</button>
          </div>
        </div>
      </div>`;
  };

  function engineRate() {
    try { return Math.max(0.5, E.designProgressPerDay() || 1); } catch (e) { return 1; }
  }
  UI.fmtM = fmtM;

  UI.resetDesignParts = function () {
    UI.designState._type = UI.designState.type;
    UI.designState.parts = { os: 'os:stock' };
    const t = D.DEVICE_TYPES[UI.designState.type];
    for (const part of t.parts) {
      const comps = E.availableComponents(part);
      UI.designState.parts[part] = comps[Math.min(1, comps.length - 1)].id;
    }
  };

  UI.designType = function (type) { UI.designState.type = type; UI.resetDesignParts(); UI.render(true); };

  UI.designPart = function (part, id) {
    UI.designState.parts[part] = id;
    UI.updateDesignPreview();
  };

  UI.designColor = function (color, on) {
    const i = UI.designState.colors.indexOf(color);
    if (on && i < 0) UI.designState.colors.push(color);
    if (!on && i >= 0) UI.designState.colors.splice(i, 1);
    UI.updateDesignPreview();
  };

  UI.designMeta = function () {
    return {
      appearance: UI.designState.appearance,
      colors: UI.designState.colors,
      segment: UI.designState.segment,
      generation: UI.designState.generation
    };
  };

  UI.designStats = function () {
    const stats = E.computeDesign(UI.designState.type, UI.designState.parts, UI.designMeta());
    const fakeDesign = { type: UI.designState.type, parts: UI.designState.parts, ...stats };
    return { stats, cost: E.deviceCost(fakeDesign) };
  };

  UI.updateDesignPreview = function () {
    const el = $('dt-design-preview');
    if (!el) return;
    UI.destroyViewer('designViewer');
    const { stats, cost } = UI.designStats();
    if (!stats) {
      el.innerHTML = '<p class="dt-muted">Pick components…</p><div id="dt3d-design"></div>';
      if (window.DT_3D) window.DT_3D.mountDevice('design-preview', $('dt3d-design'), { type: UI.designState.type, appearance: UI.designState.appearance, colors: UI.designState.colors });
      return;
    }
    const value = E.designValue({ ...stats });
    const t = D.DEVICE_TYPES[UI.designState.type];
    const segCfg = D.SEGMENTS[UI.designState.segment] || D.SEGMENTS.mid;
    const specs = E.deviceSpecs({ type: UI.designState.type, parts: UI.designState.parts });
    const budget = UI.designState.budget;
    const days = clamp(Math.round(budget / 5000), 5, 40);
    const polish = clamp(Math.round(budget / 20000), 0, 10);
    el.innerHTML = `
      <div class="dt-studio-preview-head"><div><div class="dt-eyebrow">LIVE 3D PREVIEW</div><strong>${t.icon} ${esc(D.DEVICE_TYPES[UI.designState.type].name)}</strong></div><div class="dt-actions"><button class="dt-btn dt-btn-small" onclick="DT_UI.viewerAction('rotate','designViewer')">Rotate</button><button class="dt-btn dt-btn-small" onclick="DT_UI.viewerAction('reset','designViewer')">Reset</button></div></div>
      <div class="dt-3d-frame"><canvas id="dt-design-3d" class="dt-3d-canvas" aria-label="Interactive 3D device preview"></canvas><div class="dt-3d-badge">DRAG · ORBIT · ZOOM</div></div>
      <details class="dt-alt-3d"><summary>Alternative CSS 3D view</summary><div id="dt3d-design"></div></details>
      <div class="dt-specs dt-specs-big">
        <span>⚡ Perf <strong>${stats.perf}</strong></span>
        <span>🛡️ Quality <strong>${stats.quality}</strong></span>
        <span>✨ Appeal <strong>${stats.appeal}</strong></span>
        <span>💎 Value <strong>${value}</strong></span>
        ${stats.generationBonus ? `<span>🧬 Gen ${UI.designState.generation} legacy <strong>+${stats.generationBonus}</strong></span>` : ''}
      </div>
      <div class="dt-specs">
        <span>🧾 Unit cost <strong>${fmtM(cost || 0)}</strong></span>
        <span>🏷️ Suggested price <strong>${fmtM(Math.round(t.refPrice * (0.45 + value / 100 * 1.15) * segCfg.fairMult))}</strong></span>
        <span>🌡️ Power <strong>${stats.power}</strong></span>
        ${stats.batteryLife != null ? `<span>🔋 Battery ≈ <strong>${stats.batteryLife} h</strong></span>` : ''}
        ${specs ? `<span>📏 ${specs.dims} · ${specs.weight}</span>` : ''}
      </div>
      <div class="dt-specs">
        <span>🎯 ${segCfg.name} segment <strong>demand ×${segCfg.demandMult}</strong></span>
        <span>⏳ Dev time <strong>≈ ${days} days</strong></span>
      </div>
      ${stats.throttle > 0 ? `<p class="dt-muted dt-small" style="color:#ff8787">🌡️ Thermal throttling: −${stats.throttle} perf / −${Math.round(stats.throttle * 0.4)} quality — this chip runs too hot for this device's cooling. Improve the cooling component or pick a cooler chip.</p>` : ''}
      ${stats.osMismatch ? '<p class="dt-muted dt-small" style="color:#ff8787">💽 OS mismatch: this OS does not support this device type — quality −10, appeal −8. Pick a compatible OS or extend its compatibility with an update.</p>' : ''}
      ${bar(value, value > 70 ? '#69db7c' : value > 45 ? '#ffd43b' : '#ff6b6b')}`;
    UI.mountViewer('dt-design-3d', { type: UI.designState.type, colors: UI.designState.colors, appearance: UI.designState.appearance }, 'designViewer');
    if (window.DT_3D) window.DT_3D.mountDevice('design-preview', $('dt3d-design'), { type: UI.designState.type, appearance: UI.designState.appearance, colors: UI.designState.colors });
  };

  UI.startDesign = function () {
    const s = E.state;
    const name = ($('dt-design-name').value || '').trim() || (D.DEVICE_TYPES[UI.designState.type].name + ' ' + (s.designs.length + 1));
    const model = ($('dt-design-model').value || '').trim();
    const generationInput = $('dt-design-gen');
    const generation = Number((generationInput && generationInput.value) || UI.designState.generation || 1);
    UI.designState.generation = generation;
    const segSel = $('dt-design-segment');
    if (segSel) UI.designState.segment = segSel.value;
    const { stats } = UI.designStats();
    if (!stats) { UI.toast('⚠️', 'Pick all components first', 'warn'); return; }
    const res = E.startDesignProject({
      type: UI.designState.type, name, model, generation,
      parts: { ...UI.designState.parts },
      appearance: UI.designState.appearance,
      colors: UI.designState.colors.slice(),
      segment: UI.designState.segment,
      budget: UI.designState.budget
    });
    if (!res.ok) { UI.toast('⚠️', res.error, 'warn'); return; }
    UI.toast('📐', `Development started: ${name}`, 'success');
    UI.nav('products');
  };

  // ---------- chip lab (Phase 3) ----------
  UI.views.chips = function () {
    const s = E.state;
    const archOpts = D.CPU_ARCHS.map(a => `<option value="${a.id}">${a.name} (perf ×${a.perfMult}, eff ×${a.effMult})</option>`).join('');
    const nodeOpts = D.CPU_NODES.map(n => {
      const locked = n.tech > s.tech.processor + 1;
      return `<option value="${n.id}" ${locked ? 'disabled' : ''}>${n.name} ${locked ? '(needs fabrication research)' : ''}</option>`;
    }).join('');
    const gpuOpts = D.GPU_TIERS.map(g => {
      const locked = g.tech > s.tech.processor;
      return `<option value="${g.id}" ${locked ? 'disabled' : ''}>${g.name} — graphics ${g.perf}, +heat ${g.heat} ${locked ? '(needs processor research)' : ''}</option>`;
    }).join('');
    const active = s.chipProjects.map(p => `<div class="dt-card dt-row"><div><strong>${esc(p.name)}</strong><div class="dt-muted dt-small">${esc(p.family)} · ${D.CPU_ARCHS.find(a => a.id === p.archId).name} · ${p.cores} cores · ${p.clock} GHz · ${D.CPU_NODES.find(n => n.id === p.nodeId).name} · ${D.GPU_TIERS.find(g => g.id === (p.gpuTierId || 'none')).name}</div></div><div style="flex:1;max-width:220px">${bar(p.progress / p.days * 100, '#4dd7fa')}<span class="dt-muted dt-small">${Math.max(0, Math.ceil(p.days - p.progress))} days left</span></div></div>`).join('');
    const famCount = {};
    s.chips.forEach(c => { famCount[c.family] = (famCount[c.family] || 0) + 1; });
    const chips = s.chips.map(c => `<div class="dt-card"><strong>💾 ${esc(c.name)}</strong><div class="dt-muted dt-small">Family: ${esc(c.family)}${famCount[c.family] > 1 ? ` (${famCount[c.family]} chips — −${Math.min(3, famCount[c.family] - 1) * 5}% dev time on next chip)` : ''}</div><div class="dt-specs"><span>${esc(c.arch)} ${esc(c.node)}</span><span>${c.cores} cores @ ${c.clock} GHz</span><span>⚡ ${c.perf}</span><span>🔋 ${c.efficiency}</span><span>🎞️ GPU ${c.gpu != null ? c.gpu : '—'}</span><span>🌡️ Heat ${c.heat != null ? c.heat : '—'}</span><span>🧩 Cx ${c.complexity != null ? c.complexity : '—'}</span><span>🧾 ${fmtM(c.unitCost)}</span></div></div>`).join('');
    return `
      <div class="dt-cols">
        <div>${sectionTitle('New processor project')}
          <div class="dt-card">
            <label class="dt-label">Chip name</label><input id="dt-chip-name" class="dt-input" placeholder="e.g. Fusion A1" maxlength="24">
            <label class="dt-label">Family</label><input id="dt-chip-family" class="dt-input" placeholder="e.g. Fusion (repeat to speed up future chips)" maxlength="24" list="dt-chip-families">
            <datalist id="dt-chip-families">${Object.keys(famCount).map(f => `<option value="${esc(f)}">`).join('')}</datalist>
            <label class="dt-label">Architecture</label><select id="dt-chip-arch" class="dt-input">${archOpts}</select>
            <label class="dt-label">Cores: <span id="dt-chip-cores-v">4</span></label><input id="dt-chip-cores" type="range" min="2" max="16" value="4" class="dt-range" oninput="DT_UI.$('dt-chip-cores-v').textContent=this.value">
            <label class="dt-label">Clock: <span id="dt-chip-clock-v">2.4 GHz</span></label><input id="dt-chip-clock" type="range" min="12" max="38" value="24" class="dt-range" oninput="DT_UI.$('dt-chip-clock-v').textContent=(this.value/10).toFixed(1)+' GHz'">
            <label class="dt-label">Process node</label><select id="dt-chip-node" class="dt-input">${nodeOpts}</select>
            <label class="dt-label">Graphics</label><select id="dt-chip-gpu" class="dt-input">${gpuOpts}</select>
            <p class="dt-muted dt-small">Hot chips throttle in devices without strong cooling; complexity raises dev time &amp; cost. Reusing a family shortens future projects.</p>
            <button class="dt-btn dt-btn-primary dt-full" onclick="DT_UI.startChip()">🔬 Start development</button>
          </div>
        </div>
        <div>
          ${sectionTitle('In development')}${active || '<p class="dt-muted">No chip projects running.</p>'}
          ${sectionTitle('Your chips (' + s.chips.length + ')')}
          <div class="dt-grid-2">${chips || '<p class="dt-muted">No custom chips yet — they appear in the processor picker once finished.</p>'}</div>
        </div>
      </div>`;
  };

  UI.startChip = function () {
    const name = ($('dt-chip-name').value || '').trim();
    if (!name) { UI.toast('⚠️', 'Give the chip a name', 'warn'); return; }
    const cores = Number($('dt-chip-cores').value);
    const clock = Number($('dt-chip-clock').value) / 10;
    const r = E.startChipProject(name, $('dt-chip-arch').value, cores, clock, $('dt-chip-node').value, $('dt-chip-gpu').value, $('dt-chip-family').value);
    if (!r.ok) { UI.toast('⚠️', r.error, 'warn'); return; }
    UI.render(true);
  };

  // ---------- OS lab (Phase 4) ----------
  UI.views.oslab = function () {
    const s = E.state;
    const allTypes = Object.keys(D.DEVICE_TYPES);
    const compatBoxes = allTypes.map(t => `<label class="dt-check"><input type="checkbox" checked data-os-compat="${t}"> ${D.DEVICE_TYPES[t].icon} ${D.DEVICE_TYPES[t].name}</label>`).join('');
    const assignedCount = (pid) => s.employees.filter(e => e.role === 'programmer' && e.osProject === pid).length;
    const active = s.osProjects.map(p => `<div class="dt-card"><strong>💽 ${esc(p.name)} <span class="dt-muted">v${esc(p.version)}</span></strong>
      <div class="dt-specs"><span>🪟 UI ${Math.round(p.ui)}</span><span>⚡ Perf ${Math.round(p.perf)}</span><span>🔐 Sec ${Math.round(p.security)}</span><span>✨ Feat ${Math.round(p.features)}</span><span>🐛 Bugs ${Math.round(p.bugs)}</span></div>
      <div class="dt-muted dt-small">Supports ${p.compat.length}/${allTypes.length} device types · ${assignedCount(p.id)} assigned programmer(s)</div>
      ${bar(p.progress / p.daysNeeded * 100, '#c77dff')}</div>`).join('');
    const released = s.osReleases.map(o => {
      const licensed = s.osLicenses.some(l => l.osId === o.id);
      const missing = allTypes.filter(t => !o.compat.includes(t));
      return `<div class="dt-card"><strong>💽 ${esc(o.name)} <span class="dt-muted">v${esc(o.version)}</span></strong>
      <div class="dt-specs"><span>🛡️ Quality ${o.quality}</span><span>✨ Appeal ${o.appeal}</span><span>🐛 Bugs ${Math.round(o.bugs)}</span><span>🧾 License ${fmtM(o.licenseCost)}/unit</span></div>
      <div class="dt-muted dt-small">Compatible: ${o.compat.map(t => D.DEVICE_TYPES[t].icon).join(' ')}${missing.length ? ` · <span style="color:#ff8787">missing: ${missing.map(t => D.DEVICE_TYPES[t].name).join(', ')}</span>` : ' · all types'}</div>
      <div class="dt-actions">
        <button class="dt-btn" onclick="DT_UI.updateModal('${o.id}')">Push update ($18K)</button>
        ${licensed ? '<span class="dt-muted dt-small">📝 Licensed</span>' : `<button class="dt-btn" onclick="DT_UI.licenseOs('${o.id}')">📝 License to OEMs</button>`}
      </div></div>`;
    }).join('');
    const programmers = s.employees.filter(e => e.role === 'programmer');
    const projOpts = s.osProjects.map(p => `<option value="${p.id}">${esc(p.name)}</option>`).join('');
    const team = programmers.map(e => `<div class="dt-row" style="gap:0.5rem"><span style="flex:1">🧑‍💻 ${esc(e.name)} <span class="dt-muted dt-small">skill ${e.skill}</span></span>
      <select class="dt-input" style="max-width:180px;margin:0" onchange="DT_UI.assignProgrammer('${e.id}', this.value)">
        <option value="" ${!e.osProject ? 'selected' : ''}>Unassigned (shared)</option>
        ${s.osProjects.map(p => `<option value="${p.id}" ${e.osProject === p.id ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}
      </select></div>`).join('');
    const progCandidate = s.candidates.find(c => c.role === 'programmer');
    const licenses = s.osLicenses.map(l => `<div class="dt-card dt-row"><div><strong>📝 ${esc(l.osName)}</strong><div class="dt-muted dt-small">${fmtM(l.monthly)}/month · ${l.monthsLeft} months left</div></div></div>`).join('');
    return `
      <div class="dt-cols">
        <div>${sectionTitle('New OS project')}
          <div class="dt-card">
            <label class="dt-label">OS name</label><input id="dt-os-name" class="dt-input" placeholder="e.g. NovaOS" maxlength="22">
            <label class="dt-label">Budget: <span id="dt-os-budget-v">${fmtM(60000)}</span></label>
            <input id="dt-os-budget" type="range" min="20000" max="240000" step="10000" value="60000" class="dt-range" oninput="DT_UI.$('dt-os-budget-v').textContent=DT_UI.fmtM(this.value)">
            <label class="dt-label">Focus</label>
            <select id="dt-os-focus" class="dt-input"><option value="ui">UI & usability</option><option value="perf">Performance</option><option value="security">Security & stability</option></select>
            <label class="dt-label">Device compatibility (each type adds dev time)</label>
            <div class="dt-check-grid">${compatBoxes}</div>
            <p class="dt-muted dt-small">Bigger budget = more features but more initial bugs. Programmers drive progress daily — assign them to a project below for a focus bonus. An OS used on an unsupported device type loses quality &amp; appeal.</p>
            <button class="dt-btn dt-btn-primary dt-full" onclick="DT_UI.startOs()">🧑‍💻 Start project</button>
          </div>
          ${sectionTitle('OS team (' + programmers.length + ')')}
          <div class="dt-card">${team || '<p class="dt-muted">No programmers yet.</p>'}
            ${progCandidate ? `<button class="dt-btn dt-full" onclick="DT_UI.hireProgrammer()">➕ Hire ${esc(progCandidate.name)} (skill ${progCandidate.skill}, ${fmtM(progCandidate.salary)}/mo)</button>` : '<p class="dt-muted dt-small">No programmer candidates this month.</p>'}
          </div>
        </div>
        <div>${sectionTitle('In development')}${active || '<p class="dt-muted">No OS projects running.</p>'}
          ${licenses ? sectionTitle('Licensing deals') + licenses : ''}
          ${sectionTitle('Released OS' + (s.osReleases.length ? ' (' + s.osReleases.length + ')' : ''))}${released || '<p class="dt-muted">No OS released yet.</p>'}</div>
      </div>`;
  };

  UI.startOs = function () {
    const name = ($('dt-os-name').value || '').trim();
    if (!name) { UI.toast('⚠️', 'Give the OS a name', 'warn'); return; }
    const compat = [...window.document.querySelectorAll('[data-os-compat]')].filter(c => c.checked).map(c => c.getAttribute('data-os-compat'));
    const r = E.startOsProject(name, Number($('dt-os-budget').value), $('dt-os-focus').value, compat);
    if (!r.ok) { UI.toast('⚠️', r.error, 'warn'); return; }
    UI.render(true);
  };

  UI.assignProgrammer = function (empId, projectId) {
    const r = E.assignProgrammer(empId, projectId || null);
    if (!r.ok) UI.toast('⚠️', r.error, 'warn');
    else UI.toast('🧑‍💻', 'Programmer reassigned', 'info');
    UI.render(true);
  };

  UI.hireProgrammer = function () {
    const s = E.state;
    const c = s.candidates.find(x => x.role === 'programmer');
    if (!c) return;
    const r = E.hire(c.id, null);
    if (!r.ok) { UI.toast('⚠️', r.error || 'Could not hire', 'warn'); return; }
    UI.toast('🧑‍💻', `${c.name} joined the OS team`, 'success');
    UI.render(true);
  };

  UI.licenseOs = function (osId) {
    const r = E.licenseOs(osId);
    if (!r.ok) UI.toast('⚠️', r.error, 'warn');
    UI.render(true);
  };

  UI.updateModal = function (osId) {
    const s = E.state;
    const os = s.osReleases.find(o => o.id === osId);
    if (!os) return;
    const missing = Object.keys(D.DEVICE_TYPES).filter(t => !os.compat.includes(t));
    const extendSel = missing.length ? `<label class="dt-label">Extend compatibility to</label><select id="dt-os-ext" class="dt-input"><option value="">None</option>${missing.map(t => `<option value="${t}">${D.DEVICE_TYPES[t].name}</option>`).join('')}</select>` : '';
    UI.modal('Update ' + os.name, `
      <p class="dt-muted dt-small">An update cuts bugs, raises quality and can extend device compatibility.</p>${extendSel}`,
      [{ label: 'Cancel' }, {
        label: 'Push update ($18K)', primary: true, onClick: (wrap) => {
          const ext = wrap.querySelector('#dt-os-ext');
          UI.closeModal();
          const r = E.pushOsUpdate(osId, ext ? ext.value : null);
          if (!r.ok) UI.toast('⚠️', r.error, 'warn');
          UI.render(true);
        }
      }]);
  };

  // ---------- research (Phase 7) ----------
  UI.views.research = function () {
    const s = E.state;
    const rp = E.researchPointsPerDay();
    const staffLine = (n) => n.staff ? Object.entries(n.staff).map(([role, min]) => `${min}× ${D.EMPLOYEE_ROLES[role].name}`).join(', ') : '';
    const cats = [...new Set(D.RESEARCH.map(n => n.cat))];
    const active = s.research.active.map(p => {
      const node = D.RESEARCH.find(n => n.id === p.id);
      const rushCost = Math.ceil(node.points - p.progress) * 250;
      return `<div class="dt-row-mini"><span>🔬 ${esc(node.name)}</span><span style="flex:1">${bar(p.progress / node.points * 100)}</span><button class="dt-btn" onclick="DT_UI.rushResearch('${node.id}')">⚡ Rush ${fmtM(rushCost)}</button></div>`;
    }).join('');
    const grid = cats.map(cat => `
      <div class="dt-research-cat"><div class="dt-nav-group-label">${cat.toUpperCase()}</div>
      ${D.RESEARCH.filter(n => n.cat === cat).map(n => {
        const st = E.researchState(n.id);
        const tech = n.tech ? Object.values(n.tech)[0] : null;
        const staff = staffLine(n);
        return `<div class="dt-card dt-research-node ${st}">
          <div><strong>${esc(n.name)}</strong><div class="dt-muted dt-small">${n.points} RP · ${fmtM(n.money)}${tech ? ' · unlocks ' + cat + ' tier ' + tech : ''}</div>
          ${staff ? `<div class="dt-muted dt-small">👥 Needs ${staff}</div>` : ''}
          ${st === 'locked' ? `<div class="dt-muted dt-small">Requires: ${n.req.map(r => esc(D.RESEARCH.find(x => x.id === r).name)).join(', ')}</div>` : ''}</div>
          <div>${st === 'done' ? '<span class="dt-ok">✅</span>' : st === 'active' ? bar((s.research.active.find(p => p.id === n.id).progress / n.points) * 100, '#4dd7fa') : st === 'available' ? `<button class="dt-btn" onclick="DT_UI.doResearch('${n.id}')">Start</button>` : '<span class="dt-muted">🔒</span>'}</div>
        </div>`;
      }).join('')}</div>`).join('');
    return `
      <div class="dt-cards">
        ${statCard('Research output', rp.total.toFixed(1) + ' RP/day', 'Engineers & researchers')}
        ${statCard('Unlocked', s.research.unlocked.length + ' / ' + D.RESEARCH.length, 'technologies')}
        ${statCard('Cooling tech', 'Tier ' + (s.tech.cooling || 1), 'gates cooling components')}
      </div>
      ${s.research.active.length ? sectionTitle('Active research') + '<div class="dt-card">' + active + '</div>' : ''}
      ${sectionTitle('Technology tree')}
      <div class="dt-grid-2">${grid}</div>`;
  };

  UI.rushResearch = function (nodeId) {
    const r = E.rushResearch(nodeId);
    if (!r.ok) UI.toast('⚠️', r.error, 'warn');
    else UI.toast('⚡', 'Research rushed', 'success');
    UI.render(true);
  };

  UI.doResearch = function (id) {
    const r = E.startResearch(id);
    if (!r.ok) UI.toast('⚠️', r.error, 'warn');
    UI.render(true);
  };

  // ---------- factories (Phase 5) ----------
  UI.views.factories = function () {
    const s = E.state;
    const list = s.factories.map(f => {
      const region = D.REGIONS.find(r => r.id === f.region);
      const workers = s.employees.filter(e => e.role === 'worker' && e.factoryId === f.id);
      const designOpts = s.designs.map(d => `<option value="${d.id}">${esc(d.name)}</option>`).join('');
      const upCost = Math.round(120000 * region.factoryCostMult * (1 + 0.5 * (f.upgrades || 0)));
      const repCost = Math.max(10000, Math.round((1 - f.efficiency) * 100000 * region.factoryCostMult));
      const qcCost = Math.round(60000 * ((f.qc || 0) + 1) * region.factoryCostMult);
      const layout = D.FACTORY_LAYOUTS[f.layout || 'balanced'] || D.FACTORY_LAYOUTS.balanced;
      const layoutOpts = Object.entries(D.FACTORY_LAYOUTS).map(([id, item]) => `<option value="${id}" ${ (f.layout || 'balanced') === id ? 'selected' : ''}>${esc(item.name)}</option>`).join('');
      return `<div class="dt-card">
        <canvas class="dt3d-floor" id="dt3d-floor-${f.id}"></canvas>
        <div class="dt-row"><div><strong>🏭 ${esc(f.name)}</strong><div class="dt-muted dt-small">${esc(region.name)} · ${layout.name} layout · ${f.lines} lines · ${f.unitsPerLine} u/line · efficiency ${Math.round(f.efficiency * 100)}% · defect ${(E.defectRate(f) * 100).toFixed(1)}% · QC level ${f.qc || 0}/3 · upkeep ${fmtM(f.upkeep)}/mo</div></div>
        <button class="dt-btn" onclick="DT_UI.addLine('${f.id}')">+ Line (${fmtM(60000 * region.factoryCostMult)})</button></div>
        <div class="dt-specs"><span>👷 Workers ${workers.length} (need ${f.lines * 4}+)</span><span>📦 Jobs ${f.jobs.length}/${f.lines}</span><span>⚙️ <select class="dt-input" style="max-width:150px" aria-label="Factory layout" onchange="DT_UI.setFactoryLayout('${f.id}',this.value)">${layoutOpts}</select></span></div>
        <div class="dt-row" style="flex-wrap:wrap;gap:.5rem">
          <button class="dt-btn" onclick="DT_UI.upgradeFactory('${f.id}')" ${(f.upgrades || 0) >= 5 ? 'disabled' : ''}>⚡ Upgrade (${fmtM(upCost)})</button>
          <button class="dt-btn" onclick="DT_UI.repairFactory('${f.id}')" ${f.efficiency >= 0.99 ? 'disabled' : ''}>🔧 Repair (${fmtM(repCost)})</button>
          <button class="dt-btn" onclick="DT_UI.investQC('${f.id}')" ${(f.qc || 0) >= 3 ? 'disabled' : ''}>🔍 Quality control (${fmtM(qcCost)})</button>
        </div>
        <div class="dt-row" style="flex-wrap:wrap;gap:.5rem;margin-top:.4rem">
          <select id="dt-job-design-${f.id}" class="dt-input" style="max-width:220px">${designOpts || '<option value="">— design a product first —</option>'}</select>
          <input id="dt-job-qty-${f.id}" class="dt-input" type="number" value="1000" min="100" step="100" style="max-width:110px">
          <button class="dt-btn dt-btn-primary" onclick="DT_UI.addJob('${f.id}')" ${s.designs.length ? '' : 'disabled'}>Start production</button>
        </div>
        ${f.jobs.map(j => { const d = s.designs.find(x => x.id === j.designId); return `<div class="dt-row-mini"><span>⚙️ ${esc(d ? d.name : '?')} — ${fmtN(j.done)}/${fmtN(j.qty)} units</span>${bar(j.done / j.qty * 100, '#69db7c')}</div>`; }).join('')}
      </div>`;
    }).join('');
    const inv = Object.entries(s.inventory).filter(([k, v]) => v > 0).map(([cid, qty]) => {
      const c = E.componentById(cid);
      return `<tr><td>${c ? esc(c.name) : cid}</td><td>${c ? esc(D.PART_NAMES[c.cat]) : ''}</td><td>${fmtN(qty)}</td><td>${fmtM((c ? c.cost : 0) * qty)}</td></tr>`;
    }).join('');
    const cap = E.warehouseCap();
    const used = E.inventoryTotal();
    return `
      <div class="dt-row" style="justify-content:space-between;align-items:center">
        ${sectionTitle('Factories')}
        <button class="dt-btn dt-btn-primary" onclick="DT_UI.buildFactoryModal()">🏗️ Build factory</button>
      </div>
      <div class="dt-grid-2">${list || '<p class="dt-muted">No factories yet. Build one to start manufacturing.</p>'}</div>
      ${sectionTitle('Component warehouse')}
      <div class="dt-card">
        <div class="dt-specs"><span>📦 Capacity <strong>${fmtN(used)} / ${fmtN(cap)}</strong></span><span>🏢 ${s.factories.length} factory storage + ${fmtN(s.warehouseExtra || 0)} expansions</span></div>
        ${bar(used / cap * 100, used / cap > 0.9 ? '#ff6b6b' : '#69db7c')}
        <button class="dt-btn" style="margin-top:.4rem" onclick="DT_UI.expandWarehouse()">📦 Expand warehouse (+10,000 — $80K)</button>
      </div>
      <div class="dt-card dt-table-wrap">${s.autoBuy ? '<p class="dt-muted dt-small">Auto-buy is ON: production buys missing components automatically at market price, up to warehouse capacity.</p>' : '<p class="dt-muted dt-small">Auto-buy OFF: production stalls without stock.</p>'}
        <table class="dt-table"><thead><tr><th>Component</th><th>Category</th><th>Qty</th><th>Value</th></tr></thead><tbody>${inv || '<tr><td colspan="4" class="dt-muted">Empty</td></tr>'}</tbody></table></div>`;
  };

  UI.setFactoryLayout = function (factoryId, layoutId) {
    const r = E.setFactoryLayout(factoryId, layoutId);
    if (!r.ok) UI.toast('⚠️', r.error, 'warn');
    UI.render(true);
  };

  UI.upgradeFactory = function (factoryId) {
    const r = E.upgradeFactory(factoryId);
    if (!r.ok) UI.toast('⚠️', r.error, 'warn');
    UI.render(true);
  };

  UI.repairFactory = function (factoryId) {
    const r = E.repairFactory(factoryId);
    if (!r.ok) UI.toast('⚠️', r.error, 'warn');
    UI.render(true);
  };

  UI.investQC = function (factoryId) {
    const r = E.investQC(factoryId);
    if (!r.ok) UI.toast('⚠️', r.error, 'warn');
    UI.render(true);
  };

  UI.expandWarehouse = function () {
    const r = E.expandWarehouse();
    if (!r.ok) UI.toast('⚠️', r.error, 'warn');
    UI.render(true);
  };

  UI.buildFactoryModal = function () {
    const s = E.state;
    const layoutOpts = Object.entries(D.FACTORY_LAYOUTS).map(([id, item]) => `<option value="${id}" ${id === 'balanced' ? 'selected' : ''}>${esc(item.name)} — ${esc(item.description)}</option>`).join('');
    const regionOpts = s.regionsUnlocked.map(rid => {
      const r = D.REGIONS.find(x => x.id === rid);
      return `<option value="${rid}">${esc(r.name)} (build cost ×${r.factoryCostMult}, wages ×${r.wage})</option>`;
    }).join('');
    UI.modal('Build factory', `
      <label class="dt-label">Factory name</label><input id="dt-fac-name" class="dt-input" value="${esc(s.meta.companyName.split(' ')[0])} Works" maxlength="24">
      <label class="dt-label">Location</label><select id="dt-fac-region" class="dt-input">${regionOpts}</select>
      <label class="dt-label">Factory layout</label><select id="dt-fac-layout" class="dt-input">${layoutOpts}</select>
      <label class="dt-label">Production lines: <span id="dt-fac-lines-v">2</span></label>
      <input id="dt-fac-lines" type="range" min="1" max="6" value="2" class="dt-range" oninput="DT_UI.$('dt-fac-lines-v').textContent=this.value">`,
      [{ label: 'Cancel' }, {
        label: '🏗️ Build', primary: true, onClick: (wrap) => {
          const name = wrap.querySelector('#dt-fac-name').value.trim() || 'Factory';
          const r = E.buildFactory(wrap.querySelector('#dt-fac-region').value, name, Number(wrap.querySelector('#dt-fac-lines').value), wrap.querySelector('#dt-fac-layout').value);
          if (!r.ok) UI.toast('⚠️', r.error, 'warn');
          closeModal(); UI.render(true);
        }
      }]);
  };

  UI.addLine = function (factoryId) {
    const r = E.addLine(factoryId);
    if (!r.ok) UI.toast('⚠️', r.error, 'warn');
    UI.render(true);
  };

  UI.addJob = function (factoryId) {
    const designId = $('dt-job-design-' + factoryId).value;
    const qty = Number($('dt-job-qty-' + factoryId).value) || 500;
    const r = E.addProductionJob(factoryId, designId, qty);
    if (!r.ok) UI.toast('⚠️', r.error, 'warn');
    UI.render(true);
  };

  // ---------- employees (Phase 6) ----------
  UI.views.employees = function () {
    const s = E.state;
    const byDept = {};
    for (const e of s.employees) (byDept[D.EMPLOYEE_ROLES[e.role].dept] = byDept[D.EMPLOYEE_ROLES[e.role].dept] || []).push(e);
    const monthly = s.employees.reduce((a, e) => a + e.salary, 0);
    const depts = Object.entries(byDept).map(([dept, list]) => `
      <div class="dt-card"><strong>${dept} (${list.length})</strong>
        ${list.map(e => `<div class="dt-emp"><div><strong>${esc(e.name)}</strong> <span class="dt-muted dt-small">${D.EMPLOYEE_ROLES[e.role].icon} ${D.EMPLOYEE_ROLES[e.role].name} · Level ${e.level || 1}${e.role === 'worker' && e.factoryId ? ' · ' + esc((s.factories.find(f => f.id === e.factoryId) || {}).name || '') : ''}</span>
          <div class="dt-specs dt-small"><span>🎓 ${e.skill}</span><span>💼 ${e.exp}y</span><span>💵 ${fmtM(e.salary)}/mo</span></div></div>
          <div class="dt-emp-side">${bar(e.satisfaction, e.satisfaction > 55 ? '#69db7c' : e.satisfaction > 30 ? '#ffd43b' : '#ff6b6b')}
          <div class="dt-actions">${(e.level || 1) < 3 ? `<button class="dt-btn" onclick="DT_UI.promoteEmp('${e.id}')" title="Promote">🎖️ Promote</button>` : ''}<button class="dt-btn" onclick="DT_UI.trainEmp('${e.id}')" title="Train">🎓</button><button class="dt-btn" onclick="DT_UI.raiseEmp('${e.id}')" title="+10% raise">💵</button><button class="dt-btn" onclick="DT_UI.fireEmp('${e.id}')" title="Fire">🗑️</button></div></div>
        </div>`).join('')}
      </div>`).join('');
    const candidates = s.candidates.map(c => `<div class="dt-card"><strong>${esc(c.name)}</strong><div class="dt-muted dt-small">${D.EMPLOYEE_ROLES[c.role].icon} ${D.EMPLOYEE_ROLES[c.role].name} · ${c.exp}y exp</div>
      <div class="dt-specs"><span>🎓 ${c.skill}</span><span>💵 asks ${fmtM(c.askSalary)}/mo</span></div>
      <button class="dt-btn dt-btn-primary" onclick="DT_UI.hireCand('${c.id}')">Hire</button></div>`).join('');
    return `
      <div class="dt-cards">
        ${statCard('Headcount', s.employees.length, monthly ? fmtM(monthly) + '/mo payroll' : '')}
        ${statCard('Avg satisfaction', s.employees.length ? Math.round(s.employees.reduce((a, e) => a + e.satisfaction, 0) / s.employees.length) + '%' : '', 'Managers raise morale')}
      </div>
      <div class="dt-row" style="justify-content:space-between;align-items:center">${sectionTitle('Departments')}</div>
      <div class="dt-grid-2">${depts || '<p class="dt-muted">No employees yet. You need factory workers to produce and engineers to research.</p>'}</div>
      ${sectionTitle('Candidates (refresh monthly)')}
      <div class="dt-grid-3">${candidates || '<p class="dt-muted">No candidates right now.</p>'}</div>`;
  };

  UI.hireCand = function (id) {
    const s = E.state;
    const factory = s.factories[0];
    const r = E.hire(id, factory ? factory.region : null, factory ? factory.id : null);
    if (!r.ok) UI.toast('⚠️', r.error, 'warn');
    UI.render(true);
  };

  UI.promoteEmp = function (id) {
    const r = E.promote(id);
    if (!r.ok) UI.toast('⚠️', r.error, 'warn');
    else UI.toast('🎖️', `Promoted to level ${r.level}`, 'success');
    UI.render(true);
  };

  UI.trainEmp = function (id) {
    const r = E.train(id);
    if (!r.ok) UI.toast('⚠️', r.error, 'warn');
    UI.render(true);
  };

  UI.raiseEmp = function (id) {
    const r = E.raise(id, 0.1);
    if (!r.ok) UI.toast('⚠️', r.error, 'warn');
    else UI.toast('💵', 'Raise given (+10%)', 'success');
    UI.render(true);
  };

  UI.fireEmp = function (id) {
    UI.confirmModal('Fire employee', 'Let this person go? Reputation drops slightly.', () => { E.fire(id); UI.render(true); });
  };

  // ---------- marketing (Phase 9) ----------
  UI.views.marketing = function () {
    const s = E.state;
    const camps = s.campaigns.map(c => {
      const def = D.CAMPAIGNS.find(x => x.id === c.campaignId);
      return `<div class="dt-card dt-row"><span>${def.icon}</span><div style="flex:1"><strong>${esc(def.name)}</strong><div class="dt-muted dt-small">${c.regionId === 'all' ? 'Global' : esc(D.REGIONS.find(r => r.id === c.regionId).name)} · +${Math.round(c.boost)}% pull</div>${bar(c.daysLeft / def.days * 100, '#ffd43b')}</div><span class="dt-muted dt-small">${c.daysLeft}d</span></div>`;
    }).join('');
    const brands = Object.entries(s.regionBrand).map(([rid, v]) => {
      const r = D.REGIONS.find(x => x.id === rid);
      const unlocked = s.regionsUnlocked.includes(rid);
      return `<div class="dt-row-mini ${unlocked ? '' : 'dt-dim'}"><span>${esc(r.name)}</span>${bar(v, '#7c5cff')}</div>`;
    }).join('');
    return `
      <div class="dt-row" style="justify-content:space-between;align-items:center">${sectionTitle('Campaigns')}<button class="dt-btn dt-btn-primary" onclick="DT_UI.campaignModal()">📣 New campaign</button></div>
      <div class="dt-grid-2">${camps || '<p class="dt-muted">No active campaigns.</p>'}</div>
      ${sectionTitle('Regional brand strength')}${brands}
      <div class="dt-card"><p class="dt-muted dt-small">Brand grows from campaigns in the region and decays slowly. Strong brand raises the share of regional demand you capture.</p></div>`;
  };

  UI.campaignModal = function () {
    const s = E.state;
    const campOpts = D.CAMPAIGNS.map(c => `<option value="${c.id}">${c.icon} ${c.name} — ${fmtM(c.costPerDay * c.days)} total, +${c.boost}% pull, ${c.days}d</option>`).join('');
    const regionOpts = `<option value="all">🌍 Global</option>` + s.regionsUnlocked.map(rid => `<option value="${rid}">${esc(D.REGIONS.find(r => r.id === rid).name)}</option>`).join('');
    const prodOpts = `<option value="">All products</option>` + s.products.filter(p => p.active).map(p => `<option value="${p.id}">${esc(p.name)}</option>`).join('');
    UI.modal('New campaign', `
      <label class="dt-label">Campaign</label><select id="dt-camp-type" class="dt-input">${campOpts}</select>
      <label class="dt-label">Region</label><select id="dt-camp-region" class="dt-input">${regionOpts}</select>
      <label class="dt-label">Focus product</label><select id="dt-camp-prod" class="dt-input">${prodOpts}</select>
      <p class="dt-muted dt-small">Marketers increase campaign effectiveness.</p>`,
      [{ label: 'Cancel' }, {
        label: '📣 Launch campaign', primary: true, onClick: (wrap) => {
          const r = E.startCampaign(wrap.querySelector('#dt-camp-type').value, wrap.querySelector('#dt-camp-region').value, wrap.querySelector('#dt-camp-prod').value || null);
          if (!r.ok) UI.toast('⚠️', r.error, 'warn');
          closeModal(); UI.render(true);
        }
      }]);
  };

  // ---------- market (Phase 8) ----------
  UI.views.market = function () {
    const s = E.state;
    const tabs = Object.entries(D.DEVICE_TYPES).map(([k, t]) => `<button class="dt-tab ${UI.marketTab === k ? 'active' : ''}" onclick="DT_UI.marketTab='${k}';DT_UI.render(true)">${t.icon} ${t.name}</button>`).join('');
    const t = UI.marketTab;
    const entries = E.marketShareByType(t);
    const rows = entries.sort((a, b) => b.share - a.share).map(e => `<tr class="${e.player ? 'dt-player-row' : ''}"><td><span class="dt-dot" style="background:${e.color}"></span> ${esc(e.name)}</td><td>${(e.share * 100).toFixed(1)}%</td></tr>`).join('');
    const ev = s.marketEvent ? `<div class="dt-card dt-event"><strong>${s.marketEvent.daysLeft > 0 ? '📈' : ''} ${esc(s.marketEvent.name)}</strong> <span class="dt-muted">${esc(s.marketEvent.text)} (${s.marketEvent.daysLeft} days left)</span></div>` : '';
    return `
      <div class="dt-tabs">${tabs}</div>
      <div class="dt-cols">
        <div>${sectionTitle('Market share — ' + D.DEVICE_TYPES[t].name)}
          <div class="dt-card"><canvas id="dt-chart-share" style="width:100%;height:200px"></canvas></div>
          <div class="dt-card dt-table-wrap"><table class="dt-table"><thead><tr><th>Company</th><th>Share</th></tr></thead><tbody>${rows || '<tr><td class="dt-muted">No products in this segment yet</td></tr>'}</tbody></table></div>
        </div>
        <div>${sectionTitle('Competitors')}
          <div class="dt-card">${s.competitors.map(c => `<div class="dt-row-mini"><span><span class="dt-dot" style="background:${c.color}"></span> ${esc(c.name)}</span><span class="dt-muted dt-small">tech ${c.techLevel.toFixed(2)} · focus ${D.DEVICE_TYPES[c.focus].name}</span></div>`).join('')}</div>
          ${sectionTitle('Events & trends')}${ev || '<div class="dt-card"><p class="dt-muted">Market is calm. Events trigger randomly — holidays boost Q4 sales.</p></div>'}
          <div class="dt-card"><p class="dt-muted dt-small">Market events experienced: <strong>${s.totals.marketEvents || 0}</strong></p></div>
          <div class="dt-card"><p class="dt-muted dt-small">Tip: value = perf×45% + quality×30% + appeal×25%. Price against the fair value to win share; undercutting competitors raises your pull.</p></div>
        </div>
      </div>`;
  };

  // ---------- finance (Phase 10) ----------
  UI.views.finance = function () {
    const s = E.state;
    const f = s.finance;
    const last = f.history[f.history.length - 1];
    const loans = f.loans.map(l => `<div class="dt-card dt-row"><div><strong>🏦 Loan</strong><div class="dt-muted dt-small">Principal ${fmtM(l.principal)} @ ${(l.rate * 100).toFixed(0)}% APR</div></div><div style="flex:1">${bar((1 - l.remaining / l.principal) * 100, '#69db7c')}</div><button class="dt-btn" onclick="DT_UI.repay('${l.id}')">Repay ${fmtM(l.remaining)}</button></div>`).join('');
    const hist = [...f.history].reverse().slice(0, 12).map(h => `<tr><td>${esc(h.label)}</td><td>${fmtM(h.revenue + (h.licensing || 0))}${h.licensing ? `<div class="dt-muted dt-small">incl. licensing ${fmtM(h.licensing)}</div>` : ''}</td><td>${fmtM(h.cogs)}</td><td>${fmtM(h.salaries + h.upkeep)}</td><td>${fmtM(h.marketing + h.rnd)}</td><td>${fmtM(h.interest)}</td><td>${fmtM(h.debtPrincipal || 0)}</td><td>${fmtM(h.tax)}</td><td class="${h.profit >= 0 ? 'dt-ok' : 'dt-bad'}">${fmtM(h.profit)}</td></tr>`).join('');
    const debt = f.loans.reduce((a, l) => a + l.remaining, 0);
    const licMonthly = s.osLicenses.reduce((a, l) => a + l.monthly, 0);
    return `
      <div class="dt-cards">
        ${statCard('Cash', fmtM(s.money))}
        ${statCard('Revenue (MTD)', fmtM(f.monthRevenue || (last && last.revenue) || 0))}
        ${statCard('Profit (last month)', last ? fmtM(last.profit) : '—', last ? 'rev ' + fmtM(last.revenue) : '')}
        ${statCard('OS licensing', s.osLicenses.length ? fmtM(licMonthly) + '/mo' : '—', s.osLicenses.length ? s.osLicenses.length + ' deal(s)' : 'No active deals')}
        ${statCard('Debt', fmtM(debt), debt ? Math.round(debt / D.LOAN.maxDebt * 100) + '% of credit limit' : 'No loans')}
      </div>
      ${sectionTitle('Revenue vs profit')}
      <div class="dt-card"><canvas id="dt-chart-fin" style="width:100%;height:200px"></canvas></div>
      <div class="dt-cols">
        <div>${sectionTitle('Loans')}
          ${loans || '<div class="dt-card"><p class="dt-muted">No loans. Debt limit: ' + fmtM(D.LOAN.maxDebt) + '.</p></div>'}
          <button class="dt-btn" onclick="DT_UI.loanModal()">🏦 Take a loan</button>
        </div>
        <div>${sectionTitle('Monthly P&L (last 12)')}
          <div class="dt-card dt-table-wrap"><table class="dt-table dt-table-sm"><thead><tr><th>Month</th><th>Rev</th><th>COGS</th><th>Payroll</th><th>Mkt+R&D</th><th>Int</th><th>Principal</th><th>Tax</th><th>Profit</th></tr></thead><tbody>${hist || '<tr><td colspan="9" class="dt-muted">First month in progress…</td></tr>'}</tbody></table></div>
          <p class="dt-muted dt-small">Taxes: 19% of quarterly profit, collected every 3 months. Salaries, upkeep and loan principal reduce cash; only interest is included in profit.</p>
        </div>
      </div>`;
  };

  UI.repay = function (loanId) {
    const r = E.repayLoan(loanId);
    if (!r.ok) UI.toast('⚠️', r.error, 'warn');
    UI.render(true);
  };

  UI.loanModal = function () {
    const s = E.state;
    const debt = s.finance.loans.reduce((a, l) => a + l.remaining, 0);
    const room = Math.max(0, D.LOAN.maxDebt - debt);
    UI.modal('Take a loan', `
      <p class="dt-muted">Available credit: ${fmtM(room)} at 7% APR, repaid over 12 months automatically.</p>
      <label class="dt-label">Amount</label><input id="dt-loan-amt" class="dt-input" type="number" value="${Math.min(200000, room)}" min="10000" max="${room}" step="10000">`,
      [{ label: 'Cancel' }, {
        label: '🏦 Borrow', primary: true, onClick: (wrap) => {
          const r = E.takeLoan(Number(wrap.querySelector('#dt-loan-amt').value));
          if (!r.ok) UI.toast('⚠️', r.error, 'warn');
          closeModal(); UI.render(true);
        }
      }]);
  };

  // ---------- world (Phase 11) ----------
  UI.views.world = function () {
    const s = E.state;
    const cards = D.REGIONS.map(r => {
      const unlocked = s.regionsUnlocked.includes(r.id);
      const facs = s.factories.filter(f => f.region === r.id).length;
      const cost = Math.round(r.unlockCost * (1 - (s.mods.unlockRegionDiscount || 0)));
      return `<div class="dt-card ${unlocked ? '' : 'dt-dim'}">
        <div class="dt-row"><strong>🗺️ ${esc(r.name)}</strong>${unlocked ? '<span class="dt-ok">Unlocked</span>' : `<span class="dt-muted">Locked</span>`}</div>
        <div class="dt-specs"><span>👥 Market size ×${r.pop}</span><span>💵 Wages ×${r.wage}</span><span>🚚 Tariff ${(r.tariff * 100).toFixed(0)}%</span><span>🏭 Factories ${facs}</span></div>
        <div>${bar(s.regionBrand[r.id] || 0, '#4dd7fa')}<span class="dt-muted dt-small">Brand ${Math.round(s.regionBrand[r.id] || 0)}%</span></div>
        ${!unlocked ? `<button class="dt-btn dt-btn-primary dt-full" onclick="DT_UI.unlockRegion('${r.id}')">Expand — ${fmtM(cost)}</button>` : ''}
      </div>`;
    }).join('');
    return `${sectionTitle('World markets')}<div class="dt-grid-3">${cards}</div>
      <div class="dt-card"><p class="dt-muted dt-small">Products sell in all unlocked regions automatically — regional brand & demand bias shape volume. Build factories in low-wage regions to cut unit costs.</p></div>`;
  };

  UI.unlockRegion = function (rid) {
    const r = E.unlockRegion(rid);
    if (!r.ok) UI.toast('⚠️', r.error, 'warn');
    UI.render(true);
  };

  // ---------- settings (Phase 1/13) ----------
  UI.views.settings = function () {
    const s = E.state;
    const saves = E.listSaves().map(sl => `<div class="dt-card dt-row">
      <div><strong>${sl.slot === 'auto' ? '💾 Autosave' : '💾 Slot ' + sl.slot}</strong>
      <div class="dt-muted dt-small">${sl.exists && sl.meta ? esc(sl.meta.companyName) + ' — ' + new Date(sl.meta.savedAt).toLocaleString() : 'Empty'}</div></div>
      <div class="dt-actions">
        <button class="dt-btn dt-btn-primary" onclick="DT_UI.saveSlot('${sl.slot}')">Save</button>
        ${sl.exists ? `<button class="dt-btn" onclick="DT_UI.loadSlot('${sl.slot}')">Load</button><button class="dt-btn" onclick="DT_UI.deleteSlot('${sl.slot}')">Delete</button>` : ''}
      </div></div>`).join('');
    const logos = D.LOGOS.map((l, i) => `<button class="dt-logo-opt ${s.meta.logo === i ? 'active' : ''}" onclick="DT_UI.setLogo(${i})">${l}</button>`).join('');
    const diagnostics = window.ArcadeErrors ? window.ArcadeErrors.list().slice(0, 5) : [];
    return `
      <div class="dt-settings-grid">
        <div>
          ${sectionTitle('Company identity')}
          <div class="dt-card">
            <label class="dt-label">Company name</label><input id="dt-co-name" class="dt-input" value="${esc(s.meta.companyName)}" maxlength="26">
            <button class="dt-btn" onclick="DT_UI.renameCompany()">Rename</button>
            <label class="dt-label">Logo</label><div class="dt-logo-grid">${logos}</div>
          </div>
          ${sectionTitle('Appearance & accessibility')}
          <div class="dt-card">
            <div class="dt-row"><div><strong>Interface theme</strong><div class="dt-muted dt-small">Switch between dark and light workspaces</div></div><button class="dt-btn" onclick="DT_UI.toggleTheme()" id="dt-theme-btn">☀️ / 🌙 Toggle</button></div>
            <div class="dt-settings-actions dt-accessibility-controls">
              <button class="dt-btn" onclick="DT_ACCESSIBILITY.toggle('reducedMotion')" data-accessibility-label="reducedMotion">Reduced motion</button>
              <button class="dt-btn" onclick="DT_ACCESSIBILITY.toggle('highContrast')" data-accessibility-label="highContrast">High contrast</button>
              <button class="dt-btn" onclick="DT_ONBOARDING.start(true)">Replay onboarding</button>
            </div>
            <p class="dt-muted dt-small">Keyboard shortcuts: Alt+Shift+M toggles reduced motion; Alt+Shift+C toggles high contrast. 3D previews support arrow keys, +/− zoom, and Home to reset.</p>
          </div>
        </div>
        <div>
          ${sectionTitle('Save data')}
          <div class="dt-card dt-settings-actions"><button class="dt-btn dt-btn-primary" onclick="DT_UI.exportSave()">⬇️ Export save</button><button class="dt-btn" onclick="DT_UI.importSaveModal()">⬆️ Import save</button><p class="dt-muted dt-small">Export a portable JSON backup or import a save from another device. Imports are validated and migrated automatically.</p></div>
          ${sectionTitle('Save slots')}
          ${saves}
          <p class="dt-muted dt-small">Autosave runs every 15 in-game days into the autosave slot. Saves include version metadata and are validated + migrated on load.</p>
          ${sectionTitle('Browser diagnostics')}
          <div class="dt-card"><p class="dt-muted dt-small">Recent browser errors are stored only on this device. No error report is sent automatically.</p>
            ${diagnostics.length ? diagnostics.map(event => `<div class="dt-row-mini"><span>${esc(event.kind)} · ${esc(event.message)}</span><span class="dt-muted dt-small">${esc(event.source)}</span></div>`).join('') : '<p class="dt-muted">No browser errors recorded.</p>'}
            <button class="dt-btn" onclick="DT_UI.clearDiagnostics()">Clear diagnostics</button>
          </div>
        </div>
      </div>
      ${sectionTitle('Danger zone')}
      <div class="dt-card dt-danger-zone"><div><strong>Reset company</strong><p class="dt-muted dt-small">Delete all local saves and start a new company.</p></div><button class="dt-btn dt-btn-danger" onclick="DT_UI.resetGame()">🗑️ Delete all data & restart</button></div>`;
  };

  UI.clearDiagnostics = function () {
    if (window.ArcadeErrors) window.ArcadeErrors.clear();
    UI.render(true);
  };

  UI.exportSave = function () {
    const result = E.exportSave();
    if (!result.ok) return UI.toast('⚠️', result.error, 'warn');
    if (window.Blob && window.URL && window.URL.createObjectURL) {
      const url = window.URL.createObjectURL(new window.Blob([result.data], { type: 'application/json' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = (E.state.meta.companyName || 'device-tycoon').replace(/[^a-z0-9]+/gi, '-').toLowerCase() + '-save.json';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => window.URL.revokeObjectURL(url), 1000);
      return UI.toast('⬇️', 'Save exported', 'success');
    }
    UI.modal('Export save', `<p class="dt-muted">Copy this JSON backup:</p><textarea class="dt-input dt-textarea" readonly>${esc(result.data)}</textarea>`, [{ label: 'Close', primary: true }]);
  };

  UI.importSaveModal = function () {
    UI.modal('Import save', `
      <p class="dt-muted">Paste a Device Tycoon JSON save or choose a file. Your current company will be replaced after validation.</p>
      <input type="file" accept="application/json,.json" onchange="DT_UI.importSaveFile(this)">
      <label class="dt-label">Save JSON</label><textarea id="dt-import-data" class="dt-input dt-textarea" placeholder="Paste save JSON here"></textarea>`,
      [{ label: 'Cancel' }, { label: 'Import save', primary: true, onClick: () => UI.importSaveText() }]);
  };

  UI.importSaveFile = function (input) {
    const file = input.files && input.files[0];
    if (!file) return;
    file.text().then(text => {
      const area = $('dt-import-data');
      if (area) area.value = text;
      UI.toast('📄', 'Save file loaded — review and import', 'info');
    }).catch(() => UI.toast('⚠️', 'Could not read that file', 'warn'));
  };

  UI.importSaveText = function () {
    const area = $('dt-import-data');
    const r = E.importSave(area ? area.value : '');
    if (!r.ok) return UI.toast('⚠️', r.error, 'warn');
    closeModal(); E.setSpeed(0); UI.buildShell(); UI.render(true);
    UI.toast('✅', 'Save imported successfully', 'success');
  };

  UI.setLogo = function (i) { E.state.meta.logo = i; UI.render(true); };
  UI.renameCompany = function () {
    const v = ($('dt-co-name').value || '').trim();
    if (v) { E.state.meta.companyName = v; UI.toast('✅', 'Company renamed', 'success'); }
    UI.render(true);
  };
  UI.toggleTheme = function () {
    if (window.DT_THEME && window.DT_THEME.toggle) {
      window.DT_THEME.toggle();
      return;
    }
    document.body.classList.toggle('dt-light');
    localStorage.setItem('dtc-theme', document.body.classList.contains('dt-light') ? 'light' : 'dark');
    UI.render(true);
  };
  UI.saveSlot = function (slot) { const r = E.saveTo(slot); UI.toast(r.ok ? '💾' : '⚠️', r.ok ? 'Saved to ' + (slot === 'auto' ? 'autosave' : 'slot ' + slot) : r.error, r.ok ? 'success' : 'warn'); UI.render(true); };
  UI.loadSlot = function (slot) {
    UI.confirmModal('Load save', 'Replace the current game with this save?', () => {
      const r = E.loadFrom(slot);
      if (!r.ok) { UI.toast('⚠️', r.error, 'warn'); return; }
      E.setSpeed(0);
      UI.buildShell();
      UI.render(true);
    });
  };
  UI.deleteSlot = function (slot) {
    UI.confirmModal('Delete save', 'Permanently delete this save slot?', () => { E.deleteSave(slot); UI.render(true); });
  };
  UI.resetGame = function () {
    UI.confirmModal('Reset everything', 'Delete ALL Device Tycoon saves and start over?', () => {
      for (const sl of E.listSaves()) E.deleteSave(sl.slot);
      E.reset();
      location.reload();
    });
  };

  // ---------- new game flow ----------
  UI.startupModal = function () {
    const saves = E.listSaves().filter(s => s.exists);
    const logoGrid = D.LOGOS.map((l, i) => `<button class="dt-logo-opt ${i === 0 ? 'active' : ''}" data-logo="${i}" onclick="DT_UI._pickLogo(${i},this)">${l}</button>`).join('');
    const diffBtns = Object.entries(D.DIFFICULTIES).map(([k, d], i) => `<button class="dt-logo-opt ${i === 1 ? 'active' : ''}" data-diff="${k}" onclick="DT_UI._pickDiff('${k}',this)">${d.name}<div class="dt-muted dt-small">${fmtM(d.money)}</div></button>`).join('');
    const savesHTML = saves.length ? `<label class="dt-label">Or continue</label><div class="dt-grid-2">${saves.map(sl => `<button class="dt-btn" onclick="DT_UI._loadStartup('${sl.slot}')">${sl.slot === 'auto' ? '💾 Autosave' : '💾 Slot ' + sl.slot}: ${esc(sl.meta ? sl.meta.companyName : 'Corrupted save')}</button>`).join('')}</div>` : '';
    UI.modal('🎮 Found your company', `
      <label class="dt-label">Company name</label>
      <input id="dt-start-name" class="dt-input" placeholder="e.g. Nova Devices" maxlength="26" value="">
      <label class="dt-label">Logo</label><div class="dt-logo-grid" id="dt-start-logos">${logoGrid}</div>
      <label class="dt-label">Difficulty</label><div class="dt-logo-grid" id="dt-start-diff">${diffBtns}</div>
      ${savesHTML}`,
      [{ label: 'Start', primary: true, onClick: () => { } }]);
    UI._logo = 0; UI._diff = 'standard';
    document.querySelector('#dt-modal .dt-modal-foot').innerHTML = `<button class="dt-btn dt-btn-primary" onclick="DT_UI._startNew()">🚀 Start company</button>`;
  };

  UI._pickLogo = function (i, btn) { UI._logo = i; btn.parentNode.querySelectorAll('.dt-logo-opt').forEach(b => b.classList.remove('active')); btn.classList.add('active'); };
  UI._pickDiff = function (k, btn) { UI._diff = k; btn.parentNode.querySelectorAll('.dt-logo-opt').forEach(b => b.classList.remove('active')); btn.classList.add('active'); };
  UI._loadStartup = function (slot) {
    const r = E.loadFrom(slot);
    if (!r.ok) { UI.toast('⚠️', r.error, 'warn'); return; }
    closeModal(); UI.buildShell();
    if (window.DT_ONBOARDING) window.DT_ONBOARDING.start();
  };
  UI._startNew = function () {
    const name = ($('dt-start-name').value || '').trim() || 'Nova Devices';
    E.newGame(name, UI._logo, UI._diff);
    closeModal();
    UI.buildShell();
    if (window.DT_ONBOARDING) window.DT_ONBOARDING.start();
    UI.toast('🚀', `Welcome to ${name}! Design a device, build a factory, and launch.`, 'success');
  };

  // ---------- boot ----------
  UI.views.cloud = function () {
    if (window.DT_CLOUD) return window.DT_CLOUD.renderView();
    return `<h3 class="dt-h3">☁️ Cloud &amp; Backups</h3><div class="dt-card"><p>Cloud module not loaded.</p></div>`;
  };

  UI.init = function () {
    const theme = localStorage.getItem('dtc-theme');
    if (window.DT_THEME && window.DT_THEME.apply) window.DT_THEME.apply(theme === 'light' ? 'light' : 'dark');
    else document.body.classList.toggle('dt-light', theme === 'light');
    E.on('notify', n => UI.toast(n.icon, n.text, n.kind));
    E.on('tick', () => UI.render(false));
    E.on('month', () => UI.render(true));
    if (window.addEventListener) window.addEventListener('pagehide', () => UI.destroyViewers());
    if (window.DT_CLOUD) {
      E.on('time', () => window.DT_CLOUD.onSpeedChange());
      E.on('saved', () => window.DT_CLOUD.onLocalSave());
      window.DT_CLOUD.onState = () => { UI.buildShell(); UI.render(true); };
      window.DT_CLOUD.init();
    }
    const saved = E.listSaves().find(s => s.slot === 'auto' && s.exists);
    if (saved) {
      const r = E.loadFrom('auto');
      if (r.ok) { UI.buildShell(); if (window.DT_ONBOARDING) window.DT_ONBOARDING.start(); return; }
    }
    E.newGame('Nova Devices', 0, 'standard');
    E.state.time.paused = true;
    UI.buildShell();
    UI.startupModal();
  };

  if (typeof document !== 'undefined') {
    document.addEventListener('DOMContentLoaded', () => {
      try { UI.init(); } catch (e) { console.error('Device Tycoon init failed', e); }
    });
  }
})();
