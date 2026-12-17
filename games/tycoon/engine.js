/* Device Tycoon — simulation engine. One clock drives every system. Exposes DT.engine. */
window.DT = window.DT || {};

DT.engine = {};
DT.SPEED_MS = { 1: 700, 2: 320, 3: 110 };

DT.rng = {
  next: () => Math.random(),
  range: (a, b) => a + Math.random() * (b - a),
  int: (a, b) => Math.floor(a + Math.random() * (b - a + 1)),
  chance: p => Math.random() < p,
  pick: arr => arr[Math.floor(Math.random() * arr.length)]
};

DT.fmtMoney = function (n) {
  const neg = n < 0 ? '-' : '';
  n = Math.abs(n);
  if (n >= 1e9) return neg + '$' + (n / 1e9).toFixed(2) + 'B';
  if (n >= 1e6) return neg + '$' + (n / 1e6).toFixed(2) + 'M';
  if (n >= 1e4) return neg + '$' + (n / 1e3).toFixed(1) + 'K';
  return neg + '$' + Math.round(n).toLocaleString();
};

/* ---------- Setup ---------- */

DT.engine.newGame = function (companyName) {
  const s = DT.freshState();
  s.meta.companyName = companyName || 'Nova Devices';
  s.meta.created = Date.now();
  s.meta.started = true;
  const bonus = DT.legacyBonus();
  if (bonus > 0) {
    s.company.cash += bonus;
    DT.logActivity(s, '📦', 'Legacy clicker savings migrated: bonus capital ' + DT.fmtMoney(bonus));
  }
  DT.engine.refreshCandidates(s);
  DT.logActivity(s, '🏁', 'Company founded: ' + s.meta.companyName);
  return s;
};

DT.engine.refreshCandidates = function (s) {
  s.candidates = [];
  const roles = Object.keys(DT.EMPLOYEE_ROLES);
  for (let i = 0; i < 6; i++) {
    const role = DT.rng.pick(roles);
    s.candidates.push(DT.engine.makeCandidate(role));
  }
};

DT.engine.makeCandidate = function (role) {
  const base = DT.EMPLOYEE_ROLES[role];
  const skill = DT.rng.range(0.5, 1.3);
  const exp = DT.rng.int(0, 10);
  return {
    id: 'cand-' + Math.random().toString(36).slice(2, 9),
    role, name: DT.rng.pick(['Alex', 'Sam', 'Riley', 'Jordan', 'Casey', 'Morgan', 'Lin', 'Wei', 'Aria', 'Noor', 'Ivan', 'Kai']) + ' ' + DT.rng.pick(['Chen', 'Park', 'Silva', 'Okafor', 'Novak', 'Hassan', 'Kim', 'Reyes', 'Weber', 'Tanaka']),
    skill: Math.round(skill * 100) / 100,
    exp,
    askMult: Math.round((0.85 + skill * 0.35 + exp * 0.02) * 100) / 100,
    satisfaction: 80
  };
};

DT.engine.hire = function (s, candId) {
  const i = s.candidates.findIndex(c => c.id === candId);
  if (i < 0) return false;
  const c = s.candidates[i];
  const cost = Math.round(DT.EMPLOYEE_ROLES[c.role].salary * c.askMult);
  if (!DT.spend(s, 'salaries', cost, 'Signing bonus — ' + c.name)) return false;
  s.employees.push({
    id: 'emp-' + Math.random().toString(36).slice(2, 9),
    role: c.role, name: c.name, skill: c.skill, exp: c.exp,
    salary: cost, satisfaction: 80, level: 1, training: 0
  });
  s.candidates.splice(i, 1);
  DT.logActivity(s, '🤝', 'Hired ' + c.name + ' (' + DT.EMPLOYEE_ROLES[c.role].name + ')');
  return true;
};

DT.engine.fire = function (s, empId) {
  const i = s.employees.findIndex(e => e.id === empId);
  if (i < 0) return false;
  const e = s.employees[i];
  if (!DT.spend(s, 'other', Math.round(e.salary * 0.5), 'Severance — ' + e.name)) return false;
  s.employees.splice(i, 1);
  DT.logActivity(s, '👋', e.name + ' left the company');
  return true;
};

DT.engine.trainCost = e => Math.round(DT.EMPLOYEE_ROLES[e.role].salary * 1.5);
DT.engine.train = function (s, empId) {
  const e = s.employees.find(x => x.id === empId);
  if (!e) return false;
  if (e.training > 0 || !DT.spend(s, 'other', DT.engine.trainCost(e), 'Training — ' + e.name)) return false;
  e.training = 20;
  DT.logActivity(s, '📚', e.name + ' started a training program');
  return true;
};

DT.engine.promote = function (s, empId) {
  const e = s.employees.find(x => x.id === empId);
  if (!e || e.level >= 3) return false;
  e.level++;
  e.salary = Math.round(e.salary * 1.25);
  e.satisfaction = Math.min(100, e.satisfaction + 15);
  DT.logActivity(s, '⬆️', e.name + ' promoted to level ' + e.level);
  return true;
};

/* ---------- Scoring ---------- */

DT.engine.chipById = (s, id) => s.chips.find(c => c.id === id) || DT.STOCK_CHIPS.find(c => c.id === id);

DT.engine.componentById = (slot, id) => (DT.COMPONENTS[slot] || []).find(c => c.id === id);

DT.engine.computeSpecs = function (design, s) {
  const cat = DT.DEVICE_CATEGORIES[design.category];
  const chip = DT.engine.chipById(s, design.chip) || DT.STOCK_CHIPS[0];
  let compCost = 0, compPerf = 0, appeal = 0, power = 0, durability = 0;
  for (const slot of DT.CATEGORY_SLOTS[design.category] || []) {
    const c = DT.engine.componentById(slot, design.components[slot]);
    if (!c) continue;
    compCost += c.cost;
    compPerf += c.perf || 0;
    appeal += c.appeal || 0;
    power += c.power || 0;
    durability += c.durability || 0;
  }
  const build = DT.BUILD_QUALITY.find(b => b.id === design.buildQuality) || DT.BUILD_QUALITY[0];
  const os = design.os ? s.osVersions.find(o => o.id === design.os) : null;
  const osQuality = os ? os.quality : 25;
  const performance = Math.round((chip.perf * 1.6 + compPerf) * (cat === 'console' ? 1.3 : cat === 'desktop' || cat === 'laptop' ? 1.15 : 1));
  const appealScore = Math.round(appeal + design.colors.length * 2 + (design.appearance === 'futur' ? 6 : design.appearance === 'minimal' ? 4 : 2));
  const quality = Math.round(Math.min(100,
    performance * 0.45 + appealScore * 0.9 + osQuality * 0.35 + build.quality * 12 + durability * 1.5 + s.company.reputation * 0.08));
  const unitCost = Math.round((chip.cost + compCost) * build.costMult + 8);
  const fair = Math.round(cat.fairPrice * (0.5 + quality / 100));
  return { chip: chip.id, chipName: chip.name, performance, appealScore, quality, unitCost, fair, power, osQuality, durability };
};

/* ---------- Design Studio ---------- */

DT.engine.startDesign = function (s, d) {
  const cat = DT.DEVICE_CATEGORIES[d.category];
  if (!cat || !DT.canAfford(s, d.budget)) return { error: 'Cannot afford the development budget.' };
  if (d.budget < cat.devCost * 0.5) return { error: 'Budget too low: minimum ' + DT.fmtMoney(cat.devCost * 0.5) + '.' };
  if (!s.products.concat(s.designs).every(p => p.name !== d.name)) return { error: 'A product with that name already exists.' };
  DT.spend(s, 'research', d.budget, 'Development budget — ' + d.name);
  const specs = DT.engine.computeSpecs(d, s);
  s.designs.push({
    id: 'dsn-' + Math.random().toString(36).slice(2, 9),
    ...d, specs,
    spent: d.budget,
    work: 0,
    workNeeded: Math.round(cat.devCost / 3000),
    startedDay: s.time.dayCounter
  });
  DT.logActivity(s, '✏️', 'Development started: ' + d.name + ' (' + cat.name + ')');
  DT.addAlert(s, 'Development started: ' + d.name, 'info');
  return { ok: true };
};

DT.engine.designProgressPerDay = function (s) {
  const dev = s.employees.filter(e => ['engineer', 'hardware', 'designer'].includes(e.role));
  return dev.reduce((sum, e) => sum + e.skill * (e.satisfaction / 80) * (e.training > 0 ? 1.1 : 1) * (e.level * 0.2 + 1), 0) + 0.5;
};

/* ---------- Chip Lab ---------- */

DT.engine.startChipProject = function (s, p) {
  const arch = DT.CHIP_ARCHS.find(a => a.id === p.arch);
  const node = DT.CHIP_NODES.find(n => n.id === p.node);
  if (!arch || !node) return { error: 'Pick an architecture and a node.' };
  const devCost = Math.round((150000 + p.cores * 40000 + p.clock * 250) * node.costPerMm2 * (p.gpu ? 1.35 : 1));
  if (!DT.canAfford(s, devCost)) return { error: 'Cannot afford development: ' + DT.fmtMoney(devCost) + '.' };
  DT.spend(s, 'research', devCost, 'Chip development — ' + p.name);
  s.chipProjects.push({
    id: 'chip-' + Math.random().toString(36).slice(2, 9),
    name: p.name, family: p.family || 'Custom', arch: p.arch, cores: p.cores, clock: p.clock,
    node: p.node, gpu: !!p.gpu, kind: p.kind || 'mobile',
    devCost, progress: 0, workNeeded: Math.round(devCost / 12000), work: 0
  });
  DT.logActivity(s, '🧮', 'Chip development started: ' + p.name);
  return { ok: true };
};

DT.engine.chipProgressPerDay = function (s) {
  return s.employees.filter(e => e.role === 'chipdesign')
    .reduce((sum, e) => sum + e.skill * (e.satisfaction / 80) * (e.level * 0.2 + 1), 0) + 1.0;
};

/* ---------- OS Lab ---------- */

DT.engine.startOsProject = function (s, p) {
  const cost = 300000 + (p.alloc.ui + p.alloc.perf + p.alloc.sec + p.alloc.feats) * 45000;
  if (!DT.canAfford(s, cost)) return { error: 'Cannot afford OS development: ' + DT.fmtMoney(cost) + '.' };
  DT.spend(s, 'research', cost, 'OS development — ' + p.name);
  s.osProjects.push({
    id: 'os-' + Math.random().toString(36).slice(2, 9),
    name: p.name, version: p.version || '1.0',
    alloc: p.alloc, quality: 20, bugs: 30, mode: 'develop',
    work: 0, workNeeded: 120 + (p.alloc.ui + p.alloc.perf + p.alloc.sec + p.alloc.feats) * 15
  });
  DT.logActivity(s, '💾', 'OS development started: ' + p.name + ' ' + (p.version || '1.0'));
  return { ok: true };
};

DT.engine.osProgressPerDay = function (s) {
  return s.employees.filter(e => ['software', 'engineer'].includes(e.role))
    .reduce((sum, e) => sum + e.skill * (e.satisfaction / 80) * (e.level * 0.2 + 1), 0) + 1.0;
};

/* ---------- Research ---------- */

DT.engine.researchPointsPerDay = function (s) {
  return s.employees.filter(e => e.role === 'researcher')
    .reduce((sum, e) => sum + e.skill * (e.satisfaction / 80) * (e.level * 0.25 + 1), 0) * 0.6;
};

DT.engine.researchUnlocked = s => new Set(s.research.unlocked);

DT.engine.canStartResearch = function (s, id) {
  const node = DT.RESEARCH[id];
  if (!node || s.research.active || s.research.unlocked.includes(id)) return { error: 'Unavailable.' };
  for (const r of node.req) if (!s.research.unlocked.includes(r)) return { error: 'Requires ' + DT.RESEARCH[r].name + '.' };
  const researchers = s.employees.filter(e => e.role === 'researcher').length;
  if (researchers < 1) return { error: 'Hire at least one Researcher.' };
  if (!DT.canAfford(s, node.cost)) return { error: 'Cannot afford ' + DT.fmtMoney(node.cost) + '.' };
  if (s.company.researchPoints < node.rp) return { error: 'Need ' + Math.ceil(node.rp - s.company.researchPoints) + ' more research points.' };
  return { ok: true, duration: Math.max(10, Math.round(node.dur / Math.min(4, researchers))) };
};

DT.engine.startResearch = function (s, id) {
  const check = DT.engine.canStartResearch(s, id);
  if (check.error) return check;
  const node = DT.RESEARCH[id];
  DT.spend(s, 'research', node.cost, 'Research — ' + node.name);
  s.company.researchPoints -= node.rp;
  s.research.active = id;
  s.research.progress = 0;
  s.research.duration = check.duration;
  DT.logActivity(s, '🔬', 'Research started: ' + node.name);
  return { ok: true };
};

/* ---------- Factories ---------- */

DT.engine.factoryCost = region => DT.REGIONS[region].expandCost;
DT.engine.buildFactory = function (s, region) {
  const cost = DT.engine.factoryCost(region);
  if (!DT.canAfford(s, cost)) return { error: 'Cannot afford: ' + DT.fmtMoney(cost) + '.' };
  DT.spend(s, 'factory', cost, 'Factory construction — ' + DT.REGIONS[region].name);
  s.factories.push({
    id: 'fac-' + Math.random().toString(36).slice(2, 9),
    region, level: 1, lines: [], workers: 0,
    efficiency: 1, maintenance: 100, defects: 0.06, builtDay: s.time.dayCounter
  });
  s.regions[region] = s.regions[region] || { office: false, distribution: false, factory: null };
  s.regions[region].factory = true;
  DT.logActivity(s, '🏭', 'Factory built in ' + DT.REGIONS[region].name);
  return { ok: true };
};

DT.engine.upgradeFactory = function (s, id) {
  const f = s.factories.find(x => x.id === id);
  if (!f) return { error: 'Not found.' };
  const cost = 1.2e6 * f.level;
  if (!DT.canAfford(s, cost)) return { error: 'Cannot afford: ' + DT.fmtMoney(cost) + '.' };
  DT.spend(s, 'factory', cost, 'Factory upgrade — ' + DT.REGIONS[f.region].name);
  f.level++;
  DT.logActivity(s, '⬆️', DT.REGIONS[f.region].name + ' factory upgraded to level ' + f.level);
  return { ok: true };
};

DT.engine.factoryCapacity = f => f.level * 250;

DT.engine.setLine = function (s, facId, productId, qty) {
  const f = s.factories.find(x => x.id === facId);
  const p = s.products.find(x => x.id === productId);
  if (!f || !p || p.discontinued) return false;
  f.lines = f.lines.filter(l => l.productId !== productId);
  if (qty > 0) f.lines.push({ productId, qty: Math.max(0, Math.min(qty, DT.engine.factoryCapacity(f))) });
  return true;
};

DT.engine.autoBuy = function (s, item, qty) {
  const def = DT.COMPONENT_INVENTORY_ITEMS.find(i => i.id === item);
  const cost = Math.round(def.unitCost * s.market.componentCostMult * qty);
  if (!DT.spend(s, 'cogs', cost, 'Component purchase — ' + def.name + ' ×' + qty)) return false;
  s.inventory[item] += qty;
  return true;
};

DT.engine.expandRegion = function (s, region, what) {
  const def = DT.REGIONS[region];
  s.regions[region] = s.regions[region] || { office: false, distribution: false, factory: null };
  const r = s.regions[region];
  if (what === 'office') {
    if (r.office) return { error: 'Office already open.' };
    if (!DT.spend(s, 'factory', def.officeCost, 'Regional office — ' + def.name)) return { error: 'Cannot afford.' };
    r.office = true;
    DT.logActivity(s, '🏢', 'Regional office opened in ' + def.name);
  } else {
    if (r.distribution) return { error: 'Distribution center already open.' };
    const cost = Math.round(def.officeCost * 0.6);
    if (!DT.spend(s, 'factory', cost, 'Distribution center — ' + def.name)) return { error: 'Cannot afford.' };
    r.distribution = true;
    DT.logActivity(s, '🚚', 'Distribution center opened in ' + def.name);
  }
  return { ok: true };
};

/* ---------- Production ---------- */

DT.engine.productionNeeds = function (s, product, units) {
  const needs = { chips: 1, casings: 1, screens: 0, batteries: 0 };
  const slots = DT.CATEGORY_SLOTS[product.category] || [];
  if (slots.includes('display')) needs.screens = 1;
  if (slots.includes('battery')) needs.batteries = 1;
  return needs;
};

DT.engine.runProduction = function (s) {
  for (const f of s.factories) {
    const cap = DT.engine.factoryCapacity(f);
    let producedToday = 0;
    for (const line of f.lines) {
      const p = s.products.find(x => x.id === line.productId);
      if (!p || p.discontinued) continue;
      let units = Math.min(line.qty, cap - producedToday);
      if (units <= 0) continue;
      const workerShare = Math.min(1, (f.workers || 0) / 30);
      units = Math.floor(units * f.efficiency * (0.3 + 0.7 * workerShare));
      if (units <= 0) continue;
      const needs = DT.engine.productionNeeds(s, p, units);
      let missing = false;
      for (const [item, per] of Object.entries(needs)) {
        if (per > 0 && s.inventory[item] < per * units) {
          if (!DT.engine.autoBuy(s, item, per * units - s.inventory[item])) { missing = true; break; }
        }
      }
      if (missing) { DT.addAlert(s, DT.REGIONS[f.region].name + ' factory: production halted, cannot buy components', 'bad'); continue; }
      for (const [item, per] of Object.entries(needs)) s.inventory[item] -= per * units;
      const defects = Math.floor(units * f.defects * (1 - Math.min(0.6, f.workers / 200)));
      const good = units - defects;
      p.inventory += good;
      producedToday += units;
      f.defects = Math.max(0.01, f.defects - (f.maintenance > 70 ? 0.0005 : -0.001));
    }
  }
};

/* ---------- Marketing ---------- */

DT.engine.startCampaign = function (s, type, productId, region) {
  const def = DT.MARKETING_TYPES[type];
  if (!def) return { error: 'Unknown campaign type.' };
  if (productId && !s.products.find(p => p.id === productId)) return { error: 'Pick a valid product.' };
  s.campaigns.push({
    id: 'cmp-' + Math.random().toString(36).slice(2, 9),
    type, productId: productId || null, region: region || 'global',
    daysLeft: def.days, reach: def.reach, spent: 0
  });
  DT.logActivity(s, def.icon, def.name + ' started' + (productId ? ' for ' + s.products.find(p => p.id === productId).name : ''));
  return { ok: true };
};

DT.engine.campaignEffects = function (s) {
  const eff = { global: 0, perProduct: {} };
  s.campaigns.forEach(c => {
    if (c.productId) eff.perProduct[c.productId] = (eff.perProduct[c.productId] || 0) + c.reach;
    else eff.global += c.reach;
  });
  return eff;
};

/* ---------- Sales / market ---------- */

DT.engine.productAwareness = function (s, p, campEff) {
  const base = s.company.brandAwareness;
  const camp = (campEff.perProduct[p.id] || 0) * 15;
  const ageDecay = Math.max(0.4, 1 - (s.time.dayCounter - p.launchDay) / 900);
  return Math.min(100, base * 0.6 + camp + 10 + (p.rating - 50) * 0.3) * ageDecay;
};

DT.engine.priceFactor = function (p) {
  const seg = DT.SEGMENTS[p.segment];
  const fair = p.fairPrice * seg.priceTolerance;
  const ratio = fair / Math.max(1, p.price);
  return Math.pow(ratio, 1.6);
};

DT.engine.categoryDemandBase = function (s, catId) {
  const comp = s.competitors;
  const cat = DT.DEVICE_CATEGORIES[catId];
  return cat.baseWeight;
};

DT.engine.computeDailySales = function (s, campEff) {
  const sales = [];
  const regionList = Object.keys(DT.REGIONS).filter(r => s.regions[r] && (s.regions[r].office || s.regions[r].distribution || s.regions[r].factory || r === DT.HOME_REGION));
  const season = DT.seasonOf(s.time);
  for (const p of s.products) {
    if (p.discontinued || !p.launched) continue;
    const cat = DT.DEVICE_CATEGORIES[p.category];
    const pf = DT.engine.priceFactor(p);
    const aw = DT.engine.productAwareness(s, p, campEff) / 50;
    const qualityF = 0.3 + (p.rating / 100) * 1.4;
    let units = 0;
    for (const r of regionList) {
      const reg = DT.REGIONS[r];
      const seg = DT.SEGMENTS[p.segment];
      const share = seg.size * (reg.pref[p.segment] || 0.33) * 2.4;
      const presence = r === DT.HOME_REGION ? 1 : (s.regions[r].office ? 1 : s.regions[r].distribution ? 0.7 : s.regions[r].factory ? 0.5 : 0);
      if (presence <= 0) continue;
      const base = reg.pop / 1e6 * reg.pp * cat.baseWeight * share * presence;
      const dist = r === DT.HOME_REGION ? 1 : 1 / reg.distCost;
      units += base * pf * aw * qualityF * season.demand * s.market.demandMult * dist;
    }
    const trendBonus = s.market.trend === 'gaming' && p.category === 'console' ? 1.5 :
      s.market.trend === 'ai' && p.specs.performance > 60 ? 1.3 :
      s.market.trend === 'eco' && p.buildQuality !== 'q1' ? 1.15 : 1;
    units *= trendBonus * s.market.appealMult;
    units *= 0.3;
    units = Math.max(0, units * DT.rng.range(0.8, 1.2));
    const sold = Math.min(p.inventory, Math.floor(units));
    if (sold > 0) {
      p.inventory -= sold;
      p.lifetimeSales += sold;
      const rev = sold * p.price;
      DT.spend(s, 'revenue', rev, p.name + ' ×' + sold);
      p.revenue += rev;
      s.finance.month.cogs += sold * p.unitCost;
      p.salesStreak = (p.salesStreak || 0) + 1;
    } else {
      p.salesStreak = 0;
    }
    p.dailyDemand = Math.floor(units);
    p.unmetDemand = Math.floor(units) - sold;
    sales.push({ product: p, sold, demand: Math.floor(units) });
  }
  return sales;
};

DT.engine.updateRatings = function (s, sales) {
  for (const { product: p, sold, demand } of sales) {
    if (demand <= 0) continue;
    const valueForMoney = p.fairPrice * DT.SEGMENTS[p.segment].priceTolerance / Math.max(1, p.price);
    let drift = (valueForMoney - 1) * 0.6 + (p.specs.quality - p.rating) * 0.02;
    if (p.unmetDemand > demand * 0.5) drift -= 0.4;
    p.rating = Math.max(5, Math.min(98, p.rating + drift + DT.rng.range(-0.3, 0.3)));
  }
};

/* ---------- Competitors ---------- */

DT.engine.competitorTick = function (s) {
  const catIds = Object.keys(DT.DEVICE_CATEGORIES);
  for (const c of s.competitors) {
    c.techLevel += c.techSpeed * 0.004 * DT.rng.range(0.5, 1.5);
    let revenue = 0;
    for (const p of c.products) {
      const cat = DT.DEVICE_CATEGORIES[p.category];
      const pf = Math.pow((p.fairPrice * DT.SEGMENTS[p.segment].priceTolerance) / Math.max(1, p.price), 1.6);
      const q = 0.3 + (p.quality / 100) * 1.4;
      const base = 600e6 * 0.9 * cat.baseWeight * DT.SEGMENTS[p.segment].size * 2.4;
      p.daily = Math.max(0, base * pf * q * DT.seasonOf(s.time).demand * s.market.demandMult * 0.3 * DT.rng.range(0.8, 1.2));
      p.revenue = (p.revenue || 0) + p.daily * p.price;
      revenue += p.daily * p.price;
      c.cash += p.daily * (p.price - p.unitCost);
    }
    c.cash += 8000 * c.aggression;
    c.cash -= c.products.length * 30000;
    if (DT.rng.chance(0.004 * c.aggression * c.techSpeed)) {
      const catId = DT.rng.pick(catIds);
      const cat = DT.DEVICE_CATEGORIES[catId];
      const segment = DT.rng.pick(Object.keys(DT.SEGMENTS));
      const quality = Math.round(Math.min(98, c.techLevel + DT.rng.range(-5, 12)));
      const name = DT.rng.pick(['Pulse', 'Vertex', 'Orbit', 'Flux', 'Nova', 'Echo', 'Drift', 'Zenith']) + ' ' + (c.products.length + 1);
      const unitCost = Math.round(cat.fairPrice * (0.4 + quality / 200));
      c.products.push({
        id: c.id + '-p' + c.products.length, name: name + ' ' + DT.rng.pick(['X', 'S', 'Pro', 'Air', 'Max']),
        category: catId, segment, quality, fairPrice: cat.fairPrice,
        price: Math.round(cat.fairPrice * (0.5 + quality / 100) * DT.rng.range(0.85, 1.1)),
        unitCost, launchDay: s.time.dayCounter, daily: 0, revenue: 0
      });
      c.lastLaunchDay = s.time.dayCounter;
      if (c.products.length > 8) c.products.shift();
      DT.addAlert(s, c.icon + ' ' + c.name + ' launched a new ' + cat.name.toLowerCase(), 'info');
      DT.logActivity(s, '📰', c.name + ' launched ' + name);
    }
    if (DT.rng.chance(0.003)) {
      for (const p of c.products) p.price = Math.max(p.unitCost * 1.1, Math.round(p.price * DT.rng.range(0.9, 1.06)));
    }
    c.share = c.products.reduce((sum, p) => sum + (p.daily || 0) * p.price, 0);
  }
};

DT.engine.marketShares = function (s) {
  const shares = {};
  for (const catId of Object.keys(DT.DEVICE_CATEGORIES)) {
    let player = 0, rival = 0;
    for (const p of s.products) {
      if (p.category === catId && p.launched && !p.discontinued) player += (p.dailyDemand || 0) * p.price;
    }
    for (const c of s.competitors) for (const p of c.products) {
      if (p.category === catId) rival += (p.daily || 0) * p.price;
    }
    shares[catId] = rival + player > 0 ? player / (player + rival) : 0;
  }
  return shares;
};

/* ---------- Events ---------- */

DT.engine.rollEvent = function (s) {
  if (!DT.rng.chance(0.02)) return null;
  const total = DT.EVENTS.reduce((sum, e) => sum + e.weight, 0);
  let roll = Math.random() * total;
  for (const e of DT.EVENTS) {
    roll -= e.weight;
    if (roll <= 0) {
      e.apply(s);
      DT.logActivity(s, e.icon, 'Event: ' + e.name);
      DT.addAlert(s, e.icon + ' ' + e.name, e.kind === 'bad' ? 'bad' : 'good');
      return e;
    }
  }
  return null;
};

/* ---------- Finance ---------- */

DT.engine.valuation = function (s) {
  const invValue = Object.entries(s.inventory).reduce((sum, [k, v]) => {
    const def = DT.COMPONENT_INVENTORY_ITEMS.find(i => i.id === k);
    return sum + (def ? def.unitCost * v : 0);
  }, 0);
  const prodValue = s.products.reduce((sum, p) => sum + p.inventory * p.unitCost, 0);
  const rev = Math.max(s.finance.year.revenue, s.finance.history.slice(-4).reduce((a, h) => a + h.revenue, 0));
  const growthBonus = s.finance.history.length > 1 && s.finance.history[s.finance.history.length - 1].revenue > s.finance.history[s.finance.history.length - 2].revenue ? 1.15 : 1;
  const brand = s.company.brandAwareness * 40000 + s.company.reputation * 30000;
  return Math.max(0, Math.round((s.company.cash + invValue + prodValue + rev * 1.5 * growthBonus + brand) * (1 - Math.min(0.5, s.company.loanDebt / 5e6))));
};

DT.engine.takeLoan = function (s, amount) {
  amount = Math.round(amount);
  if (amount < 100000 || amount > 10e6) return { error: 'Loans range from $100K to $10M.' };
  if (s.company.loanDebt + amount > s.company.valuation * 1.5 + 5e6) return { error: 'Bank refuses: debt would exceed credit limit.' };
  s.company.loans.push({ amount, rate: 0.06, remaining: amount, startedDay: s.time.dayCounter });
  s.company.loanDebt += amount;
  DT.spend(s, 'loan', amount, 'Bank loan');
  DT.logActivity(s, '🏦', 'Loan taken: ' + DT.fmtMoney(amount));
  return { ok: true };
};

DT.engine.repayLoan = function (s, amount) {
  amount = Math.min(Math.round(amount), s.company.loanDebt);
  if (amount <= 0) return { error: 'Nothing to repay at that amount.' };
  if (!DT.spend(s, 'other', amount, 'Loan repayment')) return { error: 'Not enough cash.' };
  s.company.loanDebt -= amount;
  let left = amount;
  for (const l of s.company.loans) {
    const pay = Math.min(l.remaining, left);
    l.remaining -= pay; left -= pay;
    if (l.remaining <= 0) l.remaining = 0;
  }
  s.company.loans = s.company.loans.filter(l => l.remaining > 0);
  DT.logActivity(s, '🏦', 'Loan repaid: ' + DT.fmtMoney(amount));
  return { ok: true };
};

DT.engine.monthlyClose = function (s) {
  const m = s.finance.month;
  const salaries = s.employees.reduce((sum, e) => sum + e.salary * (1 + (e.level - 1) * 0.1), 0);
  if (salaries > 0) DT.spend(s, 'salaries', Math.round(salaries), 'Monthly payroll');
  const upkeep = s.factories.reduce((sum, f) => sum + 20000 * f.level, 0) + s.campaigns.reduce((sum, c) => sum + 0, 0);
  if (upkeep > 0) DT.spend(s, 'factory', Math.round(upkeep), 'Factory upkeep');
  const interest = Math.round(s.company.loanDebt * 0.005);
  if (interest > 0) {
    DT.spend(s, 'interest', interest, 'Loan interest');
    s.company.loanDebt += interest;
  }
  const profit = m.revenue - m.cogs - m.salaries - m.research - m.marketing - m.factory - m.other - m.interest;
  s.finance.history.push({
    label: s.time.year + '-' + String(s.time.month).padStart(2, '0'),
    ...m, profit
  });
  if (s.finance.history.length > 60) s.finance.history.shift();
  s.finance.month = { revenue: 0, cogs: 0, salaries: 0, research: 0, marketing: 0, factory: 0, other: 0, interest: 0 };
  s.company.valuation = DT.engine.valuation(s);
  s.revenueSamples.push(s.finance.history[s.finance.history.length - 1].revenue);
  if (s.revenueSamples.length > 24) s.revenueSamples.shift();
};

DT.engine.yearlyClose = function (s) {
  const y = s.finance.year;
  const pretax = y.revenue - y.cogs - y.salaries - y.research - y.marketing - y.factory - y.other - y.interest;
  const taxRate = DT.REGIONS[DT.HOME_REGION].tax;
  const taxes = pretax > 0 ? Math.round(pretax * taxRate) : 0;
  if (taxes > 0) DT.spend(s, 'taxes', taxes, 'Corporate tax ' + s.time.year);
  y.profit = pretax - taxes;
  if (y.revenue > 0) {
    s.company.reputation = Math.max(5, Math.min(100, s.company.reputation + (y.profit > 0 ? 3 : -4)));
  }
  DT.logActivity(s, '📅', 'Year ' + (s.time.year - 1) + ' closed. Revenue ' + DT.fmtMoney(y.revenue) + ', profit ' + DT.fmtMoney(y.profit));
  s.finance.year = { revenue: 0, cogs: 0, salaries: 0, research: 0, marketing: 0, factory: 0, other: 0, interest: 0, taxes: 0, profit: 0 };
};

DT.engine.taxLiability = s => Math.max(0, s.finance.year.revenue - s.finance.year.cogs - s.finance.year.salaries - s.finance.year.research - s.finance.year.marketing - s.finance.year.factory - s.finance.year.other - s.finance.year.interest) * DT.REGIONS[DT.HOME_REGION].tax;

/* ---------- Employees daily ---------- */

DT.engine.employeesTick = function (s) {
  s.employees.forEach(e => {
    if (e.training > 0) {
      e.training--;
      if (e.training === 0) {
        e.skill = Math.round(Math.min(2, e.skill + 0.1) * 100) / 100;
        DT.logActivity(s, '🎓', e.name + ' completed training (skill ' + e.skill.toFixed(2) + ')');
      }
    }
    const fair = DT.EMPLOYEE_ROLES[e.role].salary * (1 + e.skill * 0.3 + e.exp * 0.02);
    const target = e.salary >= fair ? 85 : 50 - Math.min(45, (fair - e.salary) / fair * 100);
    e.satisfaction = Math.round(Math.max(5, Math.min(100, e.satisfaction + (target - e.satisfaction) * 0.05)));
    e.exp += 0.01;
    if (e.satisfaction < 25 && DT.rng.chance(0.01)) {
      s.employees = s.employees.filter(x => x.id !== e.id);
      DT.logActivity(s, '😡', e.name + ' quit (low satisfaction)');
      DT.addAlert(s, e.name + ' quit — satisfaction was too low', 'bad');
    }
  });
  s.company.brandAwareness = Math.max(0, Math.min(100, s.company.brandAwareness + (s.marketingGlobal || 0)));
};

/* ---------- Milestones ---------- */

DT.engine.checkMilestones = function (s) {
  const totalSales = s.products.reduce((sum, p) => sum + p.lifetimeSales, 0);
  const checks = [
    ['first-product', 'First product launched', s.products.some(p => p.launched)],
    ['k-units', '10,000 devices sold', totalSales >= 10000],
    ['m-units', '1,000,000 devices sold', totalSales >= 1e6],
    ['rev-10m', '$10M lifetime revenue', s.products.reduce((sum, p) => sum + p.revenue, 0) >= 10e6],
    ['chips', 'First custom processor', s.chips.length >= 1],
    ['os', 'First operating system', s.osVersions.length >= 1],
    ['global', 'Presence on 4 continents', Object.values(s.regions).filter(r => r.office).length >= 3],
    ['billion', 'Company valuation above $1B', s.company.valuation >= 1e9]
  ];
  for (const [id, label, done] of checks) {
    if (done && !s.milestones.find(m => m.id === id)) {
      s.milestones.push({ id, label, d: DT.dateLabel(s.time) });
      DT.addAlert(s, '🏆 Milestone: ' + label, 'good');
      DT.logActivity(s, '🏆', 'Milestone: ' + label);
    }
  }
};

/* ---------- OS licensing ---------- */

DT.engine.osLicensing = function (s) {
  for (const os of s.osVersions) {
    if (os.quality > 55 && DT.rng.chance(0.01)) {
      const fee = Math.round(os.quality * 3000 * DT.rng.range(0.7, 1.4));
      if (DT.spend(s, 'revenue', fee, 'OS license — ' + os.name)) {
        DT.logActivity(s, '📜', 'Licensing deal: ' + os.name + ' brings in ' + DT.fmtMoney(fee));
      }
    }
  }
};

/* ---------- Main daily tick ---------- */

DT.engine.tickDay = function (s) {
  const res = { events: [], alerts: [] };
  s.time.dayCounter++;

  const campEff = DT.engine.campaignEffects(s);
  s.marketingGlobal = (campEff.global || 0) * 0.06;

  ['componentCostDays', 'demandDays', 'appealDays', 'trendDays'].forEach(k => {
    if (s.market[k] > 0) {
      s.market[k]--;
      if (s.market[k] === 0) {
        if (k === 'componentCostDays') s.market.componentCostMult = 1;
        if (k === 'demandDays') s.market.demandMult = 1;
        if (k === 'appealDays') s.market.appealMult = 1;
        if (k === 'trendDays') s.market.trend = null;
      }
    }
  });

  const rpDay = DT.engine.researchPointsPerDay(s);
  s.company.researchPoints += rpDay;

  s.campaigns.forEach(c => {
    const def = DT.MARKETING_TYPES[c.type];
    const cost = Math.round(def.costPerDay * s.market.componentCostMult);
    if (DT.spend(s, 'marketing', cost, def.name)) c.spent += cost;
    c.daysLeft--;
  });
  const ended = s.campaigns.filter(c => c.daysLeft <= 0);
  ended.forEach(c => DT.logActivity(s, '📣', DT.MARKETING_TYPES[c.type].name + ' ended'));
  s.campaigns = s.campaigns.filter(c => c.daysLeft > 0);

  const designsDone = [];
  s.designs.forEach(d => {
    d.work += DT.engine.designProgressPerDay(s);
    if (d.work >= d.workNeeded) designsDone.push(d);
  });
  designsDone.forEach(d => {
    const specs = DT.engine.computeSpecs(d, s);
    s.designs = s.designs.filter(x => x.id !== d.id);
    s.products.push({
      id: 'prd-' + Math.random().toString(36).slice(2, 9),
      name: d.name, model: d.model, generation: d.generation,
      category: d.category, segment: d.segment, chip: d.chip,
      components: d.components, appearance: d.appearance, colors: d.colors,
      buildQuality: d.buildQuality, os: d.os || null,
      specs, unitCost: specs.unitCost, fairPrice: specs.fair,
      price: d.price, inventory: 0, lifetimeSales: 0, revenue: 0,
      rating: Math.max(20, Math.min(95, specs.quality * 0.8 + 10)),
      launched: false, discontinued: false,
      launchDay: s.time.dayCounter, dailyDemand: 0, unmetDemand: 0
    });
    DT.logActivity(s, '✅', 'Development complete: ' + d.name + ' (quality ' + specs.quality + ')');
    DT.addAlert(s, d.name + ' finished development — ready to launch', 'good');
  });

  const chipsDone = [];
  s.chipProjects.forEach(c => {
    c.work += DT.engine.chipProgressPerDay(s);
    if (c.work >= c.workNeeded) chipsDone.push(c);
  });
  chipsDone.forEach(c => {
    s.chipProjects = s.chipProjects.filter(x => x.id !== c.id);
    const arch = DT.CHIP_ARCHS.find(a => a.id === c.arch);
    const node = DT.CHIP_NODES.find(n => n.id === c.node);
    const perf = Math.round(c.cores * Math.sqrt(c.clock) * arch.mult * node.eff * 0.15);
    const unitCost = Math.round((30 + c.cores * 6 + c.clock * 0.12) * node.costPerMm2 * (c.gpu ? 1.3 : 1));
    s.chips.push({
      id: c.id, name: c.name, family: c.family, arch: c.arch, archName: arch.name,
      node: c.node, nodeName: node.name, cores: c.cores, clock: c.clock, gpu: c.gpu,
      kind: c.kind, perf, eff: Math.round(node.eff * 100) / 100,
      cost: unitCost, heat: Math.round(c.cores * c.clock / 900 * 10) / 10,
      complexity: node.costPerMm2, devCost: c.devCost, createdDay: s.time.dayCounter
    });
    DT.logActivity(s, '🧮', 'Chip completed: ' + c.name + ' (perf ' + perf + ')');
    DT.addAlert(s, c.name + ' processor ready for devices', 'good');
  });

  const osDone = [];
  s.osProjects.forEach(o => {
    const rate = DT.engine.osProgressPerDay(s);
    if (o.mode === 'develop') {
      o.work += rate;
      o.bugs += rate * 0.15;
      if (o.work >= o.workNeeded) {
        o.quality = Math.round(Math.min(95, 25 + o.work / o.workNeeded * 20 +
          (o.alloc.ui * 4 + o.alloc.perf * 4.5 + o.alloc.sec * 3.5 + o.alloc.feats * 3.5) - o.bugs * 0.5));
        osDone.push(o);
      }
    } else {
      o.bugs = Math.max(0, o.bugs - rate * 0.5);
      if (o.bugs < 3) o.mode = 'develop';
    }
  });
  osDone.forEach(o => {
    s.osProjects = s.osProjects.filter(x => x.id !== o.id);
    s.osVersions.push({
      id: o.id, name: o.name, version: o.version, quality: o.quality,
      bugs: Math.round(o.bugs), releasedDay: s.time.dayCounter, releasedLabel: DT.dateLabel(s.time), updates: 0
    });
    DT.logActivity(s, '💾', 'OS released: ' + o.name + ' ' + o.version + ' (quality ' + o.quality + ')');
    DT.addAlert(s, o.name + ' ' + o.version + ' released', 'good');
  });

  if (s.research.active) {
    s.research.progress++;
    if (s.research.progress >= s.research.duration) {
      const id = s.research.active;
      s.research.unlocked.push(id);
      s.research.active = null;
      s.research.progress = 0;
      DT.logActivity(s, '🔬', 'Research complete: ' + DT.RESEARCH[id].name);
      DT.addAlert(s, DT.RESEARCH[id].name + ' unlocked', 'good');
    }
  }

  DT.engine.employeesTick(s);
  DT.engine.runProduction(s);
  const sales = DT.engine.computeDailySales(s, campEff);
  DT.engine.updateRatings(s, sales);
  DT.engine.competitorTick(s);
  DT.engine.osLicensing(s);
  DT.engine.rollEvent(s);

  const ev = DT.advanceDate(s.time);
  if (ev === 'month') DT.engine.monthlyClose(s);
  if (ev === 'year') DT.engine.yearlyClose(s);
  if (s.time.dayCounter % 7 === 0) {
    if (DT.rng.chance(0.5)) DT.engine.refreshCandidates(s);
    s.company.valuation = DT.engine.valuation(s);
  }
  DT.engine.checkMilestones(s);
  return res;
};
