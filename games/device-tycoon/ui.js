/* Device Tycoon — UI layer: sidebar pages, forms, charts, toasts. */
'use strict';
var UI = {};
UI.page = 'dashboard';
UI.draft = {};           // design studio draft
UI.chipDraft = {};       // chip lab draft
UI.osDraft = {};         // os lab draft
UI.acc = 0;
UI.EDIT_PAGES = ['design','chip','os','settings'];

UI.esc = function (s) { return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); };
UI.e = function (id) { return document.getElementById(id); };
UI.toast = function (msg, cls) { ENGINE.toast(msg, cls); };

UI.pages = [
  ['dashboard','📊 Dashboard'],['products','📦 Products'],['finance','💰 Finance'],
  ['design','🎨 Design Studio'],['chip','🔬 Chip Lab'],['os','🖥️ OS Lab'],
  ['research','🧪 Research'],['factories','🏭 Factories'],['employees','👥 Employees'],
  ['marketing','📣 Marketing'],['market','🌐 Market'],['world','🌍 World'],['settings','⚙️ Settings']
];

/* ---------------- boot ---------------- */
UI.boot = function () {
  var loaded = SAVE.load('auto');
  if (!loaded) {
    for (var i = 1; i <= 3 && !loaded; i++) loaded = SAVE.load('slot' + i);
  }
  UI.e('boot').classList.add('hidden');
  if (loaded) { UI.start(); }
  else {
    UI.e('newco').classList.remove('hidden');
    UI.e('co-start').onclick = function () {
      var name = UI.e('co-name').value.trim() || 'My Company';
      ENGINE.newGame(name);
      UI.e('newco').classList.add('hidden');
      UI.start();
    };
  }
};

UI.start = function () {
  UI.e('app').classList.remove('hidden');
  UI.e('sb-name').textContent = S.company;
  var nav = UI.e('nav');
  nav.innerHTML = '';
  UI.pages.forEach(function (p) {
    var b = document.createElement('button');
    b.textContent = p[1]; b.dataset.page = p[0];
    if (p[0] === UI.page) b.className = 'on';
    b.onclick = function () { UI.go(p[0]); };
    nav.appendChild(b);
  });
  document.querySelector('.speed').addEventListener('click', function (ev) {
    var b = ev.target.closest('button'); if (!b) return;
    S.speed = parseInt(b.dataset.speed, 10);
    document.querySelectorAll('.speed button').forEach(function (x) { x.className = ''; });
    b.className = 'on';
  });
  setInterval(UI.loop, 100);
  UI.go(UI.page);
};

UI.loop = function () {
  if (!S) return;
  if (S.speed > 0) {
    UI.acc += S.speed * 0.2;
    var n = 0;
    while (UI.acc >= 1 && n < 10) { UI.acc -= 1; ENGINE.day(); n++; }
    if (n > 0) { UI.topbar(); if (UI.EDIT_PAGES.indexOf(UI.page) < 0) UI.render(); }
  } else UI.topbar();
};

UI.go = function (p) { UI.page = p; UI.render(); };

UI.topbar = function () {
  if (!S) return;
  UI.e('tb-date').innerHTML = '📅 <b>' + ENGINE.dateStr() + '</b>' + (S.speed === 0 ? ' <span class="neg">PAUSED</span>' : '');
  UI.e('tb-cash').textContent = ENGINE.fmt(S.cash);
  UI.e('tb-val').textContent = ENGINE.fmt(S.valuation || 0);
  UI.e('tb-rep').textContent = Math.round(S.reputation);
};

UI.render = function () {
  UI.topbar();
  document.querySelectorAll('#nav button').forEach(function (b) { b.className = b.dataset.page === UI.page ? 'on' : ''; });
  var fn = UI['page_' + UI.page];
  UI.e('page').innerHTML = fn ? fn() : '';
  if (UI['bind_' + UI.page]) UI['bind_' + UI.page]();
  var fns = UI.charts || []; UI.charts = [];
  UI.charts = fns;
};

UI.card = function (k, v, sub) {
  return '<div class="card"><div class="k">' + k + '</div><div class="v">' + v + '</div>' + (sub ? '<div class="sub">' + sub + '</div>' : '') + '</div>';
};
UI.bar = function (pct) { return '<div class="bar"><i style="width:' + Math.max(0, Math.min(100, pct)) + '%"></i></div>'; };
UI.chartPush = function (id, series, colors) { UI.charts.push([id, series, colors]); };
UI.drawCharts = function () {
  (UI.charts || []).forEach(function (c) {
    var cv = UI.e(c[0]); if (!cv) return;
    var ctx = cv.getContext('2d'); var w = cv.width = cv.offsetWidth * 2; var h = cv.height = 360;
    ctx.scale(1, 1);
    var all = []; c[1].forEach(function (s) { all = all.concat(s.data); });
    if (!all.length) return;
    var max = Math.max.apply(null, all), min = Math.min(0, Math.min.apply(null, all));
    c[1].forEach(function (s, si) {
      ctx.beginPath(); ctx.strokeStyle = c[2][si]; ctx.lineWidth = 3;
      s.data.forEach(function (v, i) {
        var x = 20 + (w - 40) * (s.data.length === 1 ? 0 : i / (s.data.length - 1));
        var y = h - 20 - (h - 40) * ((v - min) / ((max - min) || 1));
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      });
      ctx.stroke();
    });
  });
};
setTimeout(function () {
  var obs = new MutationObserver(function () { UI.drawCharts(); });
  obs.observe(document.getElementById('page'), { childList: true, subtree: true });
}, 0);

/* ---------------- DASHBOARD ---------------- */
UI.page_dashboard = function () {
  var rep = S.reports[0] || { revenue: 0, costs: 0, profit: 0 };
  var active = S.projects.map(function (p) {
    var name = p.kind === 'device' ? p.meta.name : (p.kind === 'chip' ? p.chip.name : p.os.name);
    return '<div class="card">' + UI.card(name, Math.round(p.progress * 100) + '%', p.kind + ' project') + '</div>';
  }).join('');
  var res = S.researchActive.map(function (ra) {
    var t = DATA.techs.find(function (x) { return x.id === ra.id; });
    return '<div class="card">' + UI.card(t.name, Math.round(ra.progress / t.rp * 100) + '%', 'research') + '</div>';
  }).join('');
  var evs = S.effects.map(function (e) {
    return '<div class="card">' + UI.card(e.name, e.daysLeft + ' days', (e.mods.demand ? 'demand ×' + e.mods.demand : '') + (e.mods.cost ? ' costs ×' + e.mods.cost : '')) + '</div>';
  }).join('');
  var log = S.log.slice(0, 12).map(function (l) { return '<tr><td style="white-space:nowrap;color:var(--muted)">' + l.d + '</td><td>' + UI.esc(l.text) + '</td></tr>'; }).join('');
  var rev = S.reports.slice(0, 12).reverse();
  return '<h1>Dashboard</h1>'
    + '<div class="cards">' + UI.card('Cash', ENGINE.fmt(S.cash)) + UI.card('Valuation', ENGINE.fmt(S.valuation || 0))
    + UI.card('Revenue (last month)', ENGINE.fmt(rep.revenue)) + UI.card('Profit (last month)', '<span class="' + (rep.profit >= 0 ? 'pos' : 'neg') + '">' + ENGINE.fmt(rep.profit) + '</span>')
    + UI.card('Reputation', Math.round(S.reputation) + '/100') + UI.card('Team satisfaction', Math.round(S.satisfaction) + '/100') + '</div>'
    + '<h2>Monthly revenue and profit</h2><canvas id="chart-fin" class="chart"></canvas>'
    + '<div class="cols"><div><h2>Active projects</h2>' + (active || '<p class="muted">No active projects.</p>') + '<h2>Research</h2>' + (res || '<p class="muted">No active research.</p>') + '</div>'
    + '<div><h2>Market events</h2>' + (evs || '<p class="muted">No active events.</p>') + '<h2>Activity</h2><table>' + log + '</table></div></div>';
};
UI.bind_dashboard = function () {
  var rev = S.reports.slice(0, 12).reverse();
  UI.chartPush('chart-fin', [
    { data: rev.map(function (r) { return r.revenue; }) },
    { data: rev.map(function (r) { return r.profit; }) }
  ], ['#5c7cff', '#8ef0a4']);
};

/* ---------------- PRODUCTS ---------------- */
UI.page_products = function () {
  if (!S.products.length) return '<h1>Products</h1><p class="muted">No products yet. Design your first device in the Design Studio.</p>';
  var rows = S.products.map(function (p) {
    return '<tr><td><b>' + UI.esc(p.name) + '</b> <span class="pill">' + p.model + ' · gen ' + p.gen + '</span><br><span class="muted">' + p.cat + ' · ' + p.segment + ' · released ' + p.released + '</span></td>'
      + '<td>' + p.inventory.toLocaleString() + '</td><td><input type="number" data-price="' + p.id + '" value="' + p.price + '" style="width:90px"></td>'
      + '<td>' + p.rating.toFixed(1) + ' ★</td><td>' + p.sold.toLocaleString() + '</td><td>' + ENGINE.fmt(p.revenue) + '</td>'
      + '<td>' + (p.discontinued ? '<span class="muted">Discontinued</span>' : '<button class="btn sm danger" data-disc="' + p.id + '">Discontinue</button>') + '</td></tr>';
  }).join('');
  return '<h1>Products</h1><table><tr><th>Product</th><th>Inventory</th><th>Price</th><th>Rating</th><th>Lifetime sales</th><th>Revenue</th><th></th></tr>' + rows + '</table>';
};
UI.bind_products = function () {
  UI.e('page').querySelectorAll('[data-price]').forEach(function (inp) {
    inp.onchange = function () {
      var p = S.products.find(function (x) { return x.id === inp.dataset.price; });
      p.price = Math.max(1, Math.round(parseFloat(inp.value) || p.price));
      UI.render();
    };
  });
  UI.e('page').querySelectorAll('[data-disc]').forEach(function (b) {
    b.onclick = function () {
      var p = S.products.find(function (x) { return x.id === b.dataset.disc; });
      p.discontinued = true;
      ENGINE.logIt('Discontinued ' + p.name + '.');
      UI.render();
    };
  });
};

/* ---------------- DESIGN STUDIO ---------------- */
UI.catById = function (id) { return DATA.categories.find(function (c) { return c.id === id; }); };
UI.optGrid = function (list, slot, draft) {
  return '<div class="grid3">' + list.map(function (o) {
    var ok = !o.needs || S.techs.indexOf(o.needs) >= 0;
    var sel = draft[slot] === o.id;
    return '<div class="opt ' + (sel ? 'on' : '') + ' ' + (ok ? '' : 'locked') + '" data-slot="' + slot + '" data-opt="' + o.id + '">'
      + '<h3>' + o.name + '</h3><p>' + ENGINE.fmt(o.cost || 0) + (o.perf !== undefined ? ' · perf ' + o.perf : '') + (o.appeal !== undefined ? ' · appeal +' + o.appeal : '') + (ok ? '' : ' · 🔒 needs research') + '</p></div>';
  }).join('') + '</div>';
};
UI.page_design = function () {
  var d = UI.draft;
  if (!d.cat) { d.cat = 'smartphone'; }
  var catSel = '<div class="grid3">' + DATA.categories.map(function (c) {
    return '<div class="opt ' + (d.cat === c.id ? 'on' : '') + '" data-cat="' + c.id + '"><h3>' + c.icon + ' ' + c.name + '</h3><p>base cost ' + ENGINE.fmt(c.baseCost) + '</p></div>';
  }).join('') + '</div>';
  var specs = '<h2>Hardware</h2>'
    + '<h3>Processor</h3>' + UI.cpuGrid(d)
    + '<h3>Memory</h3>' + UI.optGrid(DATA.ram, 'ram', d)
    + '<h3>Storage</h3>' + UI.optGrid(DATA.storage, 'storage', d)
    + '<h3>Display</h3>' + UI.optGrid(DATA.display, 'display', d)
    + '<h3>Battery</h3>' + UI.optGrid(DATA.battery, 'battery', d)
    + '<h3>Camera</h3>' + UI.optGrid(DATA.camera, 'camera', d)
    + '<h3>Connectivity</h3>' + UI.optGrid(DATA.connectivity, 'connectivity', d)
    + '<h3>Cooling</h3>' + UI.optGrid(DATA.cooling, 'cooling', d)
    + '<h3>Materials</h3>' + UI.optGrid(DATA.material, 'material', d)
    + '<h3>Build quality</h3><select id="ds-build">' + [0, 0.5, 1, 1.5, 2].map(function (v) {
        return '<option value="' + v + '"' + (d.build === v ? ' selected' : '') + '>' + ['Standard','Reinforced','Premium','Flagship','Exotic'][v * 2] + '</option>';
      }).join('') + '</select>'
    + '<h3>Target segment</h3><select id="ds-seg">' + DATA.segments.map(function (s) {
        return '<option value="' + s.id + '"' + (d.segment === s.id ? ' selected' : '') + '>' + s.name + '</option>';
      }).join('') + '</select>';
  if (!d.name) { d.name = ''; d.model = ''; d.gen = 1; d.price = 0; d.budget = 0; }
  var preview = UI.designPreview(d);
  return '<h1>Design Studio</h1><div class="cols"><div>' + catSel + specs + '</div><div>'
    + '<h2>Design</h2>'
    + '<label>Product name</label><input id="ds-name" value="' + UI.esc(d.name) + '" maxlength="24">'
    + '<label>Model name</label><input id="ds-model" value="' + UI.esc(d.model) + '" maxlength="16">'
    + '<label>Generation</label><input id="ds-gen" type="number" min="1" value="' + d.gen + '" style="width:90px">'
    + '<label>Retail price ($)</label><input id="ds-price" type="number" min="1" value="' + d.price + '" style="width:130px">'
    + '<label>Development budget ($)</label><input id="ds-budget" type="number" min="1000" value="' + d.budget + '" style="width:130px">'
    + preview
    + '<p><button class="btn accent" id="ds-go">Start development</button></p>'
    + '</div></div>';
};
UI.cpuGrid = function (d) {
  var opts = DATA.cpu.slice();
  S.chips.forEach(function (c) { opts.push({ id: 'custom:' + c.id, name: '★ ' + c.name + ' (custom)', perf: c.perf, cost: c.unitCost }); });
  return '<div class="grid3">' + opts.map(function (o) {
    var ok = o.id.slice(0, 7) === 'custom:' || !o.needs || S.techs.indexOf(o.needs) >= 0;
    return '<div class="opt ' + (d.cpu === o.id ? 'on' : '') + ' ' + (ok ? '' : 'locked') + '" data-slot="cpu" data-opt="' + o.id + '"><h3>' + o.name + '</h3><p>' + ENGINE.fmt(o.cost) + ' · perf ' + o.perf + '</p></div>';
  }).join('') + '</div>';
};
UI.designPreview = function (d) {
  if (!d.cpu || !d.ram) return '<p class="muted">Pick components to see the specification preview.</p>';
  var spec = UI.draftSpec(d);
  var cost = ENGINE.specCost(spec, d.cat);
  var perf = ENGINE.specPerf(spec, d.cat);
  var appeal = ENGINE.specAppeal(spec, d.cat);
  var margin = d.price ? Math.round((d.price - cost) / d.price * 100) : 0;
  return '<h2>Specification preview</h2><div class="cards">'
    + UI.card('Performance', perf) + UI.card('Appeal', appeal) + UI.card('Unit cost', ENGINE.fmt(cost))
    + UI.card('Margin', margin + '%', 'at ' + ENGINE.fmt(d.price)) + '</div>'
    + '<p class="muted">Quality ' + ENGINE.specQuality(spec).toFixed(2) + ' · complexity ×' + ENGINE.deviceComplexity(spec, d.cat).toFixed(2) + '</p>';
};
UI.draftSpec = function (d) {
  return { cpu: d.cpu, ram: d.ram, storage: d.storage, display: d.display, battery: d.battery,
           camera: d.camera, connectivity: d.connectivity, cooling: d.cooling, material: d.material,
           build: parseFloat(d.build) || 0, segment: d.segment, design: 5 };
};
UI.bind_design = function () {
  var d = UI.draft;
  UI.e('page').querySelectorAll('[data-cat]').forEach(function (el) {
    el.onclick = function () { d.cat = el.dataset.cat; d.cpu = d.ram = null; UI.render(); };
  });
  UI.e('page').querySelectorAll('[data-slot]').forEach(function (el) {
    el.onclick = function () {
      if (el.className.indexOf('locked') >= 0) return;
      d[el.dataset.slot] = el.dataset.opt; UI.render();
    };
  });
  ['name','model','gen','price','budget'].forEach(function (k) {
    var el = UI.e('ds-' + k); if (!el) return;
    el.onchange = function () {
      d[k] = (k === 'name' || k === 'model') ? el.value : (parseFloat(el.value) || 0);
    };
  });
  var b = UI.e('ds-build'); b.onchange = function () { d.build = parseFloat(b.value); UI.render(); };
  var sg = UI.e('ds-seg'); sg.onchange = function () { d.segment = sg.value; UI.render(); };
  UI.e('ds-go').onclick = function () {
    if (!d.name || !d.cpu || !d.ram || !d.storage || !d.display || !d.battery || !d.camera || !d.connectivity || !d.cooling || !d.material) { UI.toast('Complete the name and all component choices first.', 'bad'); return; }
    var budget = Math.max(1000, d.budget || 0);
    var pr = ENGINE.startDeviceProject(UI.draftSpec(d), d.cat, { name: d.name, model: d.model || 'X1', gen: d.gen || 1, price: d.price || 400 }, budget);
    if (!pr) { UI.toast('Not enough cash for that budget.', 'bad'); return; }
    UI.draft = { cat: d.cat };
    UI.render();
  };
};

/* ---------------- CHIP LAB ---------------- */
UI.page_chip = function () {
  var d = UI.chipDraft;
  if (!d.name) { d.name = ''; d.arch = 'balanced'; d.cores = 4; d.clock = 2.0; d.gpu = false; }
  var arches = [['efficient','Efficient',0.2],['balanced','Balanced',0.1],['performance','Performance',0]];
  var preview = '';
  if (d.name) {
    var c = UI.chipSpec(d);
    preview = '<h2>Preview</h2><div class="cards">' + UI.card('Performance', ENGINE.chipPerf(c)) + UI.card('Efficiency', ENGINE.chipEff(c))
      + UI.card('Mask + dev cost', ENGINE.fmt(ENGINE.chipDevCost(c))) + UI.card('Heat', ENGINE.chipHeat(c)) + '</div>'
      + '<p class="muted">Unit cost once produced: ' + ENGINE.fmt(Math.round(ENGINE.chipCost(c) * 0.35)) + '</p>';
  }
  var list = S.chips.map(function (c) {
    return '<tr><td><b>' + UI.esc(c.name) + '</b></td><td>' + c.cores + ' cores</td><td>' + c.clock + ' GHz</td><td>perf ' + c.perf + '</td><td>eff ' + c.eff + '</td><td>' + ENGINE.fmt(c.unitCost) + '/unit</td></tr>';
  }).join('');
  return '<h1>Chip Lab</h1><div class="cols"><div>'
    + '<label>Chip name</label><input id="cl-name" value="' + UI.esc(d.name) + '" maxlength="20">'
    + '<label>Architecture focus</label><select id="cl-arch">' + arches.map(function (a) { return '<option value="' + a[0] + '"' + (d.arch === a[0] ? ' selected' : '') + '>' + a[1] + '</option>'; }).join('') + '</select>'
    + '<label>Cores (1–16)</label><input id="cl-cores" type="number" min="1" max="16" value="' + d.cores + '" style="width:90px">'
    + '<label>Clock (GHz)</label><input id="cl-clock" type="number" min="0.5" max="5" step="0.1" value="' + d.clock + '" style="width:90px">'
    + '<label>Integrated GPU</label><select id="cl-gpu"><option value="no"' + (!d.gpu ? ' selected' : '') + '>No</option><option value="yes"' + (d.gpu ? ' selected' : '') + '>Yes</option></select>'
    + '<p class="muted">Best available node: ' + UI.bestNode() + '</p>'
    + '<p><button class="btn accent" id="cl-go">Start chip project</button></p>' + preview
    + '</div><div><h2>Your processors</h2>' + (S.chips.length ? '<table><tr><th>Chip</th><th>Cores</th><th>Clock</th><th></th><th></th><th></th></tr>' + list + '</table>' : '<p class="muted">No custom chips yet. Custom chips appear as processor options in the Design Studio.</p>') + '</div></div>';
};
UI.bestNode = function () {
  var names = { node65:'65 nm', node28:'28 nm', node14:'14 nm', node7:'7 nm', node5:'5 nm', node3:'3 nm' };
  var best = 'none researched';
  ['node65','node28','node14','node7','node5','node3'].forEach(function (n) { if (S.techs.indexOf(n) >= 0) best = names[n]; });
  return best;
};
UI.chipSpec = function (d) {
  var archBonus = { efficient: 0.2, balanced: 0.1, performance: 0 }[d.arch] || 0;
  return { name: d.name, arch: d.arch, archBonus: archBonus, cores: Math.max(1, Math.min(16, d.cores || 4)), clock: Math.max(0.5, Math.min(5, d.clock || 2)), gpu: !!d.gpu };
};
UI.bind_chip = function () {
  var d = UI.chipDraft;
  ['name','cores','clock'].forEach(function (k) {
    var el = UI.e('cl-' + k); el.onchange = function () { d[k] = (k === 'name') ? el.value : parseFloat(el.value); };
  });
  UI.e('cl-arch').onchange = function () { d.arch = UI.e('cl-arch').value; };
  UI.e('cl-gpu').onchange = function () { d.gpu = UI.e('cl-gpu').value === 'yes'; };
  UI.e('cl-go').onclick = function () {
    if (!d.name) { UI.toast('Name your chip first.', 'bad'); return; }
    var c = UI.chipSpec(d);
    var cost = ENGINE.chipDevCost(c);
    if (!ENGINE.startChipProject(c, cost)) { UI.toast('Not enough cash (' + ENGINE.fmt(cost) + ' needed).', 'bad'); return; }
    UI.chipDraft = {};
    UI.render();
  };
};

/* ---------------- OS LAB ---------------- */
UI.page_os = function () {
  var d = UI.osDraft;
  if (!d.name) { d.name = ''; d.ui = 50; d.perf = 50; d.security = 40; d.features = 40; }
  var sl = function (id, label, val) { return '<label>' + label + ' (' + val + ')</label><input id="' + id + '" type="range" min="0" max="100" value="' + val + '" style="width:100%">'; };
  var list = S.os.map(function (o) {
    return '<tr><td><b>' + UI.esc(o.name) + '</b> ' + o.version + '</td><td>quality ' + o.quality + '</td><td>' + o.bugs + ' open bugs</td><td><button class="btn sm" data-osupd="' + o.id + '">Ship update ($40K)</button></td></tr>';
  }).join('');
  var devCost = 120000;
  return '<h1>OS Lab</h1><div class="cols"><div>'
    + '<label>OS name</label><input id="os-name" value="' + UI.esc(d.name) + '" maxlength="20">'
    + sl('os-ui', 'User interface', d.ui) + sl('os-perf', 'Performance', d.perf) + sl('os-sec', 'Security', d.security) + sl('os-feat', 'Features', d.features)
    + '<p class="muted">Development cost: ' + ENGINE.fmt(devCost) + ' · quality feeds every device using this OS. Higher sliders need bigger software teams to finish quickly.</p>'
    + '<p><button class="btn accent" id="os-go">Start OS project</button></p>'
    + '</div><div><h2>Your operating systems</h2>' + (S.os.length ? '<table>' + list + '</table>' : '<p class="muted">No OS yet. Devices without a custom OS rely on generic software and lose appeal.</p>') + '</div></div>';
};
UI.bind_os = function () {
  var d = UI.osDraft;
  ['ui','perf','security','features'].forEach(function (k) {
    var el = UI.e('os-' + k);
    el.oninput = function () { d[k] = parseInt(el.value, 10); el.previousElementSibling.textContent = el.previousElementSibling.textContent.replace(/\(\d+\)/, '(' + el.value + ')'); };
  });
  UI.e('os-name').onchange = function () { d.name = UI.e('os-name').value; };
  UI.e('os-go').onclick = function () {
    if (!d.name) { UI.toast('Name your OS first.', 'bad'); return; }
    if (!ENGINE.startOsProject({ name: d.name, ui: d.ui, perf: d.perf, security: d.security, features: d.features }, 120000)) { UI.toast('Not enough cash.', 'bad'); return; }
    UI.osDraft = {}; UI.render();
  };
  UI.e('page').querySelectorAll('[data-osupd]').forEach(function (b) {
    b.onclick = function () { ENGINE.osUpdate(b.dataset.osupd); UI.render(); };
  });
};

/* ---------------- RESEARCH ---------------- */
UI.page_research = function () {
  var cats = {};
  DATA.techs.forEach(function (t) { (cats[t.cat] = cats[t.cat] || []).push(t); });
  var html = '<h1>Research</h1><p class="muted">Research points: <b>' + Math.floor(S.rp) + '</b> · gain ' + ENGINE.rpGain().toFixed(1) + '/day from ' + S.employees.researcher + ' researchers</p>';
  Object.keys(cats).forEach(function (cat) {
    html += '<h2>' + cat + '</h2><div class="grid3">';
    cats[cat].forEach(function (t) {
      var done = S.techs.indexOf(t.id) >= 0;
      var act = S.researchActive.find(function (x) { return x.id === t.id; });
      var ready = t.req.every(function (r) { return S.techs.indexOf(r) >= 0; });
      if (done) html += '<div class="opt"><h3>✅ ' + t.name + '</h3><p>' + t.desc + '</p></div>';
      else if (act) html += '<div class="opt on"><h3>' + t.name + '</h3><p>' + Math.floor(act.progress) + ' / ' + t.rp + ' RP</p>' + UI.bar(act.progress / t.rp * 100) + '</div>';
      else html += '<div class="opt ' + (ready ? '' : 'locked') + '" data-tech="' + t.id + '"><h3>' + t.name + '</h3><p>' + t.rp + ' RP + ' + ENGINE.fmt(t.cost) + (ready ? '' : ' · 🔒 requires ' + t.req.join(', ')) + '</p></div>';
    });
    html += '</div>';
  });
  return html;
};
UI.bind_research = function () {
  UI.e('page').querySelectorAll('[data-tech]').forEach(function (el) {
    el.onclick = function () {
      var t = DATA.techs.find(function (x) { return x.id === el.dataset.tech; });
      var ready = t.req.every(function (r) { return S.techs.indexOf(r) >= 0; });
      if (!ready) { UI.toast('Prerequisites missing.', 'bad'); return; }
      if (S.rp < t.rp * 0.2) { UI.toast('Need at least ' + Math.round(t.rp * 0.2) + ' RP banked to begin.', 'bad'); return; }
      if (S.cash < t.cost) { UI.toast('Not enough cash (' + ENGINE.fmt(t.cost) + ').', 'bad'); return; }
      if (S.researchActive.some(function (x) { return x.id === t.id; })) return;
      S.researchActive.push({ id: t.id, progress: 0 });
      S.rp -= t.rp * 0.2;
      ENGINE.logIt('Started research: ' + t.name + '.');
      UI.render();
    };
  });
};

/* ---------------- FACTORIES ---------------- */
UI.page_factories = function () {
  var workers = S.employees.worker, totalLines = 0;
  S.factories.forEach(function (f) { totalLines += f.lines; });
  var ratio = totalLines ? Math.min(1, workers / (totalLines * 20)) : 0;
  var cards = S.factories.map(function (f) {
    var r = DATA.regions.find(function (x) { return x.id === f.region; });
    var opts = '<option value="">— idle —</option>' + S.products.filter(function (p) { return !p.discontinued; }).map(function (p) {
      return '<option value="' + p.id + '"' + (f.assign === p.id ? ' selected' : '') + '>' + UI.esc(p.name) + '</option>';
    }).join('');
    return '<div class="card"><h3>' + UI.esc(f.name) + '</h3><p class="muted">' + r.name + ' · ' + f.lines + ' line(s) · capacity ' + ENGINE.factoryCapacity(f) + '/day</p>'
      + '<p class="muted">Quality ' + Math.round(f.quality * 100) + '% · efficiency ' + Math.round(f.efficiency * 100) + '%</p>'
      + '<label>Assigned product</label><select data-assign="' + f.id + '">' + opts + '</select>'
      + '<div class="row" style="margin-top:.6rem"><button class="btn sm" data-fup="' + f.id + '">+1 line ($180K)</button>'
      + '<button class="btn sm" data-fq="' + f.id + '">Quality control ($120K)</button>'
      + '<button class="btn sm" data-fe="' + f.id + '">Efficiency ($80K)</button></div></div>';
  }).join('');
  var regions = DATA.regions.map(function (r) { return '<option value="' + r.id + '">' + r.name + '</option>'; }).join('');
  return '<h1>Factories</h1><p class="muted">Workforce: ' + workers + ' workers for ' + totalLines + ' lines (needs ' + totalLines * 20 + ') — staffing at ' + Math.round(ratio * 100) + '%.</p>'
    + '<div class="cards">' + cards + '</div>'
    + '<h2>Build a new factory</h2><div class="row"><select id="fc-region">' + regions + '</select>'
    + '<select id="fc-lines"><option value="1">1 line ($250K+)</option><option value="2">2 lines</option><option value="3">3 lines</option><option value="5">5 lines</option></select>'
    + '<button class="btn accent" id="fc-go">Build</button></div>';
};
UI.bind_factories = function () {
  UI.e('page').querySelectorAll('[data-assign]').forEach(function (sel) {
    sel.onchange = function () {
      var f = S.factories.find(function (x) { return x.id === sel.dataset.assign; });
      f.assign = sel.value || null;
      UI.render();
    };
  });
  [['data-fup', function (id) { ENGINE.upgradeFactory(id); }], ['data-fq', function (id) { ENGINE.improveFactory(id, 'quality'); }], ['data-fe', function (id) { ENGINE.improveFactory(id, 'efficiency'); }]].forEach(function (pair) {
    UI.e('page').querySelectorAll('[' + pair[0] + ']').forEach(function (b) {
      b.onclick = function () { pair[1](b.getAttribute(pair[0])); UI.render(); };
    });
  });
  UI.e('fc-go').onclick = function () {
    var lines = parseInt(UI.e('fc-lines').value, 10);
    if (!ENGINE.buildFactory(UI.e('fc-region').value, lines)) { UI.toast('Not enough cash.', 'bad'); return; }
    UI.render();
  };
};

/* ---------------- EMPLOYEES ---------------- */
UI.page_employees = function () {
  var rows = DATA.roles.map(function (r) {
    return '<tr><td><b>' + r.name + '</b><br><span class="muted">' + r.desc + '</span></td><td>' + S.employees[r.id] + '</td><td>' + ENGINE.fmt(r.salary * S.salaryMod) + '/mo</td>'
      + '<td><button class="btn sm" data-hire="' + r.id + '">+1</button> <button class="btn sm danger" data-fire="' + r.id + '">−1</button></td></tr>';
  }).join('');
  return '<h1>Employees</h1><p class="muted">Monthly payroll: <b>' + ENGINE.fmt(ENGINE.payroll()) + '</b></p>'
    + '<div class="cards">' + UI.card('Satisfaction', Math.round(S.satisfaction) + '/100') + UI.card('Salary policy', Math.round(S.salaryMod * 100) + '%') + '</div>'
    + '<table><tr><th>Role</th><th>Count</th><th>Salary</th><th></th></tr>' + rows + '</table>'
    + '<div class="row" style="margin-top:1rem"><button class="btn" id="em-train">Company training ($25K, +8 satisfaction)</button>'
    + '<select id="em-sal"><option value="0.8"' + (S.salaryMod === 0.8 ? ' selected' : '') + '>Salaries 80%</option><option value="1"' + (S.salaryMod === 1 ? ' selected' : '') + '>Salaries 100%</option><option value="1.2"' + (S.salaryMod === 1.2 ? ' selected' : '') + '>Salaries 120%</option></select>'
    + '<span class="muted">Lower salaries save money but hurt satisfaction and productivity.</span></div>';
};
UI.bind_employees = function () {
  UI.e('page').querySelectorAll('[data-hire]').forEach(function (b) {
    b.onclick = function () { if (!ENGINE.hire(b.dataset.hire, 1)) UI.toast('Not enough cash for recruiting.', 'bad'); UI.render(); };
  });
  UI.e('page').querySelectorAll('[data-fire]').forEach(function (b) {
    b.onclick = function () { ENGINE.fire(b.dataset.fire, 1); UI.render(); };
  });
  UI.e('em-train').onclick = function () { if (!ENGINE.train()) UI.toast('Not enough cash.', 'bad'); UI.render(); };
  UI.e('em-sal').onchange = function () { S.salaryMod = parseFloat(UI.e('em-sal').value); UI.render(); };
};

/* ---------------- MARKETING ---------------- */
UI.page_marketing = function () {
  var d = UI.mkDraft || (UI.mkDraft = { name: '', type: 'social', budget: 50000, days: 30, product: '' });
  var prods = '<option value="">— brand campaign —</option>' + S.products.filter(function (p) { return !p.discontinued; }).map(function (p) {
    return '<option value="' + p.id + '"' + (d.product === p.id ? ' selected' : '') + '>' + UI.esc(p.name) + '</option>'; }).join('');
  var types = [['social','Social media campaign'],['launch','Product launch event'],['brand','Brand promotion'],['sponsor','Sponsorship'],['regional','Regional advertising'],['retail','Retail partnership']];
  var active = S.campaigns.map(function (c) {
    var p = c.productId ? S.products.find(function (x) { return x.id === c.productId; }) : null;
    return '<tr><td><b>' + UI.esc(c.name) + '</b></td><td>' + c.type + '</td><td>' + (p ? UI.esc(p.name) : 'Brand') + '</td><td>' + ENGINE.fmt(c.budget) + '</td><td>' + c.daysLeft + ' days left</td></tr>';
  }).join('');
  return '<h1>Marketing</h1><div class="cols"><div>'
    + '<label>Campaign name</label><input id="mk-name" value="' + UI.esc(d.name) + '" maxlength="24">'
    + '<label>Type</label><select id="mk-type">' + types.map(function (t) { return '<option value="' + t[0] + '"' + (d.type === t[0] ? ' selected' : '') + '>' + t[1] + '</option>'; }).join('') + '</select>'
    + '<label>Target product (optional)</label><select id="mk-product">' + prods + '</select>'
    + '<label>Budget ($)</label><input id="mk-budget" type="number" min="5000" value="' + d.budget + '" style="width:130px">'
    + '<label>Duration (days)</label><input id="mk-days" type="number" min="7" value="' + d.days + '" style="width:90px">'
    + '<p><button class="btn accent" id="mk-go">Launch campaign</button></p>'
    + '<p class="muted">Campaigns raise awareness and demand — they never guarantee sales. Spending is deducted as the campaign runs.</p>'
    + '</div><div><h2>Active campaigns</h2>' + (S.campaigns.length ? '<table>' + active + '</table>' : '<p class="muted">No active campaigns.</p>') + '</div></div>';
};
UI.bind_marketing = function () {
  var d = UI.mkDraft;
  UI.e('mk-name').onchange = function () { d.name = UI.e('mk-name').value; };
  UI.e('mk-type').onchange = function () { d.type = UI.e('mk-type').value; };
  UI.e('mk-product').onchange = function () { d.product = UI.e('mk-product').value; };
  UI.e('mk-budget').onchange = function () { d.budget = parseFloat(UI.e('mk-budget').value) || 5000; };
  UI.e('mk-days').onchange = function () { d.days = Math.max(7, parseInt(UI.e('mk-days').value, 10) || 30); };
  UI.e('mk-go').onclick = function () {
    if (!d.name) { UI.toast('Name the campaign.', 'bad'); return; }
    if (S.cash < d.budget) { UI.toast('Not enough cash.', 'bad'); return; }
    S.campaigns.push({ id: ENGINE.uid('mk'), name: d.name, type: d.type, budget: d.budget, days: d.days, daysLeft: d.days, productId: d.product || null });
    ENGINE.logIt('Launched campaign "' + d.name + '" (' + ENGINE.fmt(d.budget) + ').');
    UI.mkDraft = { name: '', type: 'social', budget: 50000, days: 30, product: '' };
    UI.render();
  };
};

/* ---------------- MARKET ---------------- */
UI.page_market = function () {
  var comps = S.competitors.map(function (c) {
    return '<tr><td><b>' + UI.esc(c.name) + '</b></td><td>' + c.style + '</td><td>tech ' + Math.round(c.tech) + '</td><td>prices ×' + c.price.toFixed(2) + '</td></tr>';
  }).join('');
  var segs = DATA.segments.map(function (s) {
    return '<tr><td><b>' + s.name + '</b></td><td>demand ×' + s.mult + '</td><td>price sensitivity ×' + s.sens + '</td></tr>';
  }).join('');
  var prods = S.products.filter(function (p) { return !p.discontinued; }).map(function (p) {
    return '<tr><td><b>' + UI.esc(p.name) + '</b></td><td>' + p.segment + '</td><td>' + ENGINE.fmt(p.price) + '</td><td>' + p.rating.toFixed(1) + ' ★</td><td>awareness ' + Math.round(p.awareness) + '</td></tr>';
  }).join('');
  return '<h1>Market</h1><div class="cols"><div><h2>Competitors</h2><table><tr><th>Company</th><th>Style</th><th>Technology</th><th>Prices</th></tr>' + comps + '</table>'
    + '<h2>Customer segments</h2><table>' + segs + '</table></div>'
    + '<div><h2>Your products in the market</h2>' + (prods ? '<table><tr><th>Product</th><th>Segment</th><th>Price</th><th>Rating</th><th>Awareness</th></tr>' + prods + '</table>' : '<p class="muted">No products on the market yet.</p>') + '</div></div>';
};

/* ---------------- WORLD ---------------- */
UI.page_world = function () {
  var cards = DATA.regions.map(function (r) {
    var reg = S.regions.find(function (x) { return x.id === r.id; });
    return '<div class="card"><h3>' + r.name + (reg.entered ? ' ✅' : '') + '</h3>'
      + '<p class="muted">Population index ' + r.pop + ' · purchasing power ×' + r.power + ' · prefers ' + r.pref + ' · tax ' + Math.round(r.tax * 100) + '%</p>'
      + (reg.entered
        ? '<p class="muted">Offices: ' + reg.offices + ' · Distribution centers: ' + reg.centers + '</p>'
          + '<div class="row"><button class="btn sm" data-office="' + r.id + '">Office ($200K)</button><button class="btn sm" data-center="' + r.id + '">Center ($150K)</button></div>'
        : '<button class="btn accent" data-enter="' + r.id + '">Expand (' + ENGINE.fmt(r.enterCost) + ')</button>')
      + '</div>';
  }).join('');
  return '<h1>World</h1><p class="muted">Each region has its own demand, preferences and costs. Regional distribution centers increase sales in that region.</p><div class="grid3">' + cards + '</div>';
};
UI.bind_world = function () {
  UI.e('page').querySelectorAll('[data-enter]').forEach(function (b) {
    b.onclick = function () { if (!ENGINE.enterRegion(b.dataset.enter)) UI.toast('Not enough cash.', 'bad'); UI.render(); };
  });
  UI.e('page').querySelectorAll('[data-office]').forEach(function (b) {
    b.onclick = function () { if (!ENGINE.buildRegional(b.dataset.office, 'office')) UI.toast('Not enough cash.', 'bad'); UI.render(); };
  });
  UI.e('page').querySelectorAll('[data-center]').forEach(function (b) {
    b.onclick = function () { if (!ENGINE.buildRegional(b.dataset.center, 'center')) UI.toast('Not enough cash.', 'bad'); UI.render(); };
  });
};

/* ---------------- FINANCE ---------------- */
UI.page_finance = function () {
  var rep = S.reports[0] || { revenue: 0, costs: 0, profit: 0 };
  var ledger = S.ledger.slice(0, 40).map(function (l) {
    return '<tr><td style="white-space:nowrap;color:var(--muted)">' + l.d + '</td><td>' + l.cat + '</td><td class="' + (l.amt >= 0 ? 'pos' : 'neg') + '">' + ENGINE.fmt(l.amt) + '</td><td class="muted">' + UI.esc(l.note) + '</td></tr>';
  }).join('');
  var reps = S.reports.slice(0, 12).map(function (r) {
    return '<tr><td>' + r.ym + '</td><td>' + ENGINE.fmt(r.revenue) + '</td><td>' + ENGINE.fmt(r.costs) + '</td><td class="' + (r.profit >= 0 ? 'pos' : 'neg') + '">' + ENGINE.fmt(r.profit) + '</td></tr>';
  }).join('');
  return '<h1>Finance</h1>'
    + '<div class="cards">' + UI.card('Cash', ENGINE.fmt(S.cash)) + UI.card('Debt', ENGINE.fmt(S.debt))
    + UI.card('Revenue (last month)', ENGINE.fmt(rep.revenue)) + UI.card('Costs (last month)', ENGINE.fmt(rep.costs))
    + UI.card('Profit (last month)', '<span class="' + (rep.profit >= 0 ? 'pos' : 'neg') + '">' + ENGINE.fmt(rep.profit) + '</span>') + '</div>'
    + '<div class="cols"><div><h2>Loans</h2><p class="muted">Debt ' + ENGINE.fmt(S.debt) + ' at ' + (ENGINE.LOAN_RATE * 100).toFixed(1) + '% monthly interest. Max total debt ' + ENGINE.fmt(5000000) + '.</p>'
    + '<div class="row"><button class="btn" data-loan="100000">Borrow $100K</button><button class="btn" data-loan="250000">Borrow $250K</button><button class="btn" data-loan="1000000">Borrow $1M</button>'
    + '<button class="btn" data-repay="1">Repay $100K</button></div>'
    + '<h2>Monthly reports</h2><table><tr><th>Month</th><th>Revenue</th><th>Costs</th><th>Profit</th></tr>' + reps + '</table></div>'
    + '<div><h2>Ledger (latest 40)</h2><table>' + ledger + '</table></div></div>';
};
UI.bind_finance = function () {
  UI.e('page').querySelectorAll('[data-loan]').forEach(function (b) {
    b.onclick = function () { if (!ENGINE.takeLoan(parseInt(b.dataset.loan, 10))) UI.toast('Debt limit reached.', 'bad'); UI.render(); };
  });
  var rb = UI.e('page').querySelector('[data-repay]');
  if (rb) rb.onclick = function () { ENGINE.repayLoan(100000); UI.render(); };
};

/* ---------------- SETTINGS ---------------- */
UI.page_settings = function () {
  var slots = SAVE.slots().map(function (m) {
    return '<div class="card"><h3>' + (m.slot === 'auto' ? 'Autosave' : 'Slot ' + m.slot) + '</h3>'
      + '<p class="muted">' + (m.exists ? UI.esc(m.name) + ' · ' + m.date + (m.ok ? '' : ' · corrupted') : 'empty') + '</p>'
      + '<div class="row"><button class="btn sm" data-save="' + m.slot + '">Save</button>'
      + (m.exists ? '<button class="btn sm" data-load="' + m.slot + '">Load</button><button class="btn sm danger" data-del="' + m.slot + '">Delete</button>' : '')
      + '</div></div>';
  }).join('');
  return '<h1>Settings</h1><h2>Save slots</h2><div class="cards">' + slots + '</div>'
    + '<h2>Export / import save</h2>'
    + '<p><button class="btn" id="st-exp">Export save to text</button></p>'
    + '<textarea id="st-io" style="width:100%;height:110px;background:#0d1020;color:#fff;border:1px solid rgba(255,255,255,.12);border-radius:8px" placeholder="Paste a save here to import"></textarea>'
    + '<p><button class="btn" id="st-imp">Import save</button> <button class="btn danger" id="st-reset">Reset game</button></p>';
};
UI.bind_settings = function () {
  UI.e('page').querySelectorAll('[data-save]').forEach(function (b) {
    b.onclick = function () { SAVE.write(b.dataset.save); UI.toast('Saved to ' + b.dataset.save + '.', 'good'); UI.render(); };
  });
  UI.e('page').querySelectorAll('[data-load]').forEach(function (b) {
    b.onclick = function () { if (SAVE.load(b.dataset.load)) { UI.toast('Loaded.', 'good'); UI.render(); } else UI.toast('Could not load that slot.', 'bad'); };
  });
  UI.e('page').querySelectorAll('[data-del]').forEach(function (b) {
    b.onclick = function () { SAVE.del(b.dataset.del); UI.render(); };
  });
  UI.e('st-exp').onclick = function () { UI.e('st-io').value = SAVE.export(); };
  UI.e('st-imp').onclick = function () { if (SAVE.import(UI.e('st-io').value)) { UI.toast('Save imported.', 'good'); UI.render(); } else UI.toast('Invalid save data.', 'bad'); };
  UI.e('st-reset').onclick = function () {
    if (!confirm('Start a brand new company? Current progress stays in the save slots until overwritten.')) return;
    ENGINE.newGame('My Company');
    UI.render();
  };
};

/* toast bridge */
ENGINE.toast = function (msg, cls) {
  var t = document.createElement('div');
  t.className = 'toast ' + (cls || '');
  t.textContent = msg;
  document.getElementById('toasts').appendChild(t);
  setTimeout(function () { t.remove(); }, 4000);
};

UI.boot();