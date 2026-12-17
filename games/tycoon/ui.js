/* Device Tycoon — UI: pages, dashboard, modals, game loop. Exposes DT.ui. */
window.DT = window.DT || {};

DT.ui = {};
DT.state = null;
let currentPage = 'dashboard';
let renderCounter = 0;

/* ---------- helpers ---------- */

const $ = sel => document.querySelector(sel);
const pageEl = () => $('#page');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pct = v => Math.round(v) + '%';

function toast(text, kind) {
  const el = document.createElement('div');
  el.className = 'toast ' + (kind || '');
  el.textContent = text;
  $('#toasts').appendChild(el);
  setTimeout(() => el.remove(), 4200);
}

function openModal(html) {
  const root = $('#modal-root');
  root.innerHTML = `<div class="modal-bg"><div class="modal">${html}</div></div>`;
  root.querySelector('.modal-bg').addEventListener('click', e => { if (e.target === e.currentTarget) closeModal(); });
}
function closeModal() { $('#modal-root').innerHTML = ''; }

function chart(canvas, series, color) {
  const ctx = canvas.getContext('2d');
  const w = canvas.width = canvas.clientWidth * (window.devicePixelRatio || 1);
  const h = canvas.height = 160 * (window.devicePixelRatio || 1);
  ctx.clearRect(0, 0, w, h);
  const data = series.filter(v => isFinite(v));
  if (data.length < 2) {
    ctx.fillStyle = '#9aa0c3'; ctx.font = '13px system-ui';
    ctx.fillText('Not enough data yet', 10, h / 2);
    return;
  }
  const min = Math.min(0, ...data), max = Math.max(...data, 1);
  const px = i => 10 + (w - 20) * i / (data.length - 1);
  const py = v => h - 14 - (h - 28) * (v - min) / (max - min || 1);
  ctx.strokeStyle = 'rgba(255,255,255,0.08)';
  for (let i = 0; i <= 3; i++) {
    const y = 14 + (h - 28) * i / 3;
    ctx.beginPath(); ctx.moveTo(10, y); ctx.lineTo(w - 10, y); ctx.stroke();
  }
  ctx.strokeStyle = color || '#7c5cff';
  ctx.lineWidth = 2;
  ctx.beginPath();
  data.forEach((v, i) => i === 0 ? ctx.moveTo(px(0), py(v)) : ctx.lineTo(px(i), py(v)));
  ctx.stroke();
  ctx.fillStyle = color || '#7c5cff';
  ctx.beginPath(); ctx.arc(px(data.length - 1), py(data[data.length - 1]), 3, 0, 7); ctx.fill();
}

/* ---------- topbar + loop ---------- */

function renderTopbar() {
  const s = DT.state;
  $('#tb-cash').textContent = DT.fmtMoney(s.company.cash);
  $('#tb-val').textContent = DT.fmtMoney(s.company.valuation);
  $('#tb-date').textContent = DT.dateLabel(s.time);
  $('#tb-rep').textContent = Math.round(s.company.reputation) + '/100';
  document.querySelectorAll('.speed button').forEach(b => {
    const sp = Number(b.dataset.speed);
    b.classList.toggle('active', sp === 0 ? !!s.time.paused : (!s.time.paused && s.time.speed === sp));
  });
}

let lastRenderedDay = -1;
function setPage(name, force) {
  currentPage = name;
  document.querySelectorAll('.sidebar button[data-page]').forEach(b => b.classList.toggle('active', b.dataset.page === name));
  renderPage(force);
}
function userIsTyping() {
  const a = document.activeElement;
  return a && pageEl().contains(a) && ['INPUT', 'SELECT', 'TEXTAREA'].includes(a.tagName);
}
function renderPage(force) {
  const s = DT.state;
  if (!s) return;
  if (!force && (s.time.paused || s.time.dayCounter - lastRenderedDay < 3 || userIsTyping())) return;
  lastRenderedDay = s.time.dayCounter;
  const page = PAGES[currentPage] || PAGES.dashboard;
  const old = pageEl();
  const el = old.cloneNode(false);
  old.parentNode.replaceChild(el, old);
  el.innerHTML = `<h2 class="page-title">${page.title}</h2>` + page.render(s);
  if (page.bind) page.bind(s);
}

let acc = 0, lastFrame = 0, autosaveAcc = 0;
function loop(ts) {
  const s = DT.state;
  if (s && s.meta.started && !s.time.paused) {
    if (!lastFrame) lastFrame = ts;
    acc += ts - lastFrame;
    lastFrame = ts;
    const perDay = DT.SPEED_MS[s.time.speed] || 700;
    let steps = 0;
    while (acc >= perDay && steps < 10) {
      acc -= perDay;
      DT.engine.tickDay(s);
      steps++;
    }
    if (steps > 0) {
      renderTopbar();
      renderPage(false);
      autosaveAcc += steps;
      if (autosaveAcc >= 5) { autosaveAcc = 0; DT.saveTo(DT.AUTOSAVE_SLOT); }
    }
  } else {
    lastFrame = 0; acc = 0;
  }
  requestAnimationFrame(loop);
}

/* ---------- pages ---------- */

const PAGES = {};

PAGES.dashboard = {
  title: 'Dashboard',
  hint: "Live snapshot of your company — every number here comes straight from the simulation.",
  render(s) {
    const month = s.finance.month;
    const profit = month.revenue - month.cogs - month.salaries - month.research - month.marketing - month.factory - month.other - month.interest;
    const activeProjects = s.designs.length + s.chipProjects.length + s.osProjects.length + (s.research.active ? 1 : 0);
    const shares = DT.engine.marketShares(s);
    const topShare = Object.entries(shares).sort((a, b) => b[1] - a[1])[0];
    const invUnits = s.products.reduce((a, p) => a + p.inventory, 0);
    return `
      <div class="cards">
        <div class="kpi"><small>Monthly revenue</small><strong>${DT.fmtMoney(month.revenue)}</strong></div>
        <div class="kpi"><small>Monthly profit</small><strong style="color:${profit >= 0 ? 'var(--good)' : 'var(--bad)'}">${DT.fmtMoney(profit)}</strong></div>
        <div class="kpi"><small>Active projects</small><strong>${activeProjects}</strong></div>
        <div class="kpi"><small>Units in inventory</small><strong>${invUnits.toLocaleString()}</strong></div>
        <div class="kpi"><small>Employees</small><strong>${s.employees.length}</strong></div>
        <div class="kpi"><small>Best market share</small><strong>${topShare && topShare[1] > 0 ? pct(topShare[1] * 100) + ' ' + DT.DEVICE_CATEGORIES[topShare[0]].name : '—'}</strong></div>
      </div>
      <div class="grid2">
        <div class="panel">
          <h3>Revenue (last 24 months)</h3>
          <canvas class="chart" id="ch-rev"></canvas>
        </div>
        <div class="panel">
          <h3>Company valuation</h3>
          <canvas class="chart" id="ch-val"></canvas>
        </div>
      </div>
      <div class="grid2">
        <div class="panel">
          <h3>Active work</h3>
          ${activeProjects === 0 ? '<div class="empty">No active projects. Start something in the Design Studio, Chip Lab or OS Lab.</div>' : ''}
          ${s.designs.map(d => {
            const cat = DT.DEVICE_CATEGORIES[d.category];
            const p = Math.min(100, d.work / d.workNeeded * 100);
            return `<div class="row"><span>✏️ ${esc(d.name)} <span class="muted">(${cat.name})</span></span><span class="muted">${pct(p)}</span></div>`;
          }).join('')}
          ${s.chipProjects.map(c => {
            const p = Math.min(100, c.work / c.workNeeded * 100);
            return `<div class="row"><span>🧮 ${esc(c.name)} <span class="muted">(${DT.CHIP_NODES.find(n => n.id === c.node).name})</span></span><span class="muted">${pct(p)}</span></div>`;
          }).join('')}
          ${s.osProjects.map(o => `<div class="row"><span>💾 ${esc(o.name)} ${esc(o.version)}</span><span class="muted">${pct(Math.min(100, o.work / o.workNeeded * 100))}</span></div>`).join('')}
          ${s.research.active ? `<div class="row"><span>🔬 ${esc(DT.RESEARCH[s.research.active].name)}</span><span class="muted">${pct(s.research.progress / s.research.duration * 100)}</span></div>` : ''}
          ${s.campaigns.map(c => `<div class="row"><span>${DT.MARKETING_TYPES[c.type].icon} ${DT.MARKETING_TYPES[c.type].name}</span><span class="muted">${c.daysLeft} days left</span></div>`).join('')}
        </div>
        <div class="panel">
          <h3>Competitor alerts</h3>
          ${s.alerts.length === 0 ? '<div class="empty">All quiet.</div>' : s.alerts.slice(0, 8).map(a =>
            `<div class="row"><span>${esc(a.text)}</span></div>`).join('')}
        </div>
      </div>
      <div class="grid2">
        <div class="panel">
          <h3>Milestones</h3>
          ${s.milestones.length === 0 ? '<div class="empty">None yet.</div>' : s.milestones.map(m => `<div class="row"><span>🏆 ${esc(m.label)}</span><span class="muted">${esc(m.d)}</span></div>`).join('')}
        </div>
        <div class="panel">
          <h3>Activity history</h3>
          <div style="max-height:220px;overflow:auto;">
          ${s.activity.slice(0, 25).map(a => `<div class="row"><span>${a.icon} ${esc(a.text)}</span><span class="muted">${esc(a.d)}</span></div>`).join('') || '<div class="empty">Nothing yet.</div>'}
          </div>
        </div>
      </div>`;
  },
  bind(s) {
    chart($('#ch-rev'), s.finance.history.map(h => h.revenue), '#8ef0a4');
    chart($('#ch-val'), [s.company.valuation], '#7c5cff');
  }
};

PAGES.products = {
  title: 'Products',
  hint: "Everything you've developed. Launch finished devices, set prices, manage stock and retire weak sellers.",
  render(s) {
    if (s.products.length === 0) return '<div class="panel"><div class="empty">No products yet. Design your first device in the Design Studio.</div></div>';
    return `
      ${s.products.map(p => {
        const cat = DT.DEVICE_CATEGORIES[p.category];
        const margin = ((p.price - p.unitCost) / p.price * 100).toFixed(0);
        return `
        <div class="panel">
          <div class="row" style="border:none;">
            <span><strong>${cat.icon} ${esc(p.name)}</strong> <span class="muted">${esc(p.model)} · Gen ${p.generation} · ${cat.name}</span>
              ${!p.launched ? '<span class="pill warn">not launched</span>' : p.discontinued ? '<span class="pill bad">discontinued</span>' : '<span class="pill good">on sale</span>'}</span>
            <span>
              ${!p.launched ? `<button class="btn small" data-act="launch" data-id="${p.id}">🚀 Launch</button>` : ''}
              <button class="btn small secondary" data-act="price" data-id="${p.id}">💲 Price</button>
              ${p.launched && !p.discontinued ? `<button class="btn small danger" data-act="discontinue" data-id="${p.id}">Discontinue</button>` : ''}
            </span>
          </div>
          <div class="spec-preview">
            <div><span>Quality</span> <strong>${p.specs.quality}</strong></div>
            <div><span>Performance</span> <strong>${p.specs.performance}</strong></div>
            <div><span>Rating</span> ⭐ ${p.rating.toFixed(1)}</div>
            <div><span>Unit cost</span> ${DT.fmtMoney(p.unitCost)}</div>
            <div><span>Price</span> ${DT.fmtMoney(p.price)}</div>
            <div><span>Margin</span> ${margin}%</div>
            <div><span>Inventory</span> ${p.inventory.toLocaleString()}</div>
            <div><span>Lifetime sales</span> ${p.lifetimeSales.toLocaleString()}</div>
            <div><span>Revenue</span> ${DT.fmtMoney(p.revenue)}</div>
            <div><span>Daily demand</span> ${p.dailyDemand || 0}</div>
            <div><span>Chip</span> ${esc(p.specs.chipName || '—')}</div>
            <div><span>OS</span> ${p.os ? esc((s.osVersions.find(o => o.id === p.os) || {}).name || '—') : '—'}</div>
          </div>
        </div>`;
      }).join('')}`;
  },
  bind(s) {
    pageEl().addEventListener('click', function handler(e) {
      const b = e.target.closest('button[data-act]');
      if (!b) return;
      e.stopImmediatePropagation();
      const p = s.products.find(x => x.id === b.dataset.id);
      if (!p) return;
      pageEl().removeEventListener('click', handler);
      if (b.dataset.act === 'launch') {
        p.launched = true;
        DT.logActivity(s, '🚀', p.name + ' launched at ' + DT.fmtMoney(p.price));
        DT.addAlert(s, p.name + ' is now on sale', 'good');
        toast(p.name + ' launched!', 'good');
        renderPage(true);
      } else if (b.dataset.act === 'discontinue') {
        p.discontinued = true;
        DT.logActivity(s, '🛑', p.name + ' discontinued');
        renderPage(true);
      } else if (b.dataset.act === 'price') {
        openModal(`<h3>Change price — ${esc(p.name)}</h3>
          <p class="muted" style="color:var(--muted);font-size:0.85rem;">Fair value for its quality: about ${DT.fmtMoney(p.fairPrice * DT.SEGMENTS[p.segment].priceTolerance)} for ${DT.SEGMENTS[p.segment].name} buyers. Unit cost ${DT.fmtMoney(p.unitCost)}.</p>
          <label class="field"><span>New retail price ($)</span><input type="number" id="np" value="${p.price}" min="${p.unitCost}" step="10"></label>
          <button class="btn" id="np-ok">Save</button> <button class="btn secondary" onclick="DT.ui.closeModal()">Cancel</button>`);
        $('#np-ok').onclick = () => {
          const v = Math.round(Number($('#np').value));
          if (v >= p.unitCost) { p.price = v; DT.logActivity(s, '💲', p.name + ' price set to ' + DT.fmtMoney(v)); closeModal(); renderPage(true); }
          else toast('Price must be above unit cost', 'bad');
        };
      }
    }, { once: false });
  }
};

PAGES.design = {
  title: 'Design Studio',
  hint: "Pick a category, choose parts, set a budget and a price. Better parts cost more per unit but raise quality — and quality is what customers pay for.",
  render(s) {
    const unlocked = new Set(s.research.unlocked);
    const catSel = Object.entries(DT.DEVICE_CATEGORIES).map(([id, c]) =>
      `<option value="${id}">${c.icon} ${c.name} — min budget ${DT.fmtMoney(c.devCost * 0.5)}</option>`).join('');
    const chipOpts = cat => {
      const mobileCats = ['smartphone', 'tablet', 'watch', 'earbuds'];
      return [...DT.STOCK_CHIPS, ...s.chips]
        .filter(ch => !ch.reqResearch || unlocked.has(ch.reqResearch))
        .filter(ch => mobileCats.includes(cat) ? ch.category !== 'desktop' || s.chips.some(x => x.id === ch.id && x.kind === 'mobile') : true)
        .map(ch => `<option value="${ch.id}">${esc(ch.name)} — perf ${ch.perf}, $${ch.cost}${s.chips.some(x => x.id === ch.id) ? ' (custom)' : ''}</option>`).join('');
    };
    const osOpts = '<option value="">No custom OS</option>' + s.osVersions.map(o =>
      `<option value="${o.id}">${esc(o.name)} ${esc(o.version)} — quality ${o.quality}</option>`).join('');
    return `
      <div class="panel">
        <h3>New device design</h3>
        <div class="grid3">
          <div>
            <label class="field"><span>Category</span><select id="d-cat">${catSel}</select></label>
            <label class="field"><span>Product name</span><input id="d-name" placeholder="Aurora X" value="Aurora ${s.products.length + 1}"></label>
            <label class="field"><span>Model name</span><input id="d-model" placeholder="AX-${s.products.length + 1}00" value="AX-${s.products.length + 1}00"></label>
            <label class="field"><span>Generation</span><input id="d-gen" type="number" value="1" min="1" max="20"></label>
            <label class="field"><span>Target segment</span><select id="d-seg">${Object.entries(DT.SEGMENTS).map(([id, g]) => `<option value="${id}">${g.name}</option>`).join('')}</select></label>
            <label class="field"><span>Processor</span><select id="d-chip">${chipOpts('smartphone')}</select></label>
            <label class="field"><span>Operating system</span><select id="d-os">${osOpts}</select></label>
          </div>
          <div id="d-comps"></div>
          <div>
            <label class="field"><span>Appearance</span><select id="d-app">${DT.APPEARANCES.map(a => `<option value="${a.id}">${a.name}</option>`).join('')}</select></label>
            <label class="field"><span>Color options (hold Ctrl/Cmd to pick several)</span>
              <select id="d-colors" multiple size="5">${DT.COLORS.map(c => `<option ${c === 'Midnight Black' ? 'selected' : ''}>${c}</option>`).join('')}</select></label>
            <label class="field"><span>Build quality</span><select id="d-build">${DT.BUILD_QUALITY.filter(b => !b.reqResearch || unlocked.has(b.reqResearch)).map(b => `<option value="${b.id}">${b.name} (+${b.appeal} appeal, ×${b.costMult} cost)</option>`).join('')}</select></label>
            <label class="field"><span>Development budget ($)</span><input id="d-budget" type="number" value="800000" step="50000" min="0"></label>
            <label class="field"><span>Retail price ($)</span><input id="d-price" type="number" value="700" step="10" min="1"></label>
            <button class="btn" id="d-start">Start development</button>
          </div>
        </div>
      </div>
      <div class="panel">
        <h3>Specification preview</h3>
        <div class="spec-preview" id="d-preview"></div>
      </div>
      ${s.designs.length ? `<div class="panel"><h3>In development</h3>
        ${s.designs.map(d => `<div class="row"><span>✏️ ${esc(d.name)} <span class="muted">${DT.DEVICE_CATEGORIES[d.category].name}</span></span><span class="muted">${pct(Math.min(100, d.work / d.workNeeded * 100))}</span></div>`).join('')}
      </div>` : ''}`;
  },
  bind(s) {
    const unlocked = new Set(s.research.unlocked);
    const draft = () => ({
      category: $('#d-cat').value,
      name: $('#d-name').value || 'Untitled',
      model: $('#d-model').value || 'M1',
      generation: Number($('#d-gen').value) || 1,
      segment: $('#d-seg').value,
      chip: $('#d-chip').value,
      os: $('#d-os').value || null,
      appearance: $('#d-app').value,
      colors: [...$('#d-colors').selectedOptions].map(o => o.value),
      buildQuality: $('#d-build').value,
      price: Number($('#d-price').value) || 1,
      budget: Number($('#d-budget').value) || 0,
      components: {}
    });
    const renderComps = () => {
      const cat = $('#d-cat').value;
      $('#d-comps').innerHTML = DT.CATEGORY_SLOTS[cat].map(slot => {
        const opts = (DT.COMPONENTS[slot] || []).filter(c => !c.reqResearch || unlocked.has(c.reqResearch));
        return `<label class="field"><span>${slot[0].toUpperCase() + slot.slice(1)}</span>
          <select data-slot="${slot}">${opts.map((c, i) => `<option value="${c.id}" ${i === opts.length - 1 ? 'selected' : ''}>${c.name} — $${c.cost}${c.perf ? `, perf +${c.perf}` : ''}${c.appeal ? `, appeal +${c.appeal}` : ''}</option>`).join('')}</select></label>`;
      }).join('');
      $('#d-comps').querySelectorAll('select').forEach(sel => sel.addEventListener('change', preview));
    };
    const preview = () => {
      const d = draft();
      const specs = DT.engine.computeSpecs(d, s);
      const cat = DT.DEVICE_CATEGORIES[d.category];
      $('#d-preview').innerHTML = `
        <div><span>Category</span> <strong>${cat.name}</strong></div>
        <div><span>Segment</span> <strong>${DT.SEGMENTS[d.segment].name}</strong></div>
        <div><span>Processor</span> <strong>${esc(specs.chipName)}</strong></div>
        <div><span>Performance score</span> <strong>${specs.performance}</strong></div>
        <div><span>Appeal score</span> <strong>${specs.appealScore}</strong></div>
        <div><span>Overall quality</span> <strong>${specs.quality}/100</strong></div>
        <div><span>Unit cost</span> <strong>${DT.fmtMoney(specs.unitCost)}</strong></div>
        <div><span>Fair price</span> <strong>${DT.fmtMoney(specs.fair)}</strong></div>
        <div><span>Your price</span> <strong>${DT.fmtMoney(d.price)}</strong></div>
        <div><span>Margin</span> <strong>${((d.price - specs.unitCost) / Math.max(1, d.price) * 100).toFixed(0)}%</strong></div>
        <div><span>Power draw</span> <strong>${specs.power > 0 ? specs.power + ' (hungry)' : specs.power + ' (efficient)'}</strong></div>
        <div><span>Est. dev time</span> <strong>~${Math.ceil(cat.devCost / 3000 / Math.max(0.5, DT.engine.designProgressPerDay(s)))} days</strong></div>`;
    };
    $('#d-cat').addEventListener('change', () => { renderComps(); preview(); });
    ['#d-chip', '#d-os', '#d-app', '#d-build', '#d-price', '#d-budget', '#d-seg'].forEach(sel =>
      $(sel).addEventListener('change', preview));
    $('#d-colors').addEventListener('change', preview);
    $('#d-start').addEventListener('click', () => {
      const d = draft();
      const res = DT.engine.startDesign(s, d);
      if (res.error) { toast(res.error, 'bad'); return; }
      toast('Development started: ' + d.name, 'good');
      DT.saveTo(DT.AUTOSAVE_SLOT);
      renderPage(true);
    });
    renderComps();
    preview();
  }
};

PAGES.chips = {
  title: 'Chip Lab',
  hint: "Custom processors make your devices faster and cheaper than supplier chips. Chip Designers finish projects faster.",
  render(s) {
    const unlocked = new Set(s.research.unlocked);
    return `
      <div class="panel">
        <h3>Design a processor</h3>
        <div class="grid3">
          <div>
            <label class="field"><span>Chip name</span><input id="c-name" value="Fusion ${s.chips.length + 1}"></label>
            <label class="field"><span>Chip family</span><input id="c-family" value="Fusion"></label>
            <label class="field"><span>Chipset type</span><select id="c-kind"><option value="mobile">Mobile chipset</option><option value="desktop">Desktop processor</option><option value="gpu">Graphics processor</option></select></label>
            <label class="field"><span>Architecture</span><select id="c-arch">${DT.CHIP_ARCHS.filter(a => !a.reqResearch || unlocked.has(a.reqResearch)).map(a => `<option value="${a.id}">${a.name} (×${a.mult})</option>`).join('')}</select></label>
          </div>
          <div>
            <label class="field"><span>Cores</span><input id="c-cores" type="number" value="8" min="1" max="64"></label>
            <label class="field"><span>Clock speed (MHz)</span><input id="c-clock" type="number" value="2800" min="800" max="6000" step="100"></label>
            <label class="field"><span>Manufacturing node</span><select id="c-node">${DT.CHIP_NODES.filter(n => !n.reqResearch || unlocked.has(n.reqResearch)).map(n => `<option value="${n.id}">${n.name} (eff ×${n.eff})</option>`).join('')}</select></label>
            <label class="field"><span><input type="checkbox" id="c-gpu" style="width:auto"> Include integrated GPU (×1.35 cost)</span></label>
            <button class="btn" id="c-start">Start development</button>
          </div>
          <div>
            <h4 style="margin-top:0;">Estimates</h4>
            <div class="spec-preview" id="c-preview"></div>
          </div>
        </div>
      </div>
      ${s.chipProjects.length ? `<div class="panel"><h3>In development</h3>
        ${s.chipProjects.map(c => `<div class="row"><span>🧮 ${esc(c.name)} — ${c.cores} cores @ ${c.clock} MHz</span><span class="muted">${pct(Math.min(100, c.work / c.workNeeded * 100))}</span></div>`).join('')}
      </div>` : ''}
      <div class="panel">
        <h3>Your processors</h3>
        ${s.chips.length === 0 ? '<div class="empty">No custom chips yet. You can still build devices with supplier chips.</div>' : `
        <table class="tbl"><tr><th>Name</th><th>Arch</th><th>Node</th><th>Cores</th><th>Clock</th><th>Perf</th><th>Efficiency</th><th>Heat</th><th>Unit cost</th><th>Used in</th></tr>
        ${s.chips.map(ch => `<tr><td>${esc(ch.name)}</td><td>${esc(ch.archName)}</td><td>${esc(ch.nodeName)}</td><td>${ch.cores}</td><td>${ch.clock} MHz</td><td><strong>${ch.perf}</strong></td><td>×${ch.eff}</td><td>${ch.heat}</td><td>$${ch.cost}</td><td>${s.products.filter(p => p.chip === ch.id).length}</td></tr>`).join('')}
        </table>`}
      </div>`;
  },
  bind(s) {
    const unlocked = new Set(s.research.unlocked);
    const preview = () => {
      const cores = Number($('#c-cores').value) || 1;
      const clock = Number($('#c-clock').value) || 1000;
      const arch = DT.CHIP_ARCHS.find(a => a.id === $('#c-arch').value);
      const node = DT.CHIP_NODES.find(n => n.id === $('#c-node').value);
      const gpu = $('#c-gpu').checked;
      const perf = Math.round(cores * Math.sqrt(clock) * arch.mult * node.eff * 0.15);
      const cost = Math.round((30 + cores * 6 + clock * 0.12) * node.costPerMm2 * (gpu ? 1.3 : 1));
      const devCost = Math.round((150000 + cores * 40000 + clock * 250) * node.costPerMm2 * (gpu ? 1.35 : 1));
      $('#c-preview').innerHTML = `
        <div><span>Performance</span> <strong>${perf}</strong></div>
        <div><span>Efficiency</span> <strong>×${node.eff}</strong></div>
        <div><span>Heat output</span> <strong>${Math.round(cores * clock / 900 * 10) / 10}</strong></div>
        <div><span>Unit cost</span> <strong>$${cost}</strong></div>
        <div><span>Dev cost</span> <strong>${DT.fmtMoney(devCost)}</strong></div>`;
    };
    ['#c-cores', '#c-clock', '#c-arch', '#c-node', '#c-gpu'].forEach(sel => $(sel).addEventListener('change', preview));
    $('#c-start').addEventListener('click', () => {
      const res = DT.engine.startChipProject(s, {
        name: $('#c-name').value, family: $('#c-family').value,
        arch: $('#c-arch').value, cores: Number($('#c-cores').value),
        clock: Number($('#c-clock').value), node: $('#c-node').value,
        gpu: $('#c-gpu').checked, kind: $('#c-kind').value
      });
      if (res.error) { toast(res.error, 'bad'); return; }
      toast('Chip development started', 'good');
      renderPage(true);
    });
    preview();
  }
};

PAGES.os = {
  title: 'OS Lab',
  hint: "Operating systems add quality to every device that ships with them. Keep bugs low before release for higher scores.",
  render(s) {
    return `
      <div class="panel">
        <h3>Develop an operating system</h3>
        <div class="grid3">
          <div>
            <label class="field"><span>OS name</span><input id="o-name" value="NovaOS"></label>
            <label class="field"><span>Version</span><input id="o-ver" value="1.0"></label>
            <button class="btn" id="o-start">Start development</button>
            <p class="muted" style="color:var(--muted);font-size:0.8rem;margin-top:0.6rem;">OS quality affects device ratings. High-quality systems can earn licensing revenue from other manufacturers.</p>
          </div>
          <div>
            <h4 style="margin-top:0;">Feature investment</h4>
            ${DT.OS_FEATURES.map(f => `<label class="field"><span>${f.name} — ${f.desc}</span><input type="number" id="o-${f.id}" value="3" min="0" max="10"></label>`).join('')}
          </div>
          <div>
            <h4 style="margin-top:0;">Cost estimate</h4>
            <div id="o-cost" style="font-size:1.2rem;font-weight:700;">—</div>
          </div>
        </div>
      </div>
      ${s.osProjects.length ? `<div class="panel"><h3>In development</h3>
        ${s.osProjects.map(o => `<div class="row"><span>💾 ${esc(o.name)} ${esc(o.version)} ${o.mode === 'bugfix' ? '<span class="pill warn">bug fixing</span>' : ''}</span><span class="muted">${pct(Math.min(100, o.work / o.workNeeded * 100))} · bugs ${Math.round(o.bugs)}</span></div>`).join('')}
      </div>` : ''}
      <div class="panel">
        <h3>Released systems</h3>
        ${s.osVersions.length === 0 ? '<div class="empty">No OS released yet.</div>' : `
        <table class="tbl"><tr><th>System</th><th>Quality</th><th>Known bugs</th><th>Devices using it</th><th>Released</th></tr>
        ${s.osVersions.map(o => `<tr><td>${esc(o.name)} ${esc(o.version)}</td><td>${o.quality}/100</td><td>${o.bugs}</td><td>${s.products.filter(p => p.os === o.id).length}</td><td>${DT.dateLabel({ day: 1, month: (o.releasedDay % 12) + 1, year: 2025 + Math.floor(o.releasedDay / 360) })}</td></tr>`).join('')}
        </table>`}
      </div>`;
  },
  bind(s) {
    const cost = () => {
      const total = ['ui', 'perf', 'sec', 'feats'].reduce((a, k) => a + (Number($('#o-' + k).value) || 0), 0);
      $('#o-cost').textContent = DT.fmtMoney(300000 + total * 45000);
    };
    ['ui', 'perf', 'sec', 'feats'].forEach(k => $('#o-' + k).addEventListener('change', cost));
    $('#o-start').addEventListener('click', () => {
      const res = DT.engine.startOsProject(s, {
        name: $('#o-name').value, version: $('#o-ver').value,
        alloc: { ui: Number($('#o-ui').value) || 0, perf: Number($('#o-perf').value) || 0, sec: Number($('#o-sec').value) || 0, feats: Number($('#o-feats').value) || 0 }
      });
      if (res.error) { toast(res.error, 'bad'); return; }
      toast('OS development started', 'good');
      renderPage(true);
    });
    cost();
  }
};

PAGES.research = {
  title: 'Research',
  hint: "Researchers earn points every day. Spend points + cash to unlock better components, chips and factory tech.",
  render(s) {
    const unlocked = new Set(s.research.unlocked);
    const byCat = {};
    Object.entries(DT.RESEARCH).forEach(([id, n]) => { (byCat[n.cat] = byCat[n.cat] || []).push([id, n]); });
    return `
      <div class="panel">
        <h3>Research division</h3>
        <div class="row"><span>Research points</span><strong>${Math.floor(s.company.researchPoints)} (+${DT.engine.researchPointsPerDay(s).toFixed(1)}/day from researchers)</strong></div>
        ${s.research.active ? `<div class="row"><span>Active: ${esc(DT.RESEARCH[s.research.active].name)}</span><span class="muted">${pct(s.research.progress / s.research.duration * 100)}</span></div>` : '<div class="empty">No active research. Pick a technology below.</div>'}
      </div>
      ${Object.entries(byCat).map(([cat, nodes]) => `
        <div class="panel">
          <h3>${DT.RESEARCH_CATS[cat] || cat}</h3>
          <div class="nodes">
          ${nodes.map(([id, n]) => {
            const done = unlocked.has(id);
            const blocked = n.req.some(r => !unlocked.has(r));
            const cls = done ? 'done' : blocked ? 'locked' : '';
            return `<div class="node ${cls}">
              <div class="cat">${esc(DT.RESEARCH_CATS[n.cat] || n.cat)}</div>
              <strong>${esc(n.name)}</strong><br>
              <span class="muted" style="color:var(--muted);font-size:0.78rem;">
                ${n.rp} RP · ${DT.fmtMoney(n.cost)} · ~${n.dur} days
                ${n.req.length ? ' · needs: ' + n.req.map(r => DT.RESEARCH[r].name).join(', ') : ''}
              </span><br><br>
              ${done ? '<span class="pill good">unlocked</span>' :
                s.research.active === id ? '<span class="pill">in progress</span>' :
                `<button class="btn small" data-research="${id}" ${blocked ? 'disabled' : ''}>Start</button>`}
            </div>`;
          }).join('')}
          </div>
        </div>`).join('')}`;
  },
  bind(s) {
    pageEl().addEventListener('click', e => {
      const b = e.target.closest('button[data-research]');
      if (!b) return;
      const res = DT.engine.startResearch(s, b.dataset.research);
      if (res.error) toast(res.error, 'bad');
      else { toast('Research started', 'good'); renderPage(true); }
    });
  }
};

PAGES.factories = {
  title: 'Factories',
  hint: "Factories turn components into sellable inventory. Assign a product and a daily quantity to each line.",
  render(s) {
    const facs = s.factories.map(f => {
      const cap = DT.engine.factoryCapacity(f);
      const assigned = f.lines.reduce((a, l) => a + l.qty, 0);
      const prods = s.products.filter(p => p.launched && !p.discontinued);
      return `
      <div class="panel">
        <h3>🏭 ${esc(DT.REGIONS[f.region].name)} — Level ${f.level} <span class="muted" style="color:var(--muted);font-size:0.8rem;">capacity ${cap}/day · efficiency ${pct(f.efficiency * 100)} · defect rate ${(f.defects * 100).toFixed(1)}% · maintenance ${Math.round(f.maintenance)}</span></h3>
        <div class="grid2">
          <div>
            <h4>Production lines (${assigned}/${cap})</h4>
            ${f.lines.length === 0 ? '<div class="empty">No lines set. Assign a product and quantity below.</div>' : f.lines.map(l => {
              const p = s.products.find(x => x.id === l.productId);
              return `<div class="row"><span>${esc(p.name)}</span><span class="muted">${l.qty}/day</span></div>`;
            }).join('')}
            <h4>New line</h4>
            <label class="field"><span>Product</span><select id="fl-${f.id}">${prods.map(p => `<option value="${p.id}">${esc(p.name)} (inv ${p.inventory.toLocaleString()})</option>`).join('') || '<option value="">No launchable products</option>'}</select></label>
            <label class="field"><span>Units per day (max ${cap})</span><input type="number" id="fq-${f.id}" value="50" min="1" max="${cap}"></label>
            <button class="btn small" data-act="line" data-fac="${f.id}" ${prods.length ? '' : 'disabled'}>Set line</button>
          </div>
          <div>
            <h4>Workforce</h4>
            <div class="row"><span>Assigned factory workers</span><strong>${s.employees.filter(e => e.role === 'worker').length}</strong></div>
            <div class="muted" style="color:var(--muted);font-size:0.8rem;">More workers raise effective output up to full capacity and cut defects.</div>
            <h4>Upkeep</h4>
            <div class="row"><span>Maintenance (monthly, part of factory costs)</span><span>${DT.fmtMoney(20000 * f.level)}</span></div>
            <button class="btn small" data-act="upgrade" data-fac="${f.id}">Upgrade — ${DT.fmtMoney(1.2e6 * f.level)}</button>
            <button class="btn small secondary" data-act="maintain" data-fac="${f.id}">Run maintenance — ${DT.fmtMoney(60000)}</button>
          </div>
        </div>
      </div>`;
    }).join('');
    return `
      <div class="panel">
        <h3>Component inventory</h3>
        <table class="tbl"><tr><th>Component</th><th>In stock</th><th>Unit price</th><th>Buy</th></tr>
        ${DT.COMPONENT_INVENTORY_ITEMS.map(i => `<tr><td>${i.icon} ${i.name}</td><td>${(s.inventory[i.id] || 0).toLocaleString()}</td><td>${DT.fmtMoney(i.unitCost * s.market.componentCostMult)}</td>
          <td><button class="btn small secondary" data-act="buy" data-item="${i.id}">Buy 200</button></td></tr>`).join('')}
        </table>
      </div>
      ${facs || '<div class="panel"><div class="empty">You have no factories yet. Build one below to start manufacturing.</div></div>'}
      <div class="panel">
        <h3>Build a factory</h3>
        <div class="grid3">
        ${Object.entries(DT.REGIONS).map(([id, r]) => `
          <div class="node">
            <strong>${r.name}</strong><br>
            <span class="muted" style="color:var(--muted);font-size:0.78rem;">Tax ${(r.tax * 100).toFixed(0)}% · distribution cost ×${r.distCost}</span><br><br>
            <button class="btn small" data-act="build" data-region="${id}">Build — ${DT.fmtMoney(r.expandCost)}</button>
          </div>`).join('')}
        </div>
      </div>`;
  },
  bind(s) {
    pageEl().addEventListener('click', e => {
      const b = e.target.closest('button[data-act]');
      if (!b) return;
      const act = b.dataset.act;
      if (act === 'build') {
        const res = DT.engine.buildFactory(s, b.dataset.region);
        toast(res.error || 'Factory built', res.error ? 'bad' : 'good');
      } else if (act === 'upgrade') {
        const res = DT.engine.upgradeFactory(s, b.dataset.fac);
        toast(res.error || 'Factory upgraded', res.error ? 'bad' : 'good');
      } else if (act === 'maintain') {
        const f = s.factories.find(x => x.id === b.dataset.fac);
        if (f && DT.spend(s, 'factory', 60000, 'Maintenance run')) { f.maintenance = 100; f.efficiency = Math.min(1.2, f.efficiency + 0.05); toast('Maintenance complete', 'good'); }
        else toast('Not enough cash', 'bad');
      } else if (act === 'line') {
        const pid = $('#fl-' + b.dataset.fac).value;
        const qty = Number($('#fq-' + b.dataset.fac).value) || 0;
        DT.engine.setLine(s, b.dataset.fac, pid, qty);
        toast('Production line set', 'good');
      } else if (act === 'buy') {
        if (DT.engine.autoBuy(s, b.dataset.item, 200)) toast('Components purchased', 'good');
        else toast('Not enough cash', 'bad');
      }
      if (act !== 'line') renderPage(true);
    });
  }
};

PAGES.employees = {
  title: 'Employees',
  hint: "People drive everything: engineers build devices, researchers earn points, workers run factories. Keep them paid and happy.",
  render(s) {
    const byDept = {};
    s.employees.forEach(e => { (byDept[DT.EMPLOYEE_ROLES[e.role].dept] = byDept[DT.EMPLOYEE_ROLES[e.role].dept] || []).push(e); });
    const payroll = s.employees.reduce((a, e) => a + e.salary * (1 + (e.level - 1) * 0.1), 0);
    return `
      <div class="panel">
        <h3>Workforce</h3>
        <div class="row"><span>Head count</span><strong>${s.employees.length}</strong></div>
        <div class="row"><span>Monthly payroll</span><strong>${DT.fmtMoney(payroll)}</strong></div>
        ${Object.entries(byDept).map(([dept, emps]) => `
          <h4>${dept} (${emps.length})</h4>
          ${emps.map(e => `
            <div class="row">
              <span>${DT.EMPLOYEE_ROLES[e.role].icon} ${esc(e.name)} <span class="muted" style="color:var(--muted);font-size:0.78rem;">${DT.EMPLOYEE_ROLES[e.role].name} · lvl ${e.level} · skill ${e.skill.toFixed(2)} · ${e.exp.toFixed(0)} yrs ${e.training > 0 ? '· 📚 training' : ''}</span></span>
              <span>
                <span class="pill ${e.satisfaction > 60 ? 'good' : e.satisfaction > 35 ? 'warn' : 'bad'}">😊 ${Math.round(e.satisfaction)}</span>
                ${DT.fmtMoney(e.salary)}/mo
                <button class="btn small secondary" data-act="promote" data-id="${e.id}" ${e.level >= 3 ? 'disabled' : ''}>⬆️</button>
                <button class="btn small secondary" data-act="train" data-id="${e.id}" ${e.training > 0 ? 'disabled' : ''}>📚 ${DT.fmtMoney(DT.engine.trainCost(e))}</button>
                <button class="btn small danger" data-act="fire" data-id="${e.id}">✕</button>
              </span>
            </div>`).join('')}`).join('')}
        ${s.employees.length === 0 ? '<div class="empty">No employees. Hire your first team below.</div>' : ''}
      </div>
      <div class="panel">
        <h3>Candidates</h3>
        ${s.candidates.length === 0 ? '<div class="empty">No candidates right now — new ones appear weekly.</div>' : s.candidates.map(c => `
          <div class="row">
            <span>${DT.EMPLOYEE_ROLES[c.role].icon} ${esc(c.name)} <span class="muted" style="color:var(--muted);font-size:0.78rem;">${DT.EMPLOYEE_ROLES[c.role].name} · skill ${c.skill.toFixed(2)} · ${c.exp} yrs exp</span></span>
            <span>asks ${DT.fmtMoney(Math.round(DT.EMPLOYEE_ROLES[c.role].salary * c.askMult))}/mo
              <button class="btn small" data-act="hire" data-id="${c.id}">Hire</button></span>
          </div>`).join('')}
      </div>`;
  },
  bind(s) {
    pageEl().addEventListener('click', e => {
      const b = e.target.closest('button[data-act]');
      if (!b) return;
      const act = b.dataset.act, id = b.dataset.id;
      if (act === 'hire') { if (!DT.engine.hire(s, id)) toast('Cannot afford signing bonus', 'bad'); }
      else if (act === 'fire') { DT.engine.fire(s, id); }
      else if (act === 'train') { if (!DT.engine.train(s, id)) toast('Cannot afford training', 'bad'); }
      else if (act === 'promote') { DT.engine.promote(s, id); }
      renderPage(true);
    });
  }
};

PAGES.marketing = {
  title: 'Marketing',
  hint: "Campaigns raise brand and product awareness, which lifts demand — they support sales, they never guarantee them.",
  render(s) {
    const prods = s.products.filter(p => p.launched && !p.discontinued);
    return `
      <div class="panel">
        <h3>Brand</h3>
        <div class="row"><span>Brand awareness</span><strong>${Math.round(s.company.brandAwareness)}/100</strong></div>
        <div class="bar"><div style="width:${Math.round(s.company.brandAwareness)}%"></div></div>
        <div class="row"><span>Reputation</span><strong>${Math.round(s.company.reputation)}/100</strong></div>
        <p class="muted" style="color:var(--muted);font-size:0.8rem;">Campaigns raise awareness, which lifts demand — they never guarantee sales on their own.</p>
      </div>
      <div class="panel">
        <h3>Start a campaign</h3>
        <div class="grid3">
          <div>
            <label class="field"><span>Campaign type</span><select id="m-type">${Object.entries(DT.MARKETING_TYPES).map(([id, t]) => `<option value="${id}">${t.icon} ${t.name} — ${DT.fmtMoney(t.costPerDay)}/day × ${t.days}d</option>`).join('')}</select></label>
            <label class="field"><span>Target product (optional)</span><select id="m-prod"><option value="">Whole brand</option>${prods.map(p => `<option value="${p.id}">${esc(p.name)}</option>`).join('')}</select></label>
            <button class="btn" id="m-start">Launch campaign</button>
          </div>
          <div>
            <h4 style="margin-top:0;">What it does</h4>
            <p id="m-desc" class="muted" style="color:var(--muted);font-size:0.85rem;">Select a campaign type.</p>
          </div>
        </div>
      </div>
      <div class="panel">
        <h3>Active campaigns</h3>
        ${s.campaigns.length === 0 ? '<div class="empty">No campaigns running.</div>' : s.campaigns.map(c => {
          const t = DT.MARKETING_TYPES[c.type];
          return `<div class="row"><span>${t.icon} ${t.name} ${c.productId ? '→ ' + esc((s.products.find(p => p.id === c.productId) || {}).name || '') : '→ brand'}</span>
            <span class="muted">${c.daysLeft} days left · spent ${DT.fmtMoney(c.spent)}</span></div>`;
        }).join('')}
      </div>`;
  },
  bind(s) {
    const desc = () => {
      const t = DT.MARKETING_TYPES[$('#m-type').value];
      $('#m-desc').textContent = `${t.name}: reach ×${t.reach} for ${t.days} days at ${DT.fmtMoney(t.costPerDay)} per day. Total ≈ ${DT.fmtMoney(t.costPerDay * t.days)}. Billed daily from cash.`;
    };
    $('#m-type').addEventListener('change', desc);
    $('#m-start').addEventListener('click', () => {
      const res = DT.engine.startCampaign(s, $('#m-type').value, $('#m-prod').value || null);
      if (res.error) toast(res.error, 'bad');
      else { toast('Campaign launched', 'good'); renderPage(true); }
    });
    desc();
  }
};

PAGES.market = {
  title: 'Market',
  hint: "Watch demand conditions, your market share, and what your rivals are launching and charging.",
  render(s) {
    const shares = DT.engine.marketShares(s);
    return `
      <div class="panel">
        <h3>Market conditions</h3>
        <div class="grid3">
          <div class="node"><span class="cat">Demand modifier</span><br><strong>${(s.market.demandMult * 100).toFixed(0)}%</strong> ${s.market.demandDays > 0 ? `<span class="pill ${s.market.demandMult > 1 ? 'good' : 'bad'}">${s.market.demandDays}d left</span>` : ''}</div>
          <div class="node"><span class="cat">Component prices</span><br><strong>${(s.market.componentCostMult * 100).toFixed(0)}%</strong> ${s.market.componentCostDays > 0 ? `<span class="pill ${s.market.componentCostMult > 1 ? 'bad' : 'good'}">${s.market.componentCostDays}d left</span>` : ''}</div>
          <div class="node"><span class="cat">Customer appeal mood</span><br><strong>${(s.market.appealMult * 100).toFixed(0)}%</strong> ${s.market.appealDays > 0 ? `<span class="pill good">${s.market.appealDays}d left</span>` : ''}</div>
          <div class="node"><span class="cat">Season</span><br><strong>${DT.seasonOf(s.time).name}</strong> (demand ×${DT.seasonOf(s.time).demand})</div>
          <div class="node"><span class="cat">Technology trend</span><br><strong>${s.market.trend ? { ai: '🤖 AI devices', gaming: '🕹️ Gaming', eco: '🌱 Sustainability' }[s.market.trend] : '—'}</strong> ${s.market.trendDays > 0 ? `<span class="muted" style="font-size:0.75rem;">${s.market.trendDays}d</span>` : ''}</div>
          <div class="node"><span class="cat">Segment sizes</span><br><strong style="font-size:0.85rem;">${Object.values(DT.SEGMENTS).map(g => g.name + ' ' + pct(g.size * 100)).join(' · ')}</strong></div>
        </div>
      </div>
      <div class="panel">
        <h3>Market share by category</h3>
        <table class="tbl"><tr><th>Category</th><th>Your share</th><th>Leader</th></tr>
        ${Object.entries(shares).map(([cat, sh]) => {
          const rivalTotals = s.competitors.map(c => ({ c, v: c.products.filter(p => p.category === cat).reduce((a, p) => a + (p.daily || 0) * p.price, 0) })).sort((a, b) => b.v - a.v);
          const leader = rivalTotals[0] && rivalTotals[0].v > 0 ? rivalTotals[0].c.icon + ' ' + rivalTotals[0].c.name : '—';
          return `<tr><td>${DT.DEVICE_CATEGORIES[cat].icon} ${DT.DEVICE_CATEGORIES[cat].name}</td><td>${pct(sh * 100)}</td><td>${leader}</td></tr>`;
        }).join('')}
        </table>
      </div>
      <div class="panel">
        <h3>Competitors</h3>
        ${s.competitors.map(c => `
          <div class="row" style="flex-wrap:wrap;">
            <span>${c.icon} <strong>${esc(c.name)}</strong> <span class="muted" style="color:var(--muted);font-size:0.78rem;">tech level ${c.techLevel.toFixed(1)} · ${c.products.length} products · est. daily revenue ${DT.fmtMoney(c.share)}</span></span>
            <span class="muted" style="color:var(--muted);font-size:0.78rem;">${c.products.slice(-3).map(p => esc(p.name) + ' (' + DT.DEVICE_CATEGORIES[p.category].name + ', ' + DT.fmtMoney(p.price) + ', q' + p.quality + ')').join(' · ') || 'no products yet'}</span>
          </div>`).join('')}
      </div>`;
  }
};

PAGES.world = {
  title: 'World',
  hint: "Your home region always sells. Open offices and distribution centers abroad to sell at full strength there.",
  render(s) {
    return `
      <div class="panel">
        <h3>Regional markets</h3>
        ${Object.entries(DT.REGIONS).map(([id, r]) => {
          const st = s.regions[id] || {};
          const isHome = id === DT.HOME_REGION;
          return `
          <div class="row" style="flex-wrap:wrap;">
            <span><strong>${r.name}</strong> ${isHome ? '<span class="pill good">home market</span>' : ''}
              <span class="muted" style="color:var(--muted);font-size:0.78rem;">pop ${(r.pop / 1e6).toFixed(0)}M · purchasing power ${pct(r.pp * 100)} · tax ${pct(r.tax * 100)} · dist ×${r.distCost} · prefs: ${Object.entries(r.pref).map(([sg, v]) => DT.SEGMENTS[sg].name + ' ' + pct(v * 100)).join(' / ')}</span></span>
            <span>
              ${st.office || isHome ? '<span class="pill good">office</span>' : ''}
              ${st.distribution ? '<span class="pill good">distribution</span>' : ''}
              ${st.factory ? '<span class="pill good">factory</span>' : ''}
              ${!isHome && !st.office ? `<button class="btn small" data-act="office" data-region="${id}">Open office — ${DT.fmtMoney(r.officeCost)}</button>` : ''}
              ${!isHome && !st.distribution ? `<button class="btn small secondary" data-act="dist" data-region="${id}">Distribution center — ${DT.fmtMoney(Math.round(r.officeCost * 0.6))}</button>` : ''}
            </span>
          </div>`;
        }).join('')}
      </div>
      <div class="panel">
        <h3>How expansion works</h3>
        <p class="muted" style="color:var(--muted);font-size:0.85rem;">
          Your home region always sells at full strength. An office in another region unlocks full-strength sales there;
          a distribution center unlocks 70% strength. Factories add local production and 50% sales strength.
          Distribution costs scale how far your price advantage reaches; regional taxes are applied through your home corporate tax.
        </p>
      </div>`;
  },
  bind(s) {
    pageEl().addEventListener('click', e => {
      const b = e.target.closest('button[data-act]');
      if (!b) return;
      const res = DT.engine.expandRegion(s, b.dataset.region, b.dataset.act === 'office' ? 'office' : 'distribution');
      toast(res.error || 'Expansion complete', res.error ? 'bad' : 'good');
      renderPage(true);
    });
  }
};

PAGES.finance = {
  title: 'Finance',
  hint: "Every dollar in the game flows through this ledger — revenue, costs, loans, taxes and profit.",
  render(s) {
    const m = s.finance.month, y = s.finance.year;
    const mProfit = m.revenue - m.cogs - m.salaries - m.research - m.marketing - m.factory - m.other - m.interest;
    const yProfit = y.revenue - y.cogs - y.salaries - y.research - y.marketing - y.factory - y.other - y.interest - y.taxes;
    const line = (label, v) => `<div class="row"><span>${label}</span><strong style="color:${v < 0 ? 'var(--bad)' : 'inherit'}">${DT.fmtMoney(v)}</strong></div>`;
    return `
      <div class="cards">
        <div class="kpi"><small>Cash</small><strong>${DT.fmtMoney(s.company.cash)}</strong></div>
        <div class="kpi"><small>Debt</small><strong>${DT.fmtMoney(s.company.loanDebt)}</strong></div>
        <div class="kpi"><small>Month profit</small><strong style="color:${mProfit >= 0 ? 'var(--good)' : 'var(--bad)'}">${DT.fmtMoney(mProfit)}</strong></div>
        <div class="kpi"><small>Year profit (after tax)</small><strong style="color:${yProfit >= 0 ? 'var(--good)' : 'var(--bad)'}">${DT.fmtMoney(yProfit)}</strong></div>
      </div>
      <div class="grid2">
        <div class="panel">
          <h3>This month</h3>
          ${line('Revenue', m.revenue)}${line('Product costs (COGS)', -m.cogs)}${line('Salaries', -m.salaries)}
          ${line('Research', -m.research)}${line('Marketing', -m.marketing)}${line('Factory', -m.factory)}
          ${line('Other', -m.other)}${line('Interest', -m.interest)}
        </div>
        <div class="panel">
          <h3>This year</h3>
          ${line('Revenue', y.revenue)}${line('Product costs (COGS)', -y.cogs)}${line('Salaries', -y.salaries)}
          ${line('Research', -y.research)}${line('Marketing', -y.marketing)}${line('Factory', -y.factory)}
          ${line('Other', -y.other)}${line('Interest', -y.interest)}${line('Taxes', -y.taxes)}
          <div class="row"><span>Estimated tax due at year end</span><strong>${DT.fmtMoney(DT.engine.taxLiability(s))}</strong></div>
        </div>
      </div>
      <div class="panel">
        <h3>Banking</h3>
        <div class="grid3">
          <div>
            <h4 style="margin-top:0;">Take a loan</h4>
            <label class="field"><span>Amount ($100K–$10M, 6% APR)</span><input type="number" id="f-loan" value="1000000" step="100000" min="100000" max="10000000"></label>
            <button class="btn" id="f-loan-go">Take loan</button>
          </div>
          <div>
            <h4 style="margin-top:0;">Repay debt</h4>
            <div class="row"><span>Outstanding</span><strong>${DT.fmtMoney(s.company.loanDebt)}</strong></div>
            <label class="field"><span>Repay amount</span><input type="number" id="f-repay" value="${Math.min(500000, Math.round(s.company.loanDebt))}" step="100000" min="0"></label>
            <button class="btn secondary" id="f-repay-go">Repay</button>
          </div>
          <div>
            <h4 style="margin-top:0;">Loans</h4>
            ${s.company.loans.length === 0 ? '<div class="empty">No loans.</div>' : s.company.loans.map(l => `<div class="row"><span>${DT.fmtMoney(l.amount)} @ ${(l.rate * 100).toFixed(0)}%</span><span class="muted">${DT.fmtMoney(l.remaining)} left</span></div>`).join('')}
          </div>
        </div>
      </div>
      <div class="panel">
        <h3>Monthly profit history</h3>
        <canvas class="chart" id="ch-fin"></canvas>
      </div>
      <div class="panel">
        <h3>Recent transactions</h3>
        <div style="max-height:260px;overflow:auto;">
        ${s.finance.ledger.slice(0, 40).map(l => `<div class="row"><span>${esc(l.d)} — ${esc(l.note || l.kind)}</span><span style="color:${l.kind === 'revenue' || l.kind === 'loan' ? 'var(--good)' : 'var(--bad)'}">${l.kind === 'revenue' || l.kind === 'loan' ? '+' : '-'}${DT.fmtMoney(l.amount)}</span></div>`).join('') || '<div class="empty">No transactions yet.</div>'}
        </div>
      </div>`;
  },
  bind(s) {
    chart($('#ch-fin'), s.finance.history.map(h => h.profit), s.finance.history.length && s.finance.history[s.finance.history.length - 1].profit >= 0 ? '#8ef0a4' : '#ff6b6b');
    $('#f-loan-go').onclick = () => {
      const res = DT.engine.takeLoan(s, Number($('#f-loan').value));
      toast(res.error || 'Loan received', res.error ? 'bad' : 'good');
      if (!res.error) renderPage(true);
    };
    $('#f-repay-go').onclick = () => {
      const res = DT.engine.repayLoan(s, Number($('#f-repay').value));
      toast(res.error || 'Debt repaid', res.error ? 'bad' : 'good');
      if (!res.error) renderPage(true);
    };
  }
};

PAGES.settings = {
  title: 'Settings',
  hint: "Save slots, autosave, export/import and starting over. Loading a slot always asks first.",
  render(s) {
    const slots = DT.SAVE_SLOTS.map(slot => {
      const info = DT.slotInfo(slot);
      const label = slot === DT.AUTOSAVE_SLOT ? 'Autosave' : 'Slot ' + slot.slice(-1);
      return `<div class="row"><span><strong>${label}</strong> ${info ? `<span class="muted" style="color:var(--muted);font-size:0.8rem;">${esc(info.company)} — ${esc(info.date)}</span>` : '<span class="muted" style="color:var(--muted);font-size:0.8rem;">empty</span>'}</span>
        <span>
          <button class="btn small" data-save="${slot}">Save</button>
          ${info ? `<button class="btn small secondary" data-load="${slot}">Load</button>` : ''}
        </span></div>`;
    }).join('');
    return `
      <div class="panel">
        <h3>Save slots</h3>
        ${slots}
        <br>
        <button class="btn secondary" id="s-export">Export save to file</button>
        <button class="btn secondary" id="s-import">Import save from file</button>
        <input type="file" id="s-file" accept="application/json" style="display:none">
        <button class="btn danger" id="s-new" style="margin-left:0.5rem;">New game</button>
        <p class="muted" style="color:var(--muted);font-size:0.8rem;margin-top:0.6rem;">Autosave runs every few game days. Saving never silently overwrites: loading a slot asks for confirmation. Save version ${DT.SAVE_VERSION} with checksum integrity checks; older saves are migrated when possible.</p>
      </div>
      <div class="panel">
        <h3>Company</h3>
        <div class="row"><span>Name</span><strong>${esc(s.meta.companyName)}</strong></div>
        <div class="row"><span>Founded</span><strong>${s.meta.created ? new Date(s.meta.created).toLocaleDateString() : '—'}</strong></div>
        <div class="row"><span>Days simulated</span><strong>${s.time.dayCounter}</strong></div>
        <div class="row"><span>Game speed</span><strong>${s.time.paused ? 'Paused' : ['1×', '2×', '3×'][s.time.speed - 1]}</strong></div>
      </div>`;
  },
  bind(s) {
    pageEl().addEventListener('click', e => {
      const save = e.target.closest('button[data-save]');
      const load = e.target.closest('button[data-load]');
      if (save) { DT.saveTo(save.dataset.save); toast('Saved to ' + (save.dataset.save === DT.AUTOSAVE_SLOT ? 'autosave' : 'slot ' + save.dataset.save.slice(-1)), 'good'); renderPage(true); }
      if (load) {
        const slot = load.dataset.load;
        openModal(`<h3>Load save?</h3><p style="font-size:0.9rem;color:var(--muted);">This replaces your current game in memory (the slot itself is untouched). Continue?</p>
          <button class="btn" id="ld-yes">Load</button> <button class="btn secondary" onclick="DT.ui.closeModal()">Cancel</button>`);
        $('#ld-yes').onclick = () => {
          const res = DT.loadFrom(slot);
          if (res.error) { toast(res.error, 'bad'); closeModal(); return; }
          DT.state = res.state; closeModal(); renderTopbar(); renderPage(true); toast('Save loaded', 'good');
        };
      }
    });
    $('#s-export').onclick = () => DT.exportSave();
    $('#s-import').onclick = () => $('#s-file').click();
    $('#s-file').addEventListener('change', e => {
      const f = e.target.files[0];
      if (!f) return;
      DT.importSave(f, res => {
        if (res.error) { toast(res.error, 'bad'); return; }
        DT.state = res.state;
        toast('Save imported', 'good');
        renderTopbar(); renderPage(true);
      });
    });
    $('#s-new').onclick = () => DT.ui.newGameModal();
  }
};

PAGES.help = {
  title: 'How to Play',
  hint: 'The whole game in one page — what to do, in what order, and why.',
  render() {
    return `
      <div class="panel">
        <h3>🎯 Goal</h3>
        <p class="muted" style="color:var(--muted);font-size:0.88rem;">
          You run a small technology company with $5M and a home office in North America.
          Design devices, develop your own chips and operating systems, manufacture them, and grow
          into a global corporation — while four AI rivals compete for the same customers.
          The game runs in real time: use the ⏸ / ▶ / ⏩ / ⏭ buttons in the top bar to pause or speed it up.
        </p>
      </div>
      <div class="panel">
        <h3>🧭 Your first hour — step by step</h3>
        <div class="row"><span><strong>1.</strong> 👥 <strong>Employees</strong> — hire a couple of Engineers, a Researcher and a Designer. Staff drive all progress.</span></div>
        <div class="row"><span><strong>2.</strong> ✏️ <strong>Design Studio</strong> — design a smartphone: pick a supplier chip, cheap parts, set a price near the shown fair value. Budget $800K.</span></div>
        <div class="row"><span><strong>3.</strong> 🏭 <strong>Factories</strong> — build a factory (Asia is cheapest), then set a production line for your finished product.</span></div>
        <div class="row"><span><strong>4.</strong> 📦 <strong>Products</strong> — once inventory builds up, press <strong>🚀 Launch</strong>. Sales start immediately.</span></div>
        <div class="row"><span><strong>5.</strong> 📣 <strong>Marketing</strong> — run a Social Media campaign for your product to raise awareness and demand.</span></div>
        <div class="row"><span><strong>6.</strong> 🔬 <strong>Research + Chip Lab + OS Lab</strong> — reinvest profits into better parts, your own processor and an OS. Then design a <strong>generation 2</strong> that beats your first device.</span></div>
        <div class="row"><span><strong>7.</strong> 🌍 <strong>World</strong> — open offices and distribution centers abroad to multiply sales.</span></div>
      </div>
      <div class="panel">
        <h3>💵 How the economy works</h3>
        <div class="row"><span><strong>Quality</strong> comes from your parts, chip, OS and build — it sets the fair price customers accept.</span></div>
        <div class="row"><span><strong>Demand</strong> grows with quality, awareness (marketing) and a fair price; it falls if you overprice or run out of stock.</span></div>
        <div class="row"><span><strong>Production</strong> converts cash + components into inventory. Lines faster than demand just turn cash into stockpiles — match them.</span></div>
        <div class="row"><span><strong>Costs</strong> hit monthly: payroll, factory upkeep, campaign days, loan interest. Taxes are charged once a year on profit.</span></div>
        <div class="row"><span><strong>Valuation</strong> follows cash, inventory, revenue, brand and debt — loans beyond your credit limit are refused.</span></div>
      </div>
      <div class="panel">
        <h3>💡 Tips</h3>
        <div class="row"><span>⏸ Pause is a real pause — nothing in the world moves while it's on.</span></div>
        <div class="row"><span>💾 The game autosaves; use Settings for manual slots and export/import backups.</span></div>
        <div class="row"><span>⭐ Watch product ratings: prices above fair value slowly hurt them.</span></div>
        <div class="row"><span>🛒 Check the Market page often — rivals launch new products and price cuts.</span></div>
        <div class="row"><span>⚠️ Events (shortages, recessions, hype cycles) change the market temporarily — plan around them.</span></div>
      </div>`;
  }
};

/* ---------- navigation + boot ---------- */

DT.NAV = [
  ['dashboard', '📊', 'Dashboard'], ['products', '📦', 'Products'], ['finance', '💰', 'Finance'],
  ['design', '✏️', 'Design Studio'], ['chips', '🧮', 'Chip Lab'], ['os', '💾', 'OS Lab'],
  ['research', '🔬', 'Research'], ['factories', '🏭', 'Factories'], ['employees', '👥', 'Employees'],
  ['marketing', '📣', 'Marketing'], ['market', '🛒', 'Market'], ['world', '🌍', 'World'], ['settings', '⚙️', 'Settings'],
  ['help', '❓', 'How to Play']
];

DT.ui.closeModal = closeModal;

DT.ui.newGameModal = function () {
  openModal(`<h3>Found your company</h3>
    <p style="font-size:0.9rem;color:var(--muted);margin-bottom:0.8rem;">You start with $2,000,000, a home office in North America and a small market to conquer. Competitors are already selling.</p>
    <label class="field"><span>Company name</span><input id="ng-name" value="Nova Devices" maxlength="30"></label>
    <p style="font-size:0.85rem;color:var(--muted);">Starting a new game replaces the game in progress (existing save slots are kept).</p>
    <button class="btn" id="ng-go">Start company</button>
    ${DT.state && DT.state.meta.started ? `<button class="btn secondary" onclick="DT.ui.closeModal()">Cancel</button>` : ''}`);
  $('#ng-go').onclick = () => {
    const name = $('#ng-name').value.trim() || 'Nova Devices';
    DT.state = DT.engine.newGame(name);
    DT.saveTo(DT.AUTOSAVE_SLOT);
    closeModal();
    buildNav();
    renderTopbar();
    renderPage(true);
    toast('Welcome to ' + name + '!', 'good');
  };
};

function buildNav() {
  const sb = $('#sidebar');
  sb.querySelectorAll('button[data-page]').forEach(b => b.remove());
  DT.NAV.forEach(([id, icon, label]) => {
    const b = document.createElement('button');
    b.dataset.page = id;
    b.innerHTML = `${icon} ${label}`;
    b.addEventListener('click', () => setPage(id, true));
    sb.appendChild(b);
  });
}

function boot() {
  buildNav();
  document.querySelectorAll('.speed button').forEach(b => {
    b.addEventListener('click', () => {
      const s = DT.state;
      if (!s || !s.meta.started) return;
      const sp = Number(b.dataset.speed);
      if (sp === 0) s.time.paused = true;
      else { s.time.paused = false; s.time.speed = sp; }
      renderTopbar();
    });
  });
  const res = DT.loadFrom(DT.AUTOSAVE_SLOT);
  if (res.state && res.state.meta.started) {
    DT.state = res.state;
    renderTopbar();
    setPage('dashboard', true);
    toast('Welcome back — autosave loaded', 'good');
  } else {
    DT.state = DT.freshState();
    DT.state.meta.started = false;
    renderTopbar();
    setPage('dashboard', true);
    DT.ui.newGameModal();
  }
  requestAnimationFrame(loop);
}

boot();
