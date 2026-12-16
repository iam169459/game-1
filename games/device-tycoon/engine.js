/* Device Tycoon — simulation engine. All systems share this clock. */
'use strict';
var S = null; // game state
var ENGINE = {};

ENGINE.START_CASH = 250000;
ENGINE.TAX_RATE = 0.21;
ENGINE.LOAN_RATE = 0.008;

ENGINE.uid = function (p) { return p + Math.random().toString(36).slice(2, 8); };
ENGINE.fmt = function (n) {
  var neg = n < 0; n = Math.abs(n);
  var s;
  if (n >= 1e9) s = (n / 1e9).toFixed(2) + 'B';
  else if (n >= 1e6) s = (n / 1e6).toFixed(2) + 'M';
  else if (n >= 1e4) s = (n / 1e3).toFixed(1) + 'K';
  else s = Math.floor(n).toLocaleString();
  return (neg ? '-$' : '$') + s;
};
ENGINE.monthName = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
ENGINE.daysInMonth = function (m, y) {
  if (m === 2) return (y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0)) ? 29 : 28;
  return [31,28,31,30,31,30,31,31,30,31,30,31][m - 1];
};
ENGINE.dateStr = function () {
  return ENGINE.monthName[S.date.m - 1] + ' ' + S.date.d + ', ' + S.date.y;
};

ENGINE.newGame = function (name) {
  var migrated = SAVE.consumeLegacy(); // old clicker save becomes starting capital
  S = {
    version: 2,
    company: name || 'My Company',
    date: { y: 2027, m: 1, d: 1 },
    speed: 1,
    cash: ENGINE.START_CASH + migrated,
    debt: 0, reputation: 50, rp: 0, satisfaction: 70,
    employees: { engineer:2, hw:1, sw:1, chip:0, researcher:1, designer:1, worker:8, marketer:0, manager:0 },
    salaryMod: 1,
    techs: [], researchActive: [], projects: [],
    chips: [], os: [], products: [], factories: [],
    campaigns: [], effects: [], log: [], ledger: [], reports: [], milestones: [],
    competitors: DATA.competitors.map(function (c) {
      return { id:c.id, name:c.name, style:c.style, tech:55 + Math.random()*10, cash:2e6, price:1, share:c.startShare };
    }),
    regions: DATA.regions.map(function (r) { return { id:r.id, entered:r.id === 'asia', offices:0, centers:0, share:0 }; }),
    season: null,
    legacyMigrated: migrated
  };
  S.factories.push(ENGINE.newFactory('asia', 'Workbench HQ', 1));
  ENGINE.logIt('Founded ' + S.company + (migrated > 0 ? ' with ' + ENGINE.fmt(migrated) + ' converted from your previous workshop' : '') + '.');
  return S;
};

ENGINE.newFactory = function (regionId, name, lines) {
  return { id: ENGINE.uid('f'), name: name, region: regionId, lines: lines, assign: null,
           efficiency: 1, quality: 0.55, maintenance: 1, built: ENGINE.dateStr() };
};
ENGINE.factoryCapacity = function (f) {
  var auto = 1 + (S.techs.indexOf('auto1') >= 0 ? 0.10 : 0) + (S.techs.indexOf('auto2') >= 0 ? 0.15 : 0);
  return Math.round(f.lines * 120 * f.efficiency * auto);
};

ENGINE.logIt = function (text) {
  S.log.unshift({ d: ENGINE.dateStr(), text: text });
  if (S.log.length > 200) S.log.length = 200;
};
ENGINE.ledger = function (cat, amt, note) {
  if (!amt) return;
  S.cash += amt;
  S.ledger.unshift({ d: ENGINE.dateStr(), cat: cat, amt: Math.round(amt), note: note || '' });
  if (S.ledger.length > 500) S.ledger.length = 500;
};

/* ---------- component / product math ---------- */
ENGINE.compById = function (list, id) {
  for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
  return null;
};
ENGINE.cpuOption = function (spec) {
  if (spec.cpu && spec.cpu.slice(0, 7) === 'custom:') {
    var chip = null;
    for (var i = 0; i < S.chips.length; i++) if (S.chips[i].id === spec.cpu.slice(7)) chip = S.chips[i];
    if (chip) return { id: spec.cpu, name: chip.name, perf: chip.perf, eff: chip.eff, cost: chip.unitCost };
  }
  return ENGINE.compById(DATA.cpu, spec.cpu) || DATA.cpu[0];
};
ENGINE.unlocked = function (t) { return !t.needs || S.techs.indexOf(t.needs) >= 0; };
ENGINE.cpuUnlocked = function (opt) { return !opt.needs || S.techs.indexOf(opt.needs) >= 0; };

ENGINE.specCost = function (spec, cat) {
  var c = DATA.categories.find(function (x) { return x.id === cat; }).baseCost;
  c += ENGINE.cpuOption(spec).cost + ENGINE.compById(DATA.ram, spec.ram).cost + ENGINE.compById(DATA.storage, spec.storage).cost;
  c += ENGINE.compById(DATA.display, spec.display).cost + ENGINE.compById(DATA.battery, spec.battery).cost;
  c += ENGINE.compById(DATA.camera, spec.camera).cost + ENGINE.compById(DATA.connectivity, spec.connectivity).cost;
  c += ENGINE.compById(DATA.cooling, spec.cooling).cost + ENGINE.compById(DATA.material, spec.material).cost;
  return Math.round(c * (spec.build + 0.5));
};
ENGINE.specPerf = function (spec, cat) {
  var w = DATA.categories.find(function (x) { return x.id === cat; }).weight;
  var p = ENGINE.cpuOption(spec).perf * (1 + w * 0.4)
        + ENGINE.compById(DATA.ram, spec.ram).perf
        + ENGINE.compById(DATA.storage, spec.storage).perf
        + ENGINE.compById(DATA.display, spec.display).perf
        + ENGINE.compById(DATA.battery, spec.battery).perf
        + ENGINE.compById(DATA.camera, spec.camera).perf
        + ENGINE.compById(DATA.connectivity, spec.connectivity).perf
        + ENGINE.compById(DATA.cooling, spec.cooling).perf;
  return Math.round(p);
};
ENGINE.specAppeal = function (spec, cat) {
  var a = ENGINE.compById(DATA.display, spec.display).appeal + ENGINE.compById(DATA.camera, spec.camera).appeal
        + ENGINE.compById(DATA.material, spec.material).appeal + spec.build * 8 + (spec.design || 5);
  var osq = S.os.length ? Math.max.apply(null, S.os.map(function (o) { return o.quality; })) : 0;
  if (S.techs.indexOf('kernel') >= 0) osq += 10;
  return Math.round(a + osq * 0.4);
};
ENGINE.specQuality = function (spec) {
  return ENGINE.compById(DATA.material, spec.material).quality + spec.build * 0.08;
};
ENGINE.deviceComplexity = function (spec, cat) {
  var w = DATA.categories.find(function (x) { return x.id === cat; }).weight;
  return w + ENGINE.specPerf(spec, cat) / 220 + spec.build * 0.3;
};

/* ---------- product lifecycle ---------- */
ENGINE.launchProduct = function (spec, cat, meta) {
  var p = {
    id: ENGINE.uid('p'), name: meta.name, model: meta.model, gen: meta.gen, cat: cat,
    segment: spec.segment, price: meta.price, unitCost: ENGINE.specCost(spec, cat),
    perf: ENGINE.specPerf(spec, cat), appeal: ENGINE.specAppeal(spec, cat),
    quality: ENGINE.specQuality(spec), specs: JSON.parse(JSON.stringify(spec)),
    inventory: 0, sold: 0, revenue: 0, rating: 3.4, released: ENGINE.dateStr(), releasedT: ENGINE.tickCount,
    discontinued: false, osId: meta.osId || null, awareness: 5
  };
  S.products.push(p);
  ENGINE.logIt('Released ' + p.name + ' (' + p.model + ') at ' + ENGINE.fmt(p.price) + '.');
  S.reputation = Math.min(100, S.reputation + 1);
  return p;
};

/* ---------- daily simulation ---------- */
ENGINE.rpGain = function () {
  var g = S.employees.researcher * 0.5 * (0.5 + S.satisfaction / 200);
  for (var i = 0; i < S.effects.length; i++) g += S.effects[i].rpBonus || 0;
  return g;
};
ENGINE.seasonality = function () {
  if (S.date.m >= 11) return 1.3; // holiday season
  if (S.date.m === 1) return 0.8;
  return 1;
};
ENGINE.effectMods = function () {
  var m = { demand: 1, cost: 1 };
  for (var i = 0; i < S.effects.length; i++) {
    var e = S.effects[i].mods || {};
    if (e.demand) m.demand *= e.demand;
    if (e.cost) m.cost *= e.cost;
  }
  return m;
};
ENGINE.productAppeal = function (p, region) {
  var reg = DATA.regions.find(function (r) { return r.id === region; });
  var seg = DATA.segments.find(function (x) { return x.id === p.segment; });
  var pref = reg.pref === p.segment ? 1.25 : 0.85;
  var campaign = 1 + Math.min(0.5, p.awareness / 100);
  var marketing = 1 + S.employees.marketer * 0.004;
  return Math.max(1, (p.appeal + p.perf * 0.5 + p.rating * 8) * seg.mult * pref * campaign * marketing);
};
ENGINE.competitorAppeal = function (c, region) {
  var reg = DATA.regions.find(function (r) { return r.id === region; });
  var seg = DATA.segments.find(function (x) { return x.id === reg.pref; });
  var styleMatch = c.style === reg.pref ? 1.3 : (c.style === 'value' ? 1.0 : 0.95);
  return Math.max(1, c.tech * seg.mult * styleMatch);
};

ENGINE.day = function () {
  S.tickCount = (S.tickCount || 0) + 1;
  var mods = ENGINE.effectMods();

  /* effects countdown */
  for (var i = S.effects.length - 1; i >= 0; i--) {
    S.effects[i].daysLeft--;
    if (S.effects[i].daysLeft <= 0) { ENGINE.logIt(S.effects[i].name + ' ended.'); S.effects.splice(i, 1); }
  }

  /* research */
  S.rp += ENGINE.rpGain();
  for (i = S.researchActive.length - 1; i >= 0; i--) {
    var ra = S.researchActive[i];
    var tech = DATA.techs.find(function (t) { return t.id === ra.id; });
    ra.progress += ENGINE.rpGain() * 0.8;
    if (ra.progress >= tech.rp) {
      S.researchActive.splice(i, 1);
      S.techs.push(ra.id);
      S.cash -= tech.cost; ENGINE.ledger('Research', -tech.cost, tech.name);
      ENGINE.logIt('Research complete: ' + tech.name + '.');
      ENGINE.toast('Research complete: ' + tech.name, 'good');
    }
  }

  /* development projects */
  var engRate = S.employees.engineer * 0.02 + S.employees.hw * 0.015 + S.employees.designer * 0.01;
  var chipRate = S.employees.chip * 0.03;
  var swRate = S.employees.sw * 0.025;
  for (i = S.projects.length - 1; i >= 0; i--) {
    var pr = S.projects[i];
    pr.progress += pr.kind === 'chip' ? chipRate : (pr.kind === 'os' ? swRate : engRate);
    if (pr.progress >= 1) { S.projects.splice(i, 1); ENGINE.finishProject(pr); }
  }

  /* production */
  var workers = S.employees.worker;
  var totalLines = 0;
  S.factories.forEach(function (f) { totalLines += f.lines; });
  var needPerLine = 20;
  var staffRatio = totalLines ? Math.min(1, workers / (totalLines * needPerLine)) : 0;
  S.factories.forEach(function (f) {
    if (!f.assign) return;
    var p = S.products.find(function (x) { return x.id === f.assign && !x.discontinued; });
    if (!p) return;
    var cap = ENGINE.factoryCapacity(f) * staffRatio;
    var defect = Math.max(0, 1 - f.quality) * 0.5;
    var units = Math.floor(cap * (1 - defect * 0.3));
    if (units > 0) {
      p.inventory += units;
      var unitCost = p.unitCost * mods.cost * (1 + (DATA.regions.find(function (r) { return r.id === f.region; }).dist || 0)) * (1.15 - f.quality * 0.3);
      ENGINE.ledger('Production', -Math.round(units * unitCost), p.name + ' × ' + units);
      f.totalProduced = (f.totalProduced || 0) + units;
    }
  });

  /* sales */
  var revenueToday = 0;
  S.regions.forEach(function (reg) {
    if (!reg.entered) return;
    var rd = DATA.regions.find(function (r) { return r.id === reg.id; });
    var comps = S.competitors.map(function (c) { return ENGINE.competitorAppeal(c, reg.id); });
    S.products.forEach(function (p) {
      if (p.discontinued) return;
      var demand = rd.pop * 900 * DATA.categories.find(function (x) { return x.id === p.cat; }).pop
                 * ENGINE.seasonality() * mods.demand * (1 + reg.centers * 0.05);
      var mine = ENGINE.productAppeal(p, reg.id);
      var total = mine + comps.reduce(function (a, b) { return a + b; }, 0);
      var share = mine / total;
      var seg = DATA.segments.find(function (x) { return x.id === p.segment; });
      var refPrice = DATA.categories.find(function (x) { return x.id === p.cat; }).basePrice * seg.mult;
      var priceFactor = Math.pow(refPrice / Math.max(1, p.price), seg.sens);
      var units = Math.floor(demand * share * priceFactor * (0.6 + p.rating / 8));
      units = Math.min(units, p.inventory);
      if (units > 0) {
        p.inventory -= units; p.sold += units;
        var rev = units * p.price;
        p.revenue += rev; revenueToday += rev;
        p.awareness = Math.max(5, p.awareness - 0.1);
        ENGINE.ledger('Sales', rev, p.name + ' × ' + units + ' in ' + rd.name);
      }
    });
  });

  /* rating drift */
  S.products.forEach(function (p) {
    if (p.discontinued) return;
    var target = 2.8 + (p.appeal + p.perf * 0.4) / 90 + (p.inventory > 800 ? -0.4 : 0.1);
    p.rating += (target - p.rating) * 0.01;
  });

  /* marketing campaigns */
  for (i = S.campaigns.length - 1; i >= 0; i--) {
    var c = S.campaigns[i];
    var eff = (c.budget / c.days) * (1 + S.employees.marketer * 0.01) / 4000;
    if (c.productId) {
      var p2 = S.products.find(function (x) { return x.id === c.productId; });
      if (p2) p2.awareness = Math.min(100, p2.awareness + eff * 10);
    } else { S.reputation = Math.min(100, S.reputation + eff * 0.5); }
    c.daysLeft--;
    if (c.daysLeft <= 0) { ENGINE.logIt('Campaign "' + c.name + '" finished.'); S.campaigns.splice(i, 1); }
  }

  /* random events */
  if (Math.random() < 1 / 70) ENGINE.fireEvent();

  /* monthly / quarterly */
  if (S.date.d === 1) {
    ENGINE.monthly();
    if (S.date.m % 3 === 1 + 2) {} // handled below via month check
    if ([3,6,9,12].indexOf(S.date.m) === 0 || [3,6,9,12].indexOf(S.date.m) > 0) { if ([3,6,9,12].indexOf(S.date.m) >= 0) ENGINE.quarterly(); }
  }

  /* advance calendar (valid dates only) */
  S.date.d++;
  var dim = ENGINE.daysInMonth(S.date.m, S.date.y);
  if (S.date.d > dim) {
    S.date.d = 1; S.date.m++;
    if (S.date.m > 12) { S.date.m = 1; S.date.y++; }
  }
  return revenueToday;
};

ENGINE.fireEvent = function () {
  var pool = DATA.events.slice();
  var tw = pool.reduce(function (a, e) { return a + e.w; }, 0);
  var r = Math.random() * tw;
  var ev = pool[0];
  for (var i = 0; i < pool.length; i++) { r -= pool[i].w; if (r <= 0) { ev = pool[i]; break; } }
  if (ev.id === 'breakthrough') { S.rp += ev.rpBonus; }
  else S.effects.push({ id: ev.id, name: ev.name, daysLeft: ev.days, mods: ev.mods, rpBonus: ev.rpBonus || 0 });
  ENGINE.logIt('EVENT: ' + ev.name + '. ' + ev.news);
  ENGINE.toast(ev.name + ': ' + ev.news, 'bad');
};

ENGINE.monthly = function () {
  /* salaries */
  var sal = 0;
  DATA.roles.forEach(function (r) { sal += S.employees[r.id] * r.salary * S.salaryMod; });
  ENGINE.ledger('Salaries', -sal, 'Monthly payroll');
  /* factory upkeep */
  var upkeep = S.factories.reduce(function (a, f) { return a + f.lines * 9000 * f.maintenance; }, 0);
  ENGINE.ledger('Factory upkeep', -upkeep, 'Facilities and maintenance');
  /* loan interest */
  if (S.debt > 0) ENGINE.ledger('Interest', -Math.round(S.debt * ENGINE.LOAN_RATE), 'Loan interest');
  /* OS team upkeep */
  var swCost = S.employees.sw * 2000 + S.os.length * 5000;
  if (swCost) ENGINE.ledger('Software', -swCost, 'OS maintenance');
  /* monthly report */
  var monthEntries = S.ledger.filter(function (l) { return l.d === ENGINE.dateStr(); });
  var rev = monthEntries.reduce(function (a, l) { return a + (l.amt > 0 ? l.amt : 0); }, 0);
  var cost = monthEntries.reduce(function (a, l) { return a + (l.amt < 0 ? -l.amt : 0); }, 0);
  S.reports.unshift({ ym: S.date.y + '-' + (S.date.m < 10 ? '0' : '') + S.date.m, revenue: rev, costs: cost, profit: rev - cost });
  if (S.reports.length > 120) S.reports.length = 120;
  /* valuation */
  S.valuation = Math.round(Math.max(0, S.cash - S.debt) + rev * 24 + S.factories.length * 180000);
  /* competitor AI */
  ENGINE.competitorAI();
  ENGINE.save();
};

ENGINE.quarterly = function () {
  var last3 = S.reports.slice(0, 3);
  var profit = last3.reduce(function (a, r) { return a + r.profit; }, 0);
  if (profit > 0) {
    var tax = Math.round(profit * ENGINE.TAX_RATE);
    ENGINE.ledger('Taxes', -tax, 'Quarterly corporate tax');
    ENGINE.logIt('Paid ' + ENGINE.fmt(tax) + ' in quarterly taxes.');
  }
};

ENGINE.competitorAI = function () {
  S.competitors.forEach(function (c) {
    c.tech += 1.5 + Math.random() * 2 + (c.style === 'innovator' ? 1.5 : 0);
    c.price = Math.max(0.75, Math.min(1.25, c.price + (Math.random() - 0.5) * 0.06));
    c.cash += 50000 + Math.random() * 200000;
  });
  ENGINE.logIt('Competitors adjusted their lineups and prices.');
};

/* ---------- development projects ---------- */
ENGINE.startDeviceProject = function (spec, cat, meta, devCost) {
  if (S.cash < devCost) return null;
  var dur = Math.max(20, Math.round(80 * ENGINE.deviceComplexity(spec, cat) / Math.max(0.5, 1 + S.employees.engineer * 0.05)));
  var pr = { id: ENGINE.uid('pr'), kind: 'device', cat: cat, spec: spec, meta: meta, progress: 0, rate: 1 / dur, cost: devCost };
  S.projects.push(pr);
  S.cash -= devCost; ENGINE.ledger('R&D', -devCost, 'Development: ' + meta.name);
  ENGINE.logIt('Started development of ' + meta.name + ' (' + dur + ' days, ' + ENGINE.fmt(devCost) + ').');
  return pr;
};
ENGINE.startChipProject = function (chip, devCost) {
  if (S.cash < devCost) return null;
  var dur = Math.max(25, Math.round(120 / Math.max(0.4, 1 + S.employees.chip * 0.06)));
  var pr = { id: ENGINE.uid('pr'), kind: 'chip', chip: chip, progress: 0, cost: devCost };
  S.projects.push(pr);
  S.cash -= devCost; ENGINE.ledger('R&D', -devCost, 'Chip project: ' + chip.name);
  ENGINE.logIt('Started chip project ' + chip.name + '.');
  return pr;
};
ENGINE.startOsProject = function (os, devCost) {
  if (S.cash < devCost) return null;
  var dur = Math.max(25, Math.round(110 / Math.max(0.4, 1 + S.employees.sw * 0.06)));
  var pr = { id: ENGINE.uid('pr'), kind: 'os', os: os, progress: 0, cost: devCost };
  S.projects.push(pr);
  S.cash -= devCost; ENGINE.ledger('R&D', -devCost, 'OS project: ' + os.name);
  ENGINE.logIt('Started OS project ' + os.name + '.');
  return pr;
};
ENGINE.finishProject = function (pr) {
  if (pr.kind === 'device') {
    ENGINE.launchProduct(pr.spec, pr.cat, pr.meta);
    ENGINE.toast('Development complete: ' + pr.meta.name, 'good');
  } else if (pr.kind === 'chip') {
    var c = pr.chip;
    c.id = ENGINE.uid('chip'); c.perf = ENGINE.chipPerf(c); c.eff = ENGINE.chipEff(c);
    c.unitCost = Math.round(ENGINE.chipCost(c) * 0.35);
    S.chips.push(c);
    ENGINE.logIt('Taped out ' + c.name + ' (perf ' + c.perf + ', eff ' + c.eff + ').');
    ENGINE.toast('Chip ready: ' + c.name, 'good');
  } else {
    var o = pr.os;
    o.id = ENGINE.uid('os');
    o.quality = Math.round(o.ui * 0.3 + o.perf * 0.3 + o.security * 0.2 + o.features * 0.2);
    o.bugs = Math.max(0, 100 - o.quality);
    o.version = '1.0';
    S.os.push(o);
    ENGINE.logIt('Released ' + o.name + ' ' + o.version + ' (quality ' + o.quality + ').');
    ENGINE.toast('OS ready: ' + o.name + ' ' + o.version, 'good');
  }
};

/* ---------- chip lab math ---------- */
ENGINE.chipPerf = function (c) {
  var nodeI = ['node65','node28','node14','node7','node5','node3'].map(function (n) { return S.techs.indexOf(n) >= 0; }).lastIndexOf(true);
  var nodeMult = [1, 1.35, 1.75, 2.2, 2.7, 3.2][Math.max(0, nodeI)];
  return Math.round((c.cores * c.clock * 4.2 + (c.gpu ? 30 : 0)) * nodeMult);
};
ENGINE.chipEff = function (c) {
  var nodeI = ['node65','node28','node14','node7','node5','node3'].map(function (n) { return S.techs.indexOf(n) >= 0; }).lastIndexOf(true);
  var base = [4, 7, 11, 15, 19, 24][Math.max(0, nodeI)];
  return Math.round(base * (1 + c.archBonus));
};
ENGINE.chipCost = function (c) {
  var nodeI = ['node65','node28','node14','node7','node5','node3'].map(function (n) { return S.techs.indexOf(n) >= 0; }).lastIndexOf(true);
  var mask = [40000, 120000, 300000, 700000, 1500000, 3000000][Math.max(0, nodeI)];
  return Math.round(mask * (0.4 + c.cores * 0.06) + (c.gpu ? mask * 0.3 : 0));
};
ENGINE.chipDevCost = function (c) { return Math.round(ENGINE.chipCost(c) * 0.8 + 60000); };
ENGINE.chipHeat = function (c) { return Math.round(c.cores * c.clock * 2.4 - ENGINE.chipEff(c)); };

ENGINE.osUpdate = function (osId) {
  var o = S.os.find(function (x) { return x.id === osId; });
  if (!o) return;
  var cost = 40000;
  if (S.cash < cost) return;
  S.cash -= cost; ENGINE.ledger('Software', -cost, o.name + ' update');
  o.version = (parseFloat(o.version) + 0.1).toFixed(1);
  o.bugs = Math.max(0, o.bugs - 25);
  o.quality = Math.min(100, o.quality + 4);
  ENGINE.logIt('Shipped ' + o.name + ' ' + o.version + ' update.');
};

/* ---------- loans ---------- */
ENGINE.takeLoan = function (amt) {
  if (S.debt + amt > 5000000) return false;
  ENGINE.ledger('Loan', amt, 'Loan received');
  S.debt += amt;
  ENGINE.logIt('Took a ' + ENGINE.fmt(amt) + ' loan.');
  return true;
};
ENGINE.repayLoan = function (amt) {
  amt = Math.min(amt, S.debt, S.cash);
  if (amt <= 0) return;
  ENGINE.ledger('Loan', -amt, 'Loan repayment');
  S.debt -= amt;
};

/* ---------- employees ---------- */
ENGINE.payroll = function () {
  var sal = 0;
  DATA.roles.forEach(function (r) { sal += S.employees[r.id] * r.salary * S.salaryMod; });
  return Math.round(sal);
};
ENGINE.hire = function (role, n) {
  var r = DATA.roles.find(function (x) { return x.id === role; });
  var cost = Math.round(r.salary * 0.5 * n);
  if (S.cash < cost) return false;
  ENGINE.ledger('Hiring', -cost, 'Recruiting ' + r.name);
  S.employees[role] += n;
  S.satisfaction = Math.max(20, S.satisfaction - n * 0.3);
  return true;
};
ENGINE.fire = function (role, n) {
  n = Math.min(n, S.employees[role]);
  if (n <= 0) return;
  var r = DATA.roles.find(function (x) { return x.id === role; });
  S.employees[role] -= n;
  var cost = Math.round(r.salary * n);
  ENGINE.ledger('Severance', -cost, 'Layoffs: ' + r.name);
  S.satisfaction = Math.max(10, S.satisfaction - n * 1.2);
};
ENGINE.train = function () {
  var cost = 25000;
  if (S.cash < cost) return false;
  ENGINE.ledger('Training', -cost, 'Company-wide training');
  S.satisfaction = Math.min(100, S.satisfaction + 8);
  return true;
};

/* ---------- factories ---------- */
ENGINE.buildFactory = function (regionId, lines) {
  var r = DATA.regions.find(function (x) { return x.id === regionId; });
  var cost = 250000 * lines * (1 + r.dist);
  if (S.cash < cost) return null;
  var f = ENGINE.newFactory(regionId, r.name + ' plant ' + (S.factories.length + 1), lines);
  S.factories.push(f);
  ENGINE.ledger('Construction', -Math.round(cost), f.name + ' (' + lines + ' lines)');
  ENGINE.logIt('Built ' + f.name + ' in ' + r.name + '.');
  return f;
};
ENGINE.upgradeFactory = function (fid) {
  var f = S.factories.find(function (x) { return x.id === fid; });
  if (!f) return;
  var cost = 180000;
  if (S.cash < cost) return;
  S.cash -= cost; ENGINE.ledger('Construction', -cost, f.name + ' +1 line');
  f.lines++; f.quality = Math.min(0.95, f.quality + 0.02);
};
ENGINE.improveFactory = function (fid, what) {
  var f = S.factories.find(function (x) { return x.id === fid; });
  if (!f) return;
  var cost = what === 'quality' ? 120000 : 80000;
  if (S.cash < cost) return;
  S.cash -= cost; ENGINE.ledger('Factory', -cost, f.name + ' ' + what);
  if (what === 'quality') f.quality = Math.min(0.98, f.quality + 0.05);
  else f.efficiency = Math.min(1.6, f.efficiency + 0.08);
};

/* ---------- world ---------- */
ENGINE.enterRegion = function (regionId) {
  var r = DATA.regions.find(function (x) { return x.id === regionId; });
  var reg = S.regions.find(function (x) { return x.id === regionId; });
  if (reg.entered || S.cash < r.enterCost) return false;
  ENGINE.ledger('Expansion', -r.enterCost, 'Entered ' + r.name);
  reg.entered = true;
  ENGINE.logIt('Expanded into ' + r.name + '.');
  return true;
};
ENGINE.buildRegional = function (regionId, what) {
  var reg = S.regions.find(function (x) { return x.id === regionId; });
  if (!reg.entered) return false;
  var cost = what === 'office' ? 200000 : 150000;
  if (S.cash < cost) return false;
  ENGINE.ledger('Expansion', -cost, (what === 'office' ? 'Regional office' : 'Distribution center'));
  if (what === 'office') reg.offices++; else reg.centers++;
  return true;
};