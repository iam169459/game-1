(function () {
  'use strict';

  const DATA = window.DT_DATA;
  const now = () => Date.now();
  const uid = (prefix) => prefix + '_' + Math.random().toString(36).slice(2, 9) + (stateSeq++);

  let stateSeq = 0;
  let checkingAchievements = false;

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const rnd = (a, b) => a + Math.random() * (b - a);
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

  const engine = {};
  engine.listeners = {};
  engine.on = (ev, fn) => { (engine.listeners[ev] = engine.listeners[ev] || []).push(fn); };
  engine.emit = (ev, payload) => { (engine.listeners[ev] || []).forEach(fn => { try { fn(payload); } catch (e) { console.error('listener', ev, e); } }); };

  engine.newId = uid;
  engine.state = null;
  engine.timer = null;

  // ---------- new game ----------
  engine.newGame = function (companyName, logoId, difficultyId) {
    const diff = DATA.DIFFICULTIES[difficultyId] || DATA.DIFFICULTIES.standard;
    stateSeq = 0;
    const s = {
      meta: { version: DATA.SAVE_VERSION, companyName: companyName || 'My Tech Co', logo: logoId || '📱', difficulty: diff.name, createdAt: now(), savedAt: now(), tutorialSeen: false, tutorialStep: 0 },
      time: { day: 1, month: 1, year: 2026, weekday: 3, speed: 1, paused: true },
      money: diff.money,
      reputation: 25,
      competitorSpeed: diff.competitorSpeed,
      tech: { processor: 1, battery: 1, display: 1, camera: 1, materials: 1, connectivity: 1, cooling: 1 },
      mods: { productionEff: 0, defectCut: 0, osQuality: 0, deviceAppeal: 0, devicePerf: 0, batteryEff: 0, researchSpeed: 0, designerEffect: 0, componentDiscount: 0, marketingEffect: 0, unlockRegionDiscount: 0 },
      designs: [],
      designProjects: [],
      products: [],
      chips: [],
      osProjects: [],
      osReleases: [],
      osLicenses: [],
      chipProjects: [],
      factories: [],
      inventory: {},
      autoBuy: true,
      employees: [],
      candidates: [],
      candidateMonth: 0,
      research: { unlocked: [], points: {}, active: [] },
      osBugs: {},
      campaigns: [],
      regionBrand: { na: 10, eu: 10, asia: 10, sa: 0, me: 0, af: 0 },
      regionsUnlocked: ['na', 'eu', 'asia'],
      competitors: DATA.COMPETITORS.map(c => ({ ...c, techLevel: 1.1, products: [], nextReleaseIn: Math.floor(rnd(15, 70)) })),
      competitorReleases: 0,
      marketEvent: null,
      finance: { monthRevenue: 0, monthCOGS: 0, monthMarketing: 0, monthRnD: 0, monthSalaries: 0, monthInterest: 0, monthTax: 0, quarterProfit: 0, history: [], loans: [] },
      valuationHistory: [],
      shareHistory: [],
      salesHistory: [],
      notifications: [],
      achievements: {},
      achievementPoints: 0,
      totals: { unitsSold: 0, revenue: 0, designsMade: 0, marketEvents: 0 }
    };
    engine.state = s;
    engine.rollCandidates();
    engine.emit('state');
    return s;
  };

  engine.reset = function () { engine.state = null; if (engine.timer) { clearInterval(engine.timer); engine.timer = null; } };

  engine.notify = function (icon, text, kind) {
    const s = engine.state;
    if (!s) return;
    s.notifications.unshift({ icon, text, kind: kind || 'info', day: s.time.day, at: now() });
    if (s.notifications.length > 40) s.notifications.length = 40;
    engine.emit('notify', { icon, text, kind });
    if (engine.checkAchievements) engine.checkAchievements();
  };

  engine.checkAchievements = function () {
    const s = engine.state;
    if (!s || checkingAchievements || !Array.isArray(DATA.ACHIEVEMENTS)) return;
    if (!s.achievements || typeof s.achievements !== 'object') s.achievements = {};
    if (!Number.isFinite(s.achievementPoints)) s.achievementPoints = 0;
    checkingAchievements = true;
    try {
      for (const def of DATA.ACHIEVEMENTS) {
        if (s.achievements[def.id]) continue;
        let current = 0;
        try { current = Number(def.progress(s, engine)) || 0; } catch (e) { current = 0; }
        if (current < def.target) continue;
        s.achievements[def.id] = s.time.day;
        s.achievementPoints += def.points;
        engine.notify('🏆', `${def.name} unlocked · +${def.points} achievement points`, 'success');
      }
    } finally { checkingAchievements = false; }
  };

  engine.achievementProgress = function () {
    const s = engine.state;
    if (!s) return [];
    return DATA.ACHIEVEMENTS.map(def => {
      let current = 0;
      try { current = Math.max(0, Number(def.progress(s, engine)) || 0); } catch (e) { current = 0; }
      return { ...def, current: Math.min(current, def.target), target: def.target, unlocked: !!(s.achievements && s.achievements[def.id]) };
    });
  };

  // ---------- helpers ----------
  engine.componentById = function (id) {
    if (!id || typeof id !== 'string') return null;
    if (id.startsWith('chip:')) {
      const chip = engine.state.chips.find(c => c.id === id.slice(5));
      if (!chip) return null;
      return { cat: 'processor', id, name: chip.name, cost: chip.unitCost, perf: chip.perf, quality: chip.quality, appeal: chip.appeal, custom: true };
    }
    if (id.startsWith('os:')) {
      const os = engine.state.osReleases.find(o => o.id === id.slice(3));
      if (!os) return null;
      return { cat: 'os', id, name: os.name + ' ' + os.version, cost: os.licenseCost, perf: 0, quality: os.quality, appeal: os.appeal, custom: true };
    }
    return DATA.COMPONENTS.find(c => c.id === id) || null;
  };

  engine.availableComponents = function (cat) {
    const s = engine.state;
    const tiers = DATA.COMPONENT_TIERS[cat] || {};
    const maxTier = s ? s.tech[cat] || 1 : 1;
    const list = [];
    for (const tier of Object.keys(tiers)) {
      if (Number(tier) <= maxTier) list.push(...DATA.COMPONENTS.filter(c => tiers[tier].includes(c.id)));
    }
    if (cat === 'processor') list.push(...s.chips.map(ch => engine.componentById('chip:' + ch.id)).filter(Boolean));
    if (cat === 'os') list.push({ cat: 'os', id: 'os:stock', name: 'Stock Android-like OS', cost: 4, perf: 0, quality: 40, appeal: 30 }, { cat: 'os', id: 'os:licensed', name: 'Licensed Desktop OS', cost: 45, perf: 0, quality: 62, appeal: 52 });
    if (cat === 'os') list.push(...s.osReleases.map(o => engine.componentById('os:' + o.id)).filter(Boolean));
    return list;
  };

  engine.deviceCost = function (design) {
    const s = engine.state;
    const type = DATA.DEVICE_TYPES[design.type];
    let cost = 0;
    for (const part of type.parts) {
      const comp = engine.componentById(design.parts[part]);
      if (!comp) return null;
      cost += comp.cost * (part === 'display' ? type.dispFactor : 1);
    }
    if (design.parts.os) {
      const os = engine.componentById(design.parts.os);
      if (os) cost += os.cost;
    }
    const region = DATA.REGIONS.find(r => s.factories.some(f => f.region === r.id)) || DATA.REGIONS[0];
    cost += type.labor * region.wage;
    cost *= 1 - (s.mods.componentDiscount || 0);
    const ev = s.marketEvent;
    if (ev && ev.componentCost) cost *= ev.componentCost;
    return Math.round(cost);
  };

  engine.computeDesign = function (type, parts, meta) {
    const s = engine.state;
    const t = DATA.DEVICE_TYPES[type];
    meta = meta || {};
    if (!t || !parts || typeof parts !== 'object') return null;
    let perf = 0, quality = 0, appeal = 0, wsum = 0;
    let throttle = 0, osMismatch = false;
    for (const part of t.parts) {
      const comp = engine.componentById(parts[part]);
      if (!comp) return null;
      const w = t.weights[part] || 0.05;
      perf += comp.perf * w;
      quality += comp.quality * w;
      appeal += comp.appeal * w;
      wsum += w;
    }
    if (parts.os) {
      const os = engine.componentById(parts.os);
      if (os) { quality = quality * (1 - 0.12) + os.quality * 0.12; appeal += (os.appeal - 50) * 0.08; }
    }
    if (!wsum) return null;
    perf /= wsum; quality /= wsum; appeal /= wsum;
    const designerSkill = engine.avgDesignerSkill();
    appeal += designerSkill * 0.12 * (1 + (s.mods.designerEffect || 0));
    appeal += (s.mods.deviceAppeal || 0);
    perf += (s.mods.devicePerf || 0);
    quality += (s.mods.osQuality || 0) * 0.25;
    if (parts.os && parts.os.startsWith('os:')) {
      const os = s.osReleases.find(o => o.id === parts.os.slice(3));
      if (os) {
        quality += (os.quality - 50) * 0.1;
        if (Array.isArray(os.compat) && !os.compat.includes(type)) {
          quality -= 10;
          appeal -= 8;
          osMismatch = true;
        }
      }
    }
    const coolComp = parts.cooling ? engine.componentById(parts.cooling) : null;
    const coolEff = coolComp ? coolComp.perf / 100 : 0;
    const chip = parts.processor && parts.processor.startsWith('chip:') ? s.chips.find(c => c.id === parts.processor.slice(5)) : null;
    if (chip) {
      const effCool = Math.max(t.coolBase != null ? t.coolBase : 0.2, coolEff);
      throttle = clamp(Math.round((chip.heat - 25 - effCool * 75) * 0.4), 0, 30);
      perf -= throttle;
      quality -= Math.round(throttle * 0.4);
      perf += Math.round(chip.gpu * 0.06);
      appeal += clamp((chip.gpu - 40) * 0.08, -3, 8);
    }
    const power = clamp(Math.round(perf * 0.9 + 14 - coolEff * 32), 5, 140);
    const battComp = parts.battery ? engine.componentById(parts.battery) : null;
    const batteryLife = battComp ? clamp(Math.round(battComp.perf * 1.15 - power * 0.4 + (s.mods.batteryEff || 0) * 0.5), 3, 120) : null;
    let appearanceId = null, colorBonus = 0;
    if (meta) {
      if (meta.appearance) {
        const ap = DATA.APPEARANCES.find(a => a.id === meta.appearance);
        if (ap) { appeal += ap.appeal; appearanceId = ap.id; }
      }
      if (Array.isArray(meta.colors) && meta.colors.length) {
        colorBonus = clamp((meta.colors.length - 1) * 1.5, 0, 6);
        appeal += colorBonus;
      }
    }
    const generation = clamp(Math.round(meta.generation || 1), 1, 99);
    const generationBonus = Math.min(6, (generation - 1) * 2);
    perf += generationBonus;
    quality += generationBonus;
    appeal += generationBonus;
    if (batteryLife != null) appeal += clamp((batteryLife - 50) * 0.06, -3, 3);
    return {
      perf: clamp(Math.round(perf), 1, 100),
      quality: clamp(Math.round(quality), 1, 100),
      appeal: clamp(Math.round(appeal), 1, 100),
      power,
      batteryLife,
      throttle,
      osMismatch,
      appearance: appearanceId,
      colorBonus: Math.round(colorBonus * 10) / 10,
      generationBonus
    };
  };

  engine.deviceSpecs = function (design) {
    const t = DATA.DEVICE_TYPES[design.type];
    if (!t) return null;
    const comp = (id) => engine.componentById(design.parts[id]);
    const batt = comp('battery');
    const disp = comp('display');
    const mat = comp('materials');
    const tier = (c) => { if (!c) return 1; const tiers = DATA.COMPONENT_TIERS[c.cat]; for (const k of Object.keys(tiers)) if (tiers[k].includes(c.id)) return +k; return 1; };
    const size = t.dispFactor > 0 ? Math.round((4 + t.dispFactor * 3 + (disp ? tier(disp) : 0)) * 10) / 10 : 0;
    const dims = size ? `${size}" display` : 'Compact chassis';
    const weight = Math.round(40 + (batt ? tier(batt) * 45 : 0) + (mat ? tier(mat) * 12 : 0) + t.labor * 3 + size * 14);
    return { dims, weight: `${weight} g` };
  };

  engine.designValue = function (design) {
    return clamp(Math.round(design.perf * 0.45 + design.quality * 0.3 + design.appeal * 0.25), 1, 100);
  };

  engine.avgDesignerSkill = function () {
    const ds = engine.state.employees.filter(e => e.role === 'designer');
    if (!ds.length) return 0;
    return ds.reduce((a, e) => a + e.skill * (0.5 + e.satisfaction / 200), 0) / ds.length;
  };

  // ---------- design projects (Phase: design studio) ----------
  engine.startDesignProject = function (cfg) {
    const s = engine.state;
    cfg = cfg || {};
    const t = DATA.DEVICE_TYPES[cfg.type];
    if (!t) return { ok: false, error: 'Unknown device type' };
    cfg.budget = Math.round(Number(cfg.budget == null ? 50000 : cfg.budget));
    if (!Number.isFinite(cfg.budget) || cfg.budget < 20000 || cfg.budget > 200000) return { ok: false, error: 'Budget must be between $20,000 and $200,000' };
    const stats = engine.computeDesign(cfg.type, cfg.parts, { appearance: cfg.appearance, colors: cfg.colors, generation: cfg.generation });
    if (!stats) return { ok: false, error: 'Select every component' };
    const name = (cfg.name || '').trim();
    if (!name) return { ok: false, error: 'Product name required' };
    const budget = cfg.budget;
    if (s.money < budget) return { ok: false, error: `Not enough money (need $${budget.toLocaleString()})` };
    s.money -= budget;
    s.finance.monthRnD += budget;
    const days = clamp(Math.round(budget / 5000), 5, 40);
    const polish = clamp(Math.round(budget / 20000), 0, 10);
    const seg = DATA.SEGMENTS[cfg.segment] ? cfg.segment : 'mid';
    s.designProjects.push({
      id: uid('dsnprj'),
      type: cfg.type, name, model: (cfg.model || '').trim() || name,
      generation: clamp(Math.round(+cfg.generation || 1), 1, 99),
      parts: { ...cfg.parts }, appearance: cfg.appearance || 'classic',
      colors: Array.isArray(cfg.colors) ? cfg.colors.slice(0, DATA.COLORS.length) : [],
      segment: seg, budget, days, polish, progress: 0
    });
    engine.notify('📐', `Development started: ${name} (${days} days, $${budget.toLocaleString()})`, 'info');
    engine.emit('state');
    return { ok: true };
  };

  engine.designProgressPerDay = function () {
    const s = engine.state;
    const power = s.employees
      .filter(e => e.role === 'designer' || e.role === 'engineer')
      .reduce((a, e) => a + e.skill * (0.5 + e.satisfaction / 200), 0);
    return 1 + power * 0.04;
  };

  engine.completeDesign = function (proj) {
    const s = engine.state;
    const stats = engine.computeDesign(proj.type, proj.parts, { appearance: proj.appearance, colors: proj.colors, generation: proj.generation });
    if (!stats) return;
    const design = {
      id: uid('dsn'),
      type: proj.type, name: proj.name, model: proj.model, generation: proj.generation,
      parts: { ...proj.parts }, appearance: proj.appearance, colors: proj.colors.slice(),
      segment: proj.segment, createdAt: s.time.day,
      perf: clamp(stats.perf + Math.round(proj.polish * 0.3), 1, 100),
      quality: clamp(stats.quality + Math.round(proj.polish * 0.5), 1, 100),
      appeal: clamp(stats.appeal + Math.round(proj.polish * 0.5), 1, 100),
      power: stats.power,
      batteryLife: stats.batteryLife
    };
    s.designs.push(design);
    s.designProjects = s.designProjects.filter(p => p.id !== proj.id);
    s.totals.designsMade++;
    engine.notify('✅', `Design completed: ${design.name} (perf ${design.perf}, quality ${design.quality}, appeal ${design.appeal})`, 'success');
  };

  // ---------- time ----------
  const TICK_MS = 1600;
  engine.setSpeed = function (speed) {
    const s = engine.state;
    if (!s) return;
    s.time.speed = speed;
    s.time.paused = speed === 0;
    engine.restartTimer();
    engine.emit('time');
  };

  engine.restartTimer = function () {
    if (engine.timer) { clearInterval(engine.timer); engine.timer = null; }
    const s = engine.state;
    if (!s || s.time.paused) return;
    engine.timer = setInterval(() => {
      try { engine.tick(); } catch (e) { console.error('tick error', e); engine.pause(); }
    }, TICK_MS / s.time.speed);
  };

  engine.pause = function () { if (engine.state) engine.setSpeed(0); };

  engine.dateLabel = function () {
    const s = engine.state;
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    return `${months[(s.time.month - 1) % 12]} ${s.time.day}, ${s.time.year}`;
  };

  engine.daysInMonth = function (year, month) {
    return DATA.daysInMonth(year, month);
  };

  engine.tick = function () {
    const s = engine.state;
    if (!s || s.time.paused) return;
    s.time.day++;
    s.time.weekday = ((s.time.weekday || 0) + 1) % 7;
    const dim = engine.daysInMonth(s.time.year, s.time.month);
    if (s.time.day > dim) {
      s.time.day = 1;
      s.time.month++;
      if (s.time.month > 12) { s.time.month = 1; s.time.year++; }
    }
    if (s.time.weekday === 0) engine.tickWeek();

    engine.tickProduction();
    engine.tickSales();
    engine.tickProjects();
    engine.tickEmployees();
    engine.tickCompetitors();
    engine.tickMarketing();
    engine.tickEvents();

    if (s.time.day === engine.daysInMonth(s.time.year, s.time.month)) engine.monthClose();
    if (s.time.day === 15) engine.autosave();
    engine.checkAchievements();
    engine.emit('tick');
  };

  engine.tickWeek = function () {
    const s = engine.state;
    const week = s.salesHistory.slice(-7).reduce((a, x) => ({ units: a.units + x.units, revenue: a.revenue + x.revenue }), { units: 0, revenue: 0 });
    if (week.units > 0) {
      engine.notify('📈', `Weekly report: ${Math.round(week.units).toLocaleString()} units, $${Math.round(week.revenue).toLocaleString()} revenue`, 'info');
    }
    engine.emit('week');
  };

  // ---------- production (Phase 5) ----------
  engine.addProductionJob = function (factoryId, designId, qty) {
    const s = engine.state;
    const f = s.factories.find(x => x.id === factoryId);
    const d = s.designs.find(x => x.id === designId);
    if (!f || !d) return { ok: false, error: 'Not found' };
    qty = Math.floor(Number(qty));
    if (!Number.isFinite(qty) || qty < 1 || qty > 1000000) return { ok: false, error: 'Quantity must be between 1 and 1,000,000' };
    if (f.jobs.length >= f.lines) return { ok: false, error: 'All lines busy' };
    const job = { id: uid('job'), designId, qty, done: 0, defectRate: engine.defectRate(f) };
    f.jobs.push(job);
    engine.notify('🏭', `Production started: ${qty}× ${d.name}`, 'info');
    return { ok: true };
  };

  engine.defectRate = function (f) {
    const s = engine.state;
    let rate = 0.06 - (s.mods.defectCut || 0);
    const workers = s.employees.filter(e => e.role === 'worker' && e.factoryId === f.id);
    const avgSkill = workers.length ? workers.reduce((a, e) => a + e.skill, 0) / workers.length : 30;
    rate *= (1.4 - avgSkill / 100);
    rate *= (1 - Math.min(0.36, (f.qc || 0) * 0.12));
    return clamp(rate, 0.005, 0.3);
  };

  engine.tickProduction = function () {
    const s = engine.state;
    for (const f of s.factories) {
      const assigned = s.employees.filter(e => e.role === 'worker' && e.factoryId === f.id);
      const skillAvg = assigned.length ? assigned.reduce((a, e) => a + e.skill * (0.5 + e.satisfaction / 200), 0) / assigned.length : 0;
      let lineCount = Math.min(f.lines, Math.max(0, Math.floor(assigned.length / 4)));
      if (!lineCount) continue;
      let unitsToday = lineCount * f.unitsPerLine * (1 + (s.mods.productionEff || 0)) * (0.7 + skillAvg / 165) * f.efficiency;
      unitsToday = Math.round(unitsToday);
      for (const job of f.jobs) {
        if (unitsToday <= 0) break;
        const design = s.designs.find(d => d.id === job.designId);
        if (!design) { job.done = job.qty; continue; }
        let made = Math.min(unitsToday, job.qty - job.done);
        if (engine.consumeComponents(design, made)) {
          job.done += made;
          unitsToday -= made;
          const good = Math.round(made * (1 - job.defectRate));
          const product = engine.getOrCreateProduct(design);
          product.units += good;
          s.money -= Math.round(made * 1.5);
          s.finance.monthCOGS += Math.round(made * 1.5);
        } else {
          engine.notify('⚠️', `${f.name}: out of components for ${design.name} — production stalled`, 'warn');
          break;
        }
      }
      f.jobs = f.jobs.filter(j => j.done < j.qty);
    }
  };

  engine.consumeComponents = function (design, qty) {
    const s = engine.state;
    const type = DATA.DEVICE_TYPES[design.type];
    const discount = 1 - (s.mods.componentDiscount || 0);
    const evMult = s.marketEvent && s.marketEvent.componentCost ? s.marketEvent.componentCost : 1;
    const needs = [];
    let totalBill = 0;
    let room = s.autoBuy ? engine.warehouseCap() - engine.inventoryTotal() : 0;
    for (const part of type.parts) {
      const cid = design.parts[part];
      if (!cid) continue;
      const have = s.inventory[cid] || 0;
      if (have < qty && !s.autoBuy) return false;
      let need = Math.max(0, qty - have);
      if (need > 0 && s.autoBuy) {
        const buyable = Math.min(need, room);
        room -= buyable;
        need = buyable;
      }
      if (need > 0) {
        const comp = engine.componentById(cid);
        totalBill += Math.round(comp.cost * discount * evMult) * need;
      }
      needs.push([cid, have + need]);
    }
    if (needs.some(([cid, target]) => target < qty)) {
      if (s._whWarnDay !== s.time.day) {
        s._whWarnDay = s.time.day;
        engine.notify('📦', 'Warehouse full — expand capacity or sell stock (production stalled)', 'warn');
      }
      return false;
    }
    if (totalBill > s.money) return false;
    for (const [cid, target] of needs) {
      const have = s.inventory[cid] || 0;
      if (have < target) {
        const need = target - have;
        const comp = engine.componentById(cid);
        const bill = Math.round(comp.cost * discount * evMult) * need;
        s.money -= bill;
        s.finance.monthCOGS += bill;
        s.inventory[cid] = target;
      }
      s.inventory[cid] -= qty;
    }
    return true;
  };

  // ---------- products & sales (Phase 8/9) ----------
  engine.discontinueProduct = function (productId) {
    const s = engine.state;
    const p = s.products.find(x => x.id === productId && x.active);
    if (!p) return { ok: false, error: 'Active product not found' };
    p.active = false;
    p.discontinued = true;
    p.discontinuedDay = s.time.day;
    engine.notify('📦', `${p.name} discontinued — remaining stock is archived`, 'info');
    return { ok: true };
  };

  engine.relaunchProduct = function (productId, price, regions) {
    const s = engine.state;
    const p = s.products.find(x => x.id === productId && x.discontinued);
    if (!p) return { ok: false, error: 'Archived product not found' };
    price = Math.round(Number(price == null ? p.price : price));
    if (!Number.isFinite(price) || price < 1) return { ok: false, error: 'Price must be at least $1' };
    const selectedRegions = Array.isArray(regions) ? regions.filter(id => s.regionsUnlocked.includes(id)) : (p.regions || s.regionsUnlocked).filter(id => s.regionsUnlocked.includes(id));
    if (!selectedRegions.length) return { ok: false, error: 'Select at least one launch region' };
    p.price = price;
    p.regions = selectedRegions;
    p.active = true;
    p.discontinued = false;
    p.discontinuedDay = null;
    p.launchedDay = s.time.day;
    p.momentum = 1.6;
    engine.notify('🚀', `${p.name} relaunched at $${price}!`, 'success');
    return { ok: true, product: p };
  };

  engine.exportSave = function () {
    if (!engine.state) return { ok: false, error: 'No game' };
    return { ok: true, data: JSON.stringify(engine.state) };
  };

  engine.importSave = function (raw) {
    let data;
    try { data = typeof raw === 'string' ? JSON.parse(raw) : raw; } catch (e) { return { ok: false, error: 'Invalid save JSON' }; }
    if (!data || !data.meta || !data.time || typeof data.money !== 'number' || !isFinite(data.money)) return { ok: false, error: 'Invalid save data' };
    let migrated;
    try { migrated = engine.migrate(data); } catch (e) { return { ok: false, error: 'Incompatible save data' }; }
    if (!migrated) return { ok: false, error: 'Incompatible save version' };
    engine.state = migrated;
    stateSeq = 0;
    engine.setSpeed(0);
    engine.emit('state');
    engine.notify('📥', 'Save imported successfully', 'success');
    return { ok: true };
  };

  engine.promote = function (empId) {
    const s = engine.state;
    const e = s.employees.find(x => x.id === empId);
    if (!e) return { ok: false, error: 'Employee not found' };
    const level = e.level || 1;
    if (level >= 3) return { ok: false, error: 'Already at maximum level' };
    if (e.skill < 60) return { ok: false, error: 'Skill 60+ required for promotion' };
    if (e.satisfaction < 50) return { ok: false, error: 'Satisfaction 50+ required for promotion' };
    const cost = Math.round(5000 * level * (0.75 + e.skill / 100));
    if (s.money < cost) return { ok: false, error: `Not enough money ($${cost.toLocaleString()})` };
    s.money -= cost;
    s.finance.monthRnD += cost;
    e.level = level + 1;
    e.skill = clamp(e.skill + 5, 0, 99);
    e.salary = Math.round(e.salary * 1.1);
    e.satisfaction = clamp(e.satisfaction + 8, 0, 100);
    engine.notify('🎖️', `${e.name} promoted to level ${e.level} ($${cost.toLocaleString()})`, 'success');
    return { ok: true, cost, level: e.level };
  };

  engine.getOrCreateProduct = function (design) {
    const s = engine.state;
    let p = s.products.find(x => x.designId === design.id && x.active);
    if (p) return p;
    p = s.products.find(x => x.designId === design.id && !x.active && !x.discontinued);
    if (p) return p;
    p = { id: uid('prod'), designId: design.id, name: design.name, type: design.type, price: Math.round(engine.deviceCost(design) * 1.6), units: 0, sold: 0, revenue: 0, launchedDay: null, momentum: 1.2, review: 60, active: false, discontinued: false, campaign: 0, segment: design.segment || 'mid', generation: design.generation || 1, model: design.model || design.name };
    s.products.push(p);
    return p;
  };

  engine.launchProduct = function (designId, price, regions) {
    const s = engine.state;
    const d = s.designs.find(x => x.id === designId);
    if (!d) return { ok: false, error: 'Design not found' };
    price = Math.round(Number(price));
    if (!Number.isFinite(price) || price < 1) return { ok: false, error: 'Price must be at least $1' };
    const selectedRegions = Array.isArray(regions) ? regions.filter(id => s.regionsUnlocked.includes(id)) : [...s.regionsUnlocked];
    if (!selectedRegions.length) return { ok: false, error: 'Select at least one launch region' };
    const existing = s.products.find(p => p.designId === designId && p.active);
    if (existing) {
      existing.price = price;
      existing.regions = selectedRegions;
      engine.notify('📦', `${d.name} price updated to $${price}`, 'info');
      return { ok: true, product: existing };
    }
    const p = s.products.find(x => x.designId === designId && !x.discontinued) || engine.getOrCreateProduct(d);
    p.price = price;
    p.regions = selectedRegions;
    p.active = true;
    p.discontinued = false;
    p.discontinuedDay = null;
    p.momentum = 1.6;
    p.launchedDay = s.time.day;
    engine.notify('🚀', `${d.name} launched at $${price}!`, 'success');
    return { ok: true, product: p };
  };

  engine.seasonalFactor = function () {
    const s = engine.state;
    if (s.marketEvent && s.marketEvent.id === 'holiday') return s.marketEvent.mult;
    return s.time.month === 11 || s.time.month === 12 ? 1.35 : 1;
  };

  engine.productBoost = function (p) {
    const s = engine.state;
    let boost = 0;
    const regions = p.regions && p.regions.length ? p.regions : s.regionsUnlocked;
    for (const c of s.campaigns) {
      if (c.productId && c.productId !== p.id) continue;
      if (c.regionId !== 'all' && !regions.includes(c.regionId)) continue;
      boost += c.boost * (c.daysLeft / 14);
    }
    const ev = s.marketEvent;
    if (ev && ev.playerBoost) boost += ev.playerBoost;
    return boost;
  };

  engine.tickSales = function () {
    const s = engine.state;
    const season = engine.seasonalFactor();
    const eventMult = s.marketEvent && !s.marketEvent.componentCost ? s.marketEvent.mult : 1;
    for (const typeKey of Object.keys(DATA.DEVICE_TYPES)) {
      const type = DATA.DEVICE_TYPES[typeKey];
      const pool = [];
      for (const comp of s.competitors) {
        for (const cp of comp.products) {
          if (cp.type !== typeKey || !cp.active) continue;
          pool.push({ isPlayer: false, value: cp.value, price: cp.price, brand: 45, momentum: cp.momentum });
        }
      }
      const playerProducts = s.products.filter(p => p.type === typeKey && p.active && p.units > 0);
      for (const p of playerProducts) {
        const design = s.designs.find(d => d.id === p.designId);
        const value = design ? engine.designValue(design) : 50;
        pool.push({ isPlayer: true, p, value, price: p.price, brand: 0, momentum: p.momentum, boost: engine.productBoost(p), seg: p.segment || 'mid' });
      }
      if (!pool.length) continue;
      const fairPrice = (v) => type.refPrice * (0.45 + (v / 100) * 1.15);
      const attrs = pool.map(e => {
        const brand = e.isPlayer ? (s.reputation / 100) * 55 : e.brand;
        const segCfg = e.isPlayer ? (DATA.SEGMENTS[e.seg] || DATA.SEGMENTS.mid) : null;
        const u = clamp(fairPrice(e.value) * (segCfg ? segCfg.fairMult : 1) / Math.max(1, e.price), 0.25, 2.4);
        let a = e.value * Math.pow(u, 1.35) * (0.55 + brand / 90) * e.momentum;
        if (e.isPlayer) {
          a *= (0.7 + s.reputation / 160);
          a *= (1 + (e.boost || 0) / 100);
        }
        return Math.max(a, 1);
      });
      const totalAttr = attrs.reduce((a, b) => a + b, 0);
      pool.forEach((e, i) => {
        const share = attrs[i] / totalAttr;
        if (!e.isPlayer) return;
        const p = e.p;
        const regions = p.regions && p.regions.length ? p.regions : s.regionsUnlocked;
        let demandToday = 0;
        for (const rid of regions) {
          const region = DATA.REGIONS.find(r => r.id === rid);
          if (!region) continue;
          const bias = (region.demandBias && region.demandBias[typeKey]) || 1;
          demandToday += type.baseDemand * region.pop * bias * season * eventMult * (0.5 + (s.regionBrand[rid] || 0) / 90);
        }
        const segCfg = DATA.SEGMENTS[e.seg] || DATA.SEGMENTS.mid;
        demandToday *= segCfg.demandMult;
        let units = Math.round(demandToday * share * p.momentum);
        const sold = Math.min(units, p.units);
        if (sold > 0) {
          p.units -= sold;
          p.sold += sold;
          const revenue = sold * p.price;
          s.money += revenue;
          s.finance.monthRevenue += revenue;
          s.totals.unitsSold += sold;
          s.totals.revenue += revenue;
          p.revenue += revenue;
          s.salesHistory.push({ day: s.time.day, month: s.time.month, year: s.time.year, type: typeKey, units: sold, revenue });
          if (s.salesHistory.length > 400) s.salesHistory.splice(0, s.salesHistory.length - 400);
          p.momentum = clamp(p.momentum + 0.015, 0.8, 1.5);
        }
        if (units > sold) p.momentum = clamp(p.momentum - 0.03, 0.7, 1.5);
        p.review = clamp(Math.round(50 + (e.value * 1.1 - (p.price / type.refPrice) * 42) + (s.reputation - 30) / 6), 5, 99);
      });
    }
    // reputation drift toward average review
    const actives = s.products.filter(p => p.active && p.sold > 20);
    if (actives.length) {
      const avg = actives.reduce((a, p) => a + p.review, 0) / actives.length;
      s.reputation = clamp(s.reputation + (avg - s.reputation) * 0.01, 1, 100);
    }
    // share history snapshot
    if (s.time.day % 5 === 0) {
      s.shareHistory.push({ day: s.time.day, m: s.time.month, y: s.time.year, share: engine.playerShare() });
      if (s.shareHistory.length > 120) s.shareHistory.shift();
    }
  };

  engine.playerShare = function (typeKey) {
    const s = engine.state;
    if (typeKey) {
      return engine.marketShareByType(typeKey).filter(e => e.player).reduce((a, e) => a + e.share, 0);
    }
    const types = Object.keys(DATA.DEVICE_TYPES);
    let sum = 0, count = 0;
    for (const t of types) {
      const entries = engine.marketShareByType(t);
      if (!entries.length) continue;
      sum += entries.filter(e => e.player).reduce((a, e) => a + e.share, 0);
      count++;
    }
    return count ? sum / count : 0;
  };

  engine.marketShareByType = function (typeKey) {
    const s = engine.state;
    const type = DATA.DEVICE_TYPES[typeKey];
    const season = engine.seasonalFactor();
    const entries = [];
    const fair = (v) => type.refPrice * (0.45 + (v / 100) * 1.15);
    for (const comp of s.competitors) {
      for (const cp of comp.products) {
        if (cp.type !== typeKey || !cp.active) continue;
        const u = clamp(fair(cp.value) / Math.max(1, cp.price), 0.25, 2.4);
        entries.push({ name: comp.name + ' ' + cp.name, attr: cp.value * Math.pow(u, 1.35) * (0.55 + 45 / 90) * cp.momentum, color: comp.color, player: false });
      }
    }
    for (const p of s.products.filter(p => p.type === typeKey && p.active && p.units + p.sold > 0)) {
      const design = s.designs.find(d => d.id === p.designId);
      const value = design ? engine.designValue(design) : 50;
      const segCfg = DATA.SEGMENTS[p.segment || 'mid'] || DATA.SEGMENTS.mid;
      const u = clamp(fair(value) * segCfg.fairMult / Math.max(1, p.price), 0.25, 2.4);
      entries.push({ name: p.name, attr: value * Math.pow(u, 1.35) * (0.55 + s.reputation / 90) * p.momentum, color: '#7c5cff', player: true });
    }
    const total = entries.reduce((a, e) => a + e.attr, 0) || 1;
    return entries.map(e => ({ ...e, share: e.attr / total }));
  };

  // ---------- competitors (Phase 8) ----------
  engine.tickCompetitors = function () {
    const s = engine.state;
    for (const comp of s.competitors) {
      comp.techLevel += 0.0035 * s.competitorSpeed * comp.aggression;
      comp.nextReleaseIn--;
      for (const cp of comp.products) cp.momentum = clamp(cp.momentum - 0.002, 0.75, 1.4);
      if (comp.nextReleaseIn <= 0) {
        comp.nextReleaseIn = Math.floor(rnd(40, 90) / comp.aggression);
        const typeKey = Math.random() < 0.55 ? comp.focus : pick(Object.keys(DATA.DEVICE_TYPES));
        const type = DATA.DEVICE_TYPES[typeKey];
        const value = clamp(Math.round(30 + (comp.techLevel - 1) * 26 + rnd(-5, 6)), 20, 96);
        const price = Math.round(type.refPrice * (0.5 + value / 100 * 0.95) * rnd(0.92, 1.05));
        comp.products.push({ id: uid('cp'), type: typeKey, name: `${pick(['Pro', 'Ultra', 'Max', 'Air', 'Neo', 'Prime', 'Elite', 'One'])} ${Math.floor(rnd(2, 12))}`, value, price, momentum: 1.3, active: true, releasedDay: s.time.day });
        comp.products = comp.products.filter(p => s.time.day - p.releasedDay < 220 || !p.active).slice(-6);
        comp.competitorReleases = (comp.competitorReleases || 0) + 1;
        if (engine.playerHas(typeKey)) engine.notify('🏁', `${comp.name} released a new ${type.name} (quality ${value})`, 'info');
      }
    }
  };

  engine.playerHas = function (typeKey) {
    return engine.state.products.some(p => p.type === typeKey && p.active);
  };

  // ---------- projects: chips, os, research (Phase 3/4/7) ----------
  engine.startChipProject = function (name, archId, cores, clock, nodeId, gpuTierId, family) {
    const s = engine.state;
    name = String(name || '').trim();
    cores = Math.round(Number(cores));
    clock = Number(clock);
    if (!name) return { ok: false, error: 'Chip name required' };
    if (!Number.isFinite(cores) || cores < 1 || cores > 64) return { ok: false, error: 'Cores must be between 1 and 64' };
    if (!Number.isFinite(clock) || clock < 0.1 || clock > 10) return { ok: false, error: 'Clock must be between 0.1 and 10 GHz' };
    const arch = DATA.CPU_ARCHS.find(a => a.id === archId);
    const node = DATA.CPU_NODES.find(n => n.id === nodeId);
    if (!arch || !node) return { ok: false, error: 'Invalid config' };
    if (node.tech > s.tech.processor + 1) return { ok: false, error: 'Requires better fabrication research' };
    const gpuTier = DATA.GPU_TIERS.find(g => g.id === (gpuTierId || 'none')) || DATA.GPU_TIERS[0];
    if (gpuTier.tech > s.tech.processor) return { ok: false, error: 'GPU tier requires better processor research' };
    const cost = Math.round((60000 + cores * 9000 + clock * 12000) * node.cost * arch.costMult * gpuTier.cost);
    if (s.money < cost) return { ok: false, error: 'Not enough money' };
    s.money -= cost;
    s.finance.monthRnD += cost;
    const fam = (family || '').trim() || name;
    const prior = s.chips.filter(c => c.family === fam).length;
    const learn = 1 - 0.05 * Math.min(3, prior);
    const days = Math.max(10, Math.round((25 + cores * 2 + (4 - node.tech) * 8 + gpuTier.tech * 4) * learn));
    s.chipProjects.push({ id: uid('chipdev'), name, family: fam, archId, cores, clock, nodeId, gpuTierId: gpuTier.id, days, progress: 0, cost });
    engine.notify('🔬', `Chip project started: ${name}`, 'info');
    return { ok: true };
  };

  engine.finishChip = function (proj) {
    const s = engine.state;
    const arch = DATA.CPU_ARCHS.find(a => a.id === proj.archId);
    const node = DATA.CPU_NODES.find(n => n.id === proj.nodeId);
    const gpuTier = DATA.GPU_TIERS.find(g => g.id === proj.gpuTierId) || DATA.GPU_TIERS[0];
    const famPrior = s.chips.filter(c => c.family === proj.family).length;
    const perf = clamp(Math.round(proj.cores * proj.clock * arch.perfMult * node.perf * 3.1 + gpuTier.perf * 0.08 + Math.min(4, famPrior)), 10, 99);
    const eff = clamp(Math.round(proj.clock / 4 * arch.effMult * node.eff * 60 + proj.cores * 1.5), 10, 99);
    const gpu = clamp(Math.round(gpuTier.perf + famPrior), 0, 99);
    const heat = clamp(Math.round(proj.cores * 2.4 + proj.clock * 7 * (2.05 - node.eff) + gpuTier.heat), 5, 100);
    const complexity = clamp(Math.round(proj.cores * 0.4 + proj.clock * 1.2 + node.cost * 1.5 + gpuTier.cost * 2), 1, 10);
    const chip = {
      id: uid('chip'), name: proj.name, family: proj.family || proj.name, arch: arch.name, node: node.name, cores: proj.cores, clock: proj.clock,
      perf, efficiency: eff, gpu, heat, complexity,
      quality: clamp(Math.round((perf + eff) / 2), 10, 99),
      appeal: clamp(Math.round(perf * 0.6 + 20 + gpu * 0.1), 10, 99),
      unitCost: Math.round((14 + proj.cores * 2.6 + proj.clock * 4.5) * node.cost * arch.costMult * gpuTier.cost * 0.9)
    };
    s.chips.push(chip);
    engine.notify('💾', `Chip completed: ${chip.name} — perf ${perf}, eff ${eff}, gpu ${gpu}`, 'success');
  };

  engine.startOsProject = function (name, budget, focus, compat) {
    const s = engine.state;
    name = String(name || '').trim();
    budget = Math.round(Number(budget));
    if (!name) return { ok: false, error: 'OS name required' };
    if (!Number.isFinite(budget) || budget < 1) return { ok: false, error: 'Budget must be positive' };
    if (!['ui', 'perf', 'security'].includes(focus)) return { ok: false, error: 'Invalid OS focus' };
    if (s.money < budget) return { ok: false, error: 'Not enough money' };
    const allTypes = Object.keys(DATA.DEVICE_TYPES);
    let compatList = Array.isArray(compat) ? compat.filter(t => DATA.DEVICE_TYPES[t]) : allTypes.slice();
    if (!compatList.length) return { ok: false, error: 'Select at least one device type' };
    if (compatList.length > allTypes.length) compatList = allTypes.slice();
    s.money -= budget;
    s.finance.monthRnD += budget;
    s.osProjects.push({ id: uid('osdev'), name, version: '1.0', budget, scope: clamp(Math.round(budget / 15000), 1, 8), focus, compat: compatList, ui: 0, perf: 0, security: 0, features: 0, bugs: Math.round(budget / 4000), progress: 0, daysNeeded: Math.round(budget / 2500) + (compatList.length - 1) * 4 });
    engine.notify('🧑‍💻', `OS project started: ${name} (${compatList.length}/${allTypes.length} device types)`, 'info');
    return { ok: true };
  };

  engine.assignProgrammer = function (empId, projectId) {
    const s = engine.state;
    const emp = s.employees.find(e => e.id === empId && e.role === 'programmer');
    if (!emp) return { ok: false, error: 'Programmer not found' };
    if (projectId && !s.osProjects.some(p => p.id === projectId)) return { ok: false, error: 'OS project not found' };
    emp.osProject = projectId || null;
    return { ok: true };
  };

  engine.osProjectPower = function (proj) {
    const s = engine.state;
    const programmers = s.employees.filter(e => e.role === 'programmer');
    const skill = (e) => e.skill * (0.5 + e.satisfaction / 200);
    const assigned = programmers.filter(e => e.osProject === proj.id).reduce((a, e) => a + skill(e), 0) * 1.2;
    const projects = Math.max(1, s.osProjects.length);
    const pool = programmers.filter(e => !e.osProject || !s.osProjects.some(p => p.id === e.osProject)).reduce((a, e) => a + skill(e), 0) / projects;
    return assigned + pool;
  };

  engine.releaseOs = function (proj) {
    const s = engine.state;
    const quality = clamp(Math.round(proj.perf * 0.3 + proj.ui * 0.25 + proj.features * 0.15 + (100 - proj.bugs) * 0.3 + (s.mods.osQuality || 0)), 5, 99);
    const os = { id: uid('osr'), name: proj.name, version: proj.version, quality, appeal: clamp(Math.round(quality * 0.6 + proj.ui * 0.4), 5, 99), licenseCost: Math.round(6 + proj.budget / 12000), bugs: proj.bugs, compat: (proj.compat || Object.keys(DATA.DEVICE_TYPES)).slice(), releasedDay: s.time.day };
    s.osReleases.push(os);
    s.osProjects = s.osProjects.filter(p => p.id !== proj.id);
    engine.notify('💽', `${os.name} ${os.version} released — quality ${quality}, ${os.compat.length} device types`, 'success');
    return os;
  };

  engine.licenseOs = function (osId) {
    const s = engine.state;
    const os = s.osReleases.find(o => o.id === osId);
    if (!os) return { ok: false, error: 'OS not found' };
    if (s.osLicenses.some(l => l.osId === osId)) return { ok: false, error: 'Already licensed' };
    if (os.quality < 55) return { ok: false, error: 'Quality 55+ required for licensing deals' };
    const monthly = Math.round(os.quality * 90 * (0.6 + os.compat.length * 0.12));
    s.osLicenses.push({ osId, osName: `${os.name} ${os.version}`, monthly, monthsLeft: 12 });
    s.competitors.forEach(c => { c.techLevel += 0.03; });
    engine.notify('📝', `${os.name} licensed to OEMs: $${monthly.toLocaleString()}/month for 12 months (competitors study your OS)`, 'success');
    return { ok: true, monthly };
  };

  engine.pushOsUpdate = function (osId, addType) {
    const s = engine.state;
    const os = s.osReleases.find(o => o.id === osId);
    if (!os) return { ok: false, error: 'OS not found' };
    const cost = 18000;
    if (s.money < cost) return { ok: false, error: 'Not enough money ($18,000)' };
    s.money -= cost;
    s.finance.monthRnD += cost;
    const vparts = os.version.split('.').map(Number);
    vparts[1] = (vparts[1] || 0) + 1;
    os.version = vparts.join('.');
    os.bugs = Math.max(0, Math.round(os.bugs * 0.55));
    os.quality = clamp(os.quality + 4, 5, 99);
    os.appeal = clamp(os.appeal + 3, 5, 99);
    let compatAdded = null;
    if (addType && DATA.DEVICE_TYPES[addType] && os.compat && !os.compat.includes(addType)) {
      os.compat.push(addType);
      compatAdded = DATA.DEVICE_TYPES[addType].name;
    }
    engine.notify('💽', `${os.name} updated to ${os.version} — quality ${os.quality}${compatAdded ? `, now supports ${compatAdded}` : ''}`, 'success');
    return { ok: true };
  };

  engine.tickProjects = function () {
    const s = engine.state;
    const rp = engine.researchPointsPerDay();
    // research points accumulate per category-agnostic pool
    s.research.total = (s.research.total || 0) + rp.total;
    for (const proj of [...s.research.active]) {
      proj.progress += rp.total;
      if (proj.progress >= proj.points) {
        engine.completeResearch(proj.id);
      }
    }
    for (const proj of [...s.chipProjects]) {
      proj.progress += 1;
      if (proj.progress >= proj.days) {
        s.chipProjects = s.chipProjects.filter(p => p.id !== proj.id);
        engine.finishChip(proj);
      }
    }
    const designRate = engine.designProgressPerDay();
    for (const proj of [...s.designProjects]) {
      proj.progress += designRate;
      if (proj.progress >= proj.days) {
        engine.completeDesign(proj);
      }
    }
    for (const proj of [...s.osProjects]) {
      const osPower = engine.osProjectPower(proj);
      proj.progress += osPower * 0.5;
      proj.ui += osPower * 0.02 * (proj.focus === 'ui' ? 1.6 : 1);
      proj.perf += osPower * 0.018 * (proj.focus === 'perf' ? 1.6 : 1);
      proj.security += osPower * 0.015 * (proj.focus === 'security' ? 1.6 : 1);
      proj.features += osPower * 0.02;
      proj.bugs = Math.max(0, proj.bugs - osPower * 0.02 * (proj.focus === 'security' ? 1.4 : 1));
      if (proj.progress >= proj.daysNeeded) {
        engine.releaseOs(proj);
      }
    }
  };

  engine.researchPointsPerDay = function () {
    const s = engine.state;
    const staff = s.employees.filter(e => e.role === 'engineer' || e.role === 'researcher');
    let base = staff.reduce((a, e) => a + e.skill / 40 * (0.5 + e.satisfaction / 200) * (DATA.EMPLOYEE_ROLES[e.role].research || 1), 0);
    base *= (1 + (s.mods.researchSpeed || 0));
    const managers = s.employees.filter(e => e.role === 'manager').length;
    base *= (1 + managers * 0.04);
    return { total: +base.toFixed(2) };
  };

  // ---------- research tree ----------
  engine.researchState = function (nodeId) {
    const s = engine.state;
    const node = DATA.RESEARCH.find(n => n.id === nodeId);
    if (!node) return 'unknown';
    if (s.research.unlocked.includes(nodeId)) return 'done';
    if (s.research.active.some(p => p.id === nodeId)) return 'active';
    if (!node.req.every(r => s.research.unlocked.includes(r))) return 'locked';
    return 'available';
  };

  engine.startResearch = function (nodeId) {
    const s = engine.state;
    const node = DATA.RESEARCH.find(n => n.id === nodeId);
    const st = engine.researchState(nodeId);
    if (st !== 'available') return { ok: false, error: 'Not available' };
    if (node.staff) {
      for (const [role, min] of Object.entries(node.staff)) {
        const have = s.employees.filter(e => e.role === role).length;
        if (have < min) return { ok: false, error: `Requires ${min} ${DATA.EMPLOYEE_ROLES[role].name}${min > 1 ? 's' : ''} (have ${have})` };
      }
    }
    if (s.money < node.money) return { ok: false, error: 'Not enough money' };
    s.money -= node.money;
    s.finance.monthRnD += node.money;
    s.research.active.push({ id: nodeId, progress: 0, points: node.points });
    engine.notify('🔬', `Research started: ${node.name}`, 'info');
    return { ok: true };
  };

  engine.rushResearch = function (nodeId) {
    const s = engine.state;
    const proj = s.research.active.find(p => p.id === nodeId);
    if (!proj) return { ok: false, error: 'Not in progress' };
    const remaining = Math.ceil(proj.points - proj.progress);
    const cost = remaining * 250;
    if (s.money < cost) return { ok: false, error: `Rush costs $${cost.toLocaleString()}` };
    s.money -= cost;
    s.finance.monthRnD += cost;
    proj.progress = proj.points;
    engine.notify('⚡', `Research rushed: ${DATA.RESEARCH.find(n => n.id === nodeId).name} (−$${cost.toLocaleString()})`, 'info');
    return { ok: true, cost };
  };

  engine.completeResearch = function (nodeId) {
    const s = engine.state;
    const node = DATA.RESEARCH.find(n => n.id === nodeId);
    s.research.active = s.research.active.filter(p => p.id !== nodeId);
    s.research.unlocked.push(nodeId);
    if (node.tech) for (const [cat, lvl] of Object.entries(node.tech)) s.tech[cat] = Math.max(s.tech[cat] || 1, lvl);
    if (node.mods) for (const [k, v] of Object.entries(node.mods)) s.mods[k] = (s.mods[k] || 0) + v;
    engine.notify('🏆', `Research complete: ${node.name}`, 'success');
  };

  // ---------- employees (Phase 6) ----------
  engine.rollCandidates = function () {
    const s = engine.state;
    s.candidates = [];
    const roles = Object.keys(DATA.EMPLOYEE_ROLES);
    const guaranteed = ['engineer', 'researcher', 'worker'];
    const chosen = [...guaranteed, ...Array.from({ length: 3 }, () => pick(roles))];
    for (const role of chosen) {
      const skill = Math.round(rnd(25, 92));
      const base = DATA.EMPLOYEE_ROLES[role].baseSalary;
      s.candidates.push({ id: uid('cand'), name: `${pick(DATA.FIRST_NAMES)} ${pick(DATA.LAST_NAMES)}`, role, skill, askSalary: Math.round(base * (0.55 + skill / 90) / 100) * 100, exp: Math.round(rnd(0, 8)) });
    }
  };

  engine.hire = function (candidateId, regionId, factoryId) {
    const s = engine.state;
    const c = s.candidates.find(x => x.id === candidateId);
    if (!c) return { ok: false, error: 'Gone' };
    const region = DATA.REGIONS.find(r => r.id === (regionId || 'asia')) || DATA.REGIONS.find(r => r.id === 'asia');
    const salaryAsk = Math.round(c.askSalary * region.wage / 100) * 100;
    const factory = factoryId ? s.factories.find(f => f.id === factoryId) : null;
    if (c.role === 'worker' && factoryId && !factory) return { ok: false, error: 'Factory not found' };
    const employee = { id: uid('emp'), name: c.name, role: c.role, skill: c.skill, exp: c.exp, salary: salaryAsk, satisfaction: 70, level: 1, factoryId: c.role === 'worker' ? (factory ? factory.id : null) : null };
    s.employees.push(employee);
    s.candidates = s.candidates.filter(x => x.id !== candidateId);
    engine.notify('🤝', `Hired ${c.name} (${DATA.EMPLOYEE_ROLES[c.role].name}) at $${salaryAsk}/mo`, 'info');
    return { ok: true, employee };
  };

  engine.hireWorkerBatch = function (factoryId, count) {
    const s = engine.state;
    const f = s.factories.find(x => x.id === factoryId);
    if (!f) return { ok: false, error: 'No factory' };
    count = Math.floor(Number(count));
    if (!Number.isFinite(count) || count < 1 || count > 1000) return { ok: false, error: 'Worker count must be between 1 and 1,000' };
    const region = DATA.REGIONS.find(r => r.id === f.region);
    for (let i = 0; i < count; i++) {
      const skill = Math.round(rnd(30, 80));
      s.employees.push({ id: uid('emp'), name: `${pick(DATA.FIRST_NAMES)} ${pick(DATA.LAST_NAMES)}`, role: 'worker', skill, exp: Math.round(rnd(0, 5)), salary: Math.round(DATA.EMPLOYEE_ROLES.worker.baseSalary * region.wage / 100) * 100, satisfaction: 70, level: 1, factoryId });
    }
    engine.notify('🏭', `${count} workers hired for ${f.name}`, 'info');
    return { ok: true };
  };

  engine.fire = function (empId) {
    const s = engine.state;
    const e = s.employees.find(x => x.id === empId);
    if (!e) return { ok: false, error: 'Not found' };
    s.employees = s.employees.filter(x => x.id !== empId);
    s.reputation = clamp(s.reputation - 0.4, 1, 100);
    engine.notify('👋', `${e.name} was let go`, 'info');
    return { ok: true };
  };

  engine.train = function (empId) {
    const s = engine.state;
    const e = s.employees.find(x => x.id === empId);
    if (!e) return { ok: false, error: 'Not found' };
    const cost = 3000 + e.skill * 60;
    if (s.money < cost) return { ok: false, error: `Not enough money ($${cost.toLocaleString()})` };
    s.money -= cost;
    s.finance.monthRnD += cost;
    e.skill = clamp(e.skill + Math.round(rnd(3, 8)), 0, 99);
    e.satisfaction = clamp(e.satisfaction + 4, 0, 100);
    engine.notify('🎓', `${e.name} trained — skill now ${e.skill}`, 'success');
    return { ok: true };
  };

  engine.raise = function (empId, pct) {
    const s = engine.state;
    const e = s.employees.find(x => x.id === empId);
    if (!e) return { ok: false, error: 'Not found' };
    pct = Number(pct);
    if (!Number.isFinite(pct) || pct <= 0 || pct > 1) return { ok: false, error: 'Raise must be between 0% and 100%' };
    e.salary = Math.round(e.salary * (1 + pct));
    e.satisfaction = clamp(e.satisfaction + pct * 160, 0, 100);
    return { ok: true };
  };

  engine.tickEmployees = function () {
    const s = engine.state;
    const managers = s.employees.filter(e => e.role === 'manager').length;
    const staff = s.employees.length || 1;
    const mgrRatio = managers / staff;
    for (const e of s.employees) {
      let drift = 0.15;
      if (mgrRatio < 0.04) drift += 0.25;
      if (e.role === 'worker' && e.factoryId && !s.factories.some(f => f.id === e.factoryId)) drift += 1;
      e.satisfaction = clamp(e.satisfaction - drift * (1 - Math.min(mgrRatio * 8, 0.7)), 0, 100);
      if (e.satisfaction < 25 && Math.random() < 0.01) {
        s.employees = s.employees.filter(x => x.id !== e.id);
        engine.notify('🚪', `${e.name} quit (low satisfaction)`, 'warn');
      }
    }
  };

  // ---------- factories (Phase 5) ----------
  engine.buildFactory = function (regionId, name, lines, layoutId) {
    const s = engine.state;
    const region = DATA.REGIONS.find(r => r.id === regionId);
    const layoutKey = DATA.FACTORY_LAYOUTS[layoutId] ? layoutId : 'balanced';
    const layout = DATA.FACTORY_LAYOUTS[layoutKey];
    lines = Math.round(Number(lines));
    if (!Number.isFinite(lines) || lines < 1 || lines > 6) return { ok: false, error: 'Lines must be between 1 and 6' };
    if (!region) return { ok: false, error: 'No region' };
    if (!s.regionsUnlocked.includes(regionId)) return { ok: false, error: 'Region not unlocked' };
    const cost = Math.round((180000 + lines * 60000) * region.factoryCostMult * layout.costMult);
    if (s.money < cost) return { ok: false, error: `Not enough money ($${cost.toLocaleString()})` };
    s.money -= cost;
    s.factories.push({ id: uid('fac'), name, region: regionId, lines, layout: layoutKey, unitsPerLine: Math.round(220 * layout.unitsMult), efficiency: 1, upkeep: Math.round(cost * 0.008 * layout.upkeepMult), jobs: [], upgrades: 0, qc: 0 });
    engine.notify('🏭', `${name} built in ${region.name} ($${cost.toLocaleString()})`, 'success');
    return { ok: true };
  };

  engine.setFactoryLayout = function (factoryId, layoutId) {
    const s = engine.state;
    const f = s.factories.find(item => item.id === factoryId);
    if (!f) return { ok: false, error: 'Factory not found.' };
    const next = DATA.FACTORY_LAYOUTS[layoutId];
    if (!next) return { ok: false, error: 'Unknown factory layout.' };
    if ((f.layout || 'balanced') === layoutId) return { ok: false, error: 'Factory already uses this layout.' };
    const current = DATA.FACTORY_LAYOUTS[f.layout || 'balanced'];
    const region = DATA.REGIONS.find(r => r.id === f.region);
    const cost = Math.round(50000 * (region ? region.factoryCostMult : 1));
    if (s.money < cost) return { ok: false, error: 'Not enough cash to retool this factory.' };
    const baseUnits = 220 + (f.upgrades || 0) * 80;
    s.money -= cost;
    f.layout = layoutId;
    f.unitsPerLine = Math.round(baseUnits * next.unitsMult);
    f.upkeep = Math.max(0, Math.round(f.upkeep * next.upkeepMult / current.upkeepMult));
    engine.notify('🏭', `${f.name}: retooled to ${next.name} layout ($${cost.toLocaleString()})`, 'success');
    return { ok: true };
  };

  engine.upgradeFactory = function (factoryId) {
    const s = engine.state;
    const f = s.factories.find(x => x.id === factoryId);
    if (!f) return { ok: false, error: 'Factory not found' };
    if ((f.upgrades || 0) >= 5) return { ok: false, error: 'Fully upgraded' };
    const region = DATA.REGIONS.find(r => r.id === f.region);
    const cost = Math.round(120000 * region.factoryCostMult * (1 + 0.5 * (f.upgrades || 0)));
    if (s.money < cost) return { ok: false, error: `Not enough money ($${cost.toLocaleString()})` };
    s.money -= cost;
    f.upgrades = (f.upgrades || 0) + 1;
    const layout = DATA.FACTORY_LAYOUTS[f.layout || 'balanced'];
    f.unitsPerLine += Math.round(80 * layout.unitsMult);
    f.upkeep += Math.round(cost * 0.008);
    engine.notify('🏭', `${f.name}: upgraded to +${f.unitsPerLine} u/line ($${cost.toLocaleString()})`, 'success');
    return { ok: true };
  };

  engine.repairFactory = function (factoryId) {
    const s = engine.state;
    const f = s.factories.find(x => x.id === factoryId);
    if (!f) return { ok: false, error: 'Factory not found' };
    if (f.efficiency >= 0.99) return { ok: false, error: 'No maintenance needed' };
    const region = DATA.REGIONS.find(r => r.id === f.region);
    const cost = Math.max(10000, Math.round((1 - f.efficiency) * 100000 * region.factoryCostMult));
    if (s.money < cost) return { ok: false, error: `Not enough money ($${cost.toLocaleString()})` };
    s.money -= cost;
    f.efficiency = 1;
    f.maintWarned = false;
    engine.notify('🔧', `${f.name}: maintenance complete — efficiency 100% ($${cost.toLocaleString()})`, 'success');
    return { ok: true, cost };
  };

  engine.investQC = function (factoryId) {
    const s = engine.state;
    const f = s.factories.find(x => x.id === factoryId);
    if (!f) return { ok: false, error: 'Factory not found' };
    if ((f.qc || 0) >= 3) return { ok: false, error: 'Quality control fully invested' };
    const region = DATA.REGIONS.find(r => r.id === f.region);
    const cost = Math.round(60000 * ((f.qc || 0) + 1) * region.factoryCostMult);
    if (s.money < cost) return { ok: false, error: `Not enough money ($${cost.toLocaleString()})` };
    s.money -= cost;
    f.qc = (f.qc || 0) + 1;
    engine.notify('🔍', `${f.name}: quality control level ${f.qc} — ${(engine.defectRate(f) * 100).toFixed(1)}% defect rate ($${cost.toLocaleString()})`, 'success');
    return { ok: true };
  };

  engine.warehouseCap = function () {
    const s = engine.state;
    return 25000 + s.factories.length * 10000 + (s.warehouseExtra || 0);
  };

  engine.inventoryTotal = function () {
    return Object.values(engine.state.inventory).reduce((a, v) => a + v, 0);
  };

  engine.expandWarehouse = function () {
    const s = engine.state;
    const cost = 80000;
    if (s.money < cost) return { ok: false, error: `Not enough money ($${cost.toLocaleString()})` };
    s.money -= cost;
    s.warehouseExtra = (s.warehouseExtra || 0) + 10000;
    engine.notify('📦', `Warehouse expanded — capacity now ${engine.warehouseCap().toLocaleString()} units`, 'success');
    return { ok: true };
  };

  engine.addLine = function (factoryId) {
    const s = engine.state;
    const f = s.factories.find(x => x.id === factoryId);
    if (!f) return { ok: false, error: 'Factory not found' };
    const region = DATA.REGIONS.find(r => r.id === f.region);
    const cost = Math.round(60000 * region.factoryCostMult);
    if (s.money < cost) return { ok: false, error: `Not enough money ($${cost.toLocaleString()})` };
    s.money -= cost;
    f.lines++;
    f.upkeep += Math.round(cost * 0.008);
    engine.notify('🏭', `${f.name}: line added (now ${f.lines})`, 'success');
    return { ok: true };
  };

  // ---------- marketing (Phase 9) ----------
  engine.startCampaign = function (campaignId, regionId, productId) {
    const s = engine.state;
    const c = DATA.CAMPAIGNS.find(x => x.id === campaignId);
    if (!c) return { ok: false, error: 'No campaign' };
    if (regionId && regionId !== 'all' && !s.regionsUnlocked.includes(regionId)) return { ok: false, error: 'Region not unlocked' };
    if (productId && !s.products.some(p => p.id === productId && p.active)) return { ok: false, error: 'Product not found' };
    const marketers = s.employees.filter(e => e.role === 'marketer');
    const eff = 1 + marketers.reduce((a, e) => a + e.skill * (0.5 + e.satisfaction / 200) / 300, 0) + (s.mods.marketingEffect || 0);
    const cost = Math.round(c.costPerDay * c.days);
    if (s.money < cost) return { ok: false, error: `Not enough money ($${cost.toLocaleString()})` };
    s.money -= cost;
    s.finance.monthMarketing += cost;
    s.campaigns.push({ id: uid('camp'), campaignId, regionId: regionId || 'all', productId: productId || null, daysLeft: c.days, boost: c.boost * eff });
    engine.notify('📣', `${c.name} started (${c.days} days)`, 'info');
    return { ok: true };
  };

  engine.tickMarketing = function () {
    const s = engine.state;
    for (const c of s.campaigns) {
      c.daysLeft--;
      if (c.regionId !== 'all') s.regionBrand[c.regionId] = clamp((s.regionBrand[c.regionId] || 0) + 0.5, 0, 100);
      if (c.productId) {
        const p = s.products.find(x => x.id === c.productId);
        if (p) p.momentum = clamp(p.momentum + 0.01, 0.8, 1.6);
      }
    }
    s.campaigns = s.campaigns.filter(c => c.daysLeft > 0);
    for (const rid of Object.keys(s.regionBrand)) s.regionBrand[rid] = clamp(s.regionBrand[rid] - 0.02, 0, 100);
  };

  engine.activeCampaignBoost = function () {
    const s = engine.state;
    return s.campaigns.reduce((a, c) => a + c.boost * (c.daysLeft / 14), 0);
  };

  // ---------- events (Phase 8) ----------
  engine.triggerMarketEvent = function (eventId) {
    const ev = DATA.EVENTS.find(item => item.id === eventId);
    if (!ev) return { ok: false, error: 'Unknown market event.' };
    const s = engine.state;
    s.marketEvent = { ...ev, daysLeft: ev.days };
    s.totals.marketEvents = (s.totals.marketEvents || 0) + 1;
    engine.notify(ev.id === 'recession' || ev.id === 'shortage' || ev.id === 'trade_war' ? '📉' : '📈', `${ev.name}: ${ev.text}`, ev.playerBoost || ev.mult > 1 ? 'success' : 'warn');
    engine.checkAchievements();
    return { ok: true };
  };

  engine.tickEvents = function () {
    const s = engine.state;
    if (s.marketEvent) {
      s.marketEvent.daysLeft--;
      if (s.marketEvent.daysLeft <= 0) {
        engine.notify('🌤️', `${s.marketEvent.name} ended`, 'info');
        s.marketEvent = null;
      }
      return;
    }
    if (Math.random() < 0.006) {
      engine.triggerMarketEvent(pick(DATA.EVENTS).id);
    }
  };

  // ---------- world (Phase 11) ----------
  engine.unlockRegion = function (regionId) {
    const s = engine.state;
    const r = DATA.REGIONS.find(x => x.id === regionId);
    if (!r) return { ok: false, error: 'Region not found' };
    if (s.regionsUnlocked.includes(regionId)) return { ok: false, error: 'Already unlocked' };
    const cost = Math.round(r.unlockCost * (1 - (s.mods.unlockRegionDiscount || 0)));
    if (s.money < cost) return { ok: false, error: `Not enough money ($${cost.toLocaleString()})` };
    s.money -= cost;
    s.regionsUnlocked.push(regionId);
    s.regionBrand[regionId] = 8;
    engine.notify('🌍', `Expanded into ${r.name}!`, 'success');
    return { ok: true };
  };

  // ---------- finance (Phase 10) ----------
  engine.takeLoan = function (amount) {
    const s = engine.state;
    amount = Math.round(Number(amount));
    if (!Number.isFinite(amount) || amount < 1000) return { ok: false, error: 'Loan amount must be at least $1,000' };
    const debt = s.finance.loans.reduce((a, l) => a + l.remaining, 0);
    if (debt + amount > DATA.LOAN.maxDebt) return { ok: false, error: 'Debt limit reached' };
    s.money += amount;
    s.finance.loans.push({ id: uid('loan'), principal: amount, remaining: amount, rate: DATA.LOAN.rate, monthsLeft: DATA.LOAN.termDays / 30 });
    engine.notify('🏦', `Loan taken: $${amount.toLocaleString()} at 7% APR`, 'info');
    return { ok: true };
  };

  engine.repayLoan = function (loanId) {
    const s = engine.state;
    const l = s.finance.loans.find(x => x.id === loanId);
    if (!l) return { ok: false, error: 'Not found' };
    if (s.money < l.remaining) return { ok: false, error: 'Not enough money' };
    s.money -= l.remaining;
    s.finance.loans = s.finance.loans.filter(x => x.id !== loanId);
    engine.notify('🏦', `Loan repaid: $${Math.round(l.remaining).toLocaleString()}`, 'success');
    return { ok: true };
  };

  engine.monthClose = function () {
    const s = engine.state;
    const f = s.finance;
    const salaries = s.employees.reduce((a, e) => a + e.salary, 0);
    const upkeep = s.factories.reduce((a, x) => a + x.upkeep, 0);
    let interest = 0, principalPaid = 0;
    const termMonths = Math.max(1, DATA.LOAN.termDays / 30);
    for (const l of f.loans) {
      const interestCharge = Math.round(l.remaining * (l.rate / 12));
      const principalPayment = Math.min(l.remaining, Math.round(l.principal / termMonths));
      l.remaining = Math.max(0, l.remaining - principalPayment);
      l.monthsLeft = Math.max(0, (l.monthsLeft || termMonths) - 1);
      interest += interestCharge;
      principalPaid += principalPayment;
      if (l.remaining < 1) l.remaining = 0;
    }
    f.loans = f.loans.filter(l => l.remaining > 0);
    const licensing = s.osLicenses.reduce((a, L) => a + L.monthly, 0);
    s.money += licensing;
    const gross = f.monthRevenue + licensing - f.monthCOGS - f.monthMarketing - f.monthRnD - salaries - upkeep - interest;
    let tax = 0;
    f.quarterProfit += gross;
    if (s.time.month % 3 === 0 && f.quarterProfit > 0) {
      tax = Math.round(f.quarterProfit * 0.19);
      f.quarterProfit = 0;
    }
    s.money -= salaries + upkeep + interest + tax + principalPaid;
    f.monthSalaries = salaries; f.monthInterest = Math.round(interest); f.monthTax = tax;
    f.history.push({
      label: `${s.time.year}-${String(s.time.month).padStart(2, '0')}`,
      revenue: Math.round(f.monthRevenue), cogs: Math.round(f.monthCOGS),
      licensing: Math.round(licensing),
      marketing: Math.round(f.monthMarketing), rnd: Math.round(f.monthRnD),
      salaries: Math.round(salaries), upkeep: Math.round(upkeep),
      interest: Math.round(interest), tax, debtPrincipal: Math.round(principalPaid), profit: Math.round(gross - tax)
    });
    if (f.history.length > 36) f.history.shift();
    if (gross - tax < 0 && s.money < salaries * 2) engine.notify('💸', 'Cash reserves are running low!', 'warn');
    if (s.money < 0 && !f.loans.length) engine.notify('🏦', 'Negative balance — consider a loan', 'warn');
    f.monthRevenue = 0; f.monthCOGS = 0; f.monthMarketing = 0; f.monthRnD = 0;
    for (const f of s.factories) {
      f.efficiency = clamp(Math.round((f.efficiency - 0.04) * 100) / 100, 0.55, 1);
      if (f.efficiency <= 0.65 && !f.maintWarned) {
        f.maintWarned = true;
        engine.notify('🔧', `${f.name}: efficiency ${Math.round(f.efficiency * 100)}% — schedule maintenance`, 'warn');
      }
    }
    for (const L of s.osLicenses) L.monthsLeft--;
    s.osLicenses = s.osLicenses.filter(L => {
      if (L.monthsLeft <= 0) { engine.notify('📝', `${L.osName} licensing deal ended`, 'info'); return false; }
      return true;
    });
    engine.rollCandidates();
    s.valuationHistory.push({ label: engine.dateLabel(), value: engine.valuation() });
    if (s.valuationHistory.length > 36) s.valuationHistory.shift();
    s.time.monthClosed = true;
    engine.emit('month');
  };

  engine.inventoryValue = function () {
    const s = engine.state;
    return Object.entries(s.inventory).reduce((a, [cid, qty]) => {
      const comp = engine.componentById(cid);
      return a + (comp ? comp.cost * qty : 0);
    }, 0);
  };

  engine.valuation = function () {
    const s = engine.state;
    const stock = s.products.reduce((a, p) => a + p.units * p.price * 0.55, 0);
    const debt = s.finance.loans.reduce((a, l) => a + l.remaining, 0);
    const brand = Object.values(s.regionBrand).reduce((a, b) => a + b, 0) * 4000;
    return Math.max(0, Math.round(s.money + engine.inventoryValue() + stock + brand - debt));
  };

  engine.companyTier = function () {
    const v = engine.valuation();
    if (v < 1e6) return { name: 'Garage Startup', icon: '🛠️', next: 1000000 };
    if (v < 5e6) return { name: 'Rising Brand', icon: '🌱', next: 5000000 };
    if (v < 25e6) return { name: 'Market Player', icon: '📈', next: 25000000 };
    if (v < 100e6) return { name: 'Tech Leader', icon: '🏙️', next: 100000000 };
    if (v < 500e6) return { name: 'Global Corporation', icon: '🌐', next: 500000000 };
    return { name: 'Tech Empire', icon: '👑', next: null };
  };

  // ---------- advisor: what should I do next? ----------
  engine.suggestions = function () {
    const s = engine.state;
    if (!s) return [];
    const out = [];
    const active = s.products.filter(p => p.active);
    const factory = s.factories[0];
    const assigned = factory ? s.employees.filter(e => e.role === 'worker' && e.factoryId === factory.id) : [];
    const price = n => '$' + Math.round(n).toLocaleString();

    if (s.money < 15000) {
      out.push({ id: 'low-cash', icon: '💰', severity: 'critical', text: 'Cash is critically low (' + price(s.money) + ') — cut costs or take a loan in Finance.', view: 'finance' });
    }
    if (!s.designs.length && !s.designProjects.length) {
      out.push({ id: 'first-design', icon: '✏️', severity: 'critical', text: 'Your company has nothing to sell — start by designing a device in the Design Studio.', view: 'design' });
    } else if (!active.length) {
      out.push({ id: 'not-launched', icon: '🚀', severity: 'critical', text: 'You have a design but nothing on sale — launch it from the Products page.', view: 'products' });
    }
    if (active.length) {
      if (!factory) {
        out.push({ id: 'no-factory', icon: '🏭', severity: 'critical', text: 'Products sell only from stock, and stock comes from a factory — build one in Factories.', view: 'factories' });
      } else {
        if (!assigned.length) {
          out.push({ id: 'no-workers', icon: '👷', severity: 'critical', text: 'Your factory has no workers, so nothing gets built — hire Factory Workers in Employees (4 per production line).', view: 'employees' });
        }
        if (!factory.jobs.length && active.some(p => p.units <= 5)) {
          out.push({ id: 'no-jobs', icon: '📦', severity: 'critical', text: 'Shelves are empty and nothing is in production — start a production job in Factories.', view: 'factories' });
        }
      }
      if (engine.inventoryTotal() >= engine.warehouseCap()) {
        out.push({ id: 'warehouse-full', icon: '🏬', severity: 'warn', text: 'The warehouse is full — expand capacity in Factories or cut prices to move stock.', view: 'factories' });
      }
      const overpriced = active.find(p => {
        if (p.sold >= 20) return false;
        const d = s.designs.find(x => x.id === p.designId);
        if (!d) return false;
        const t = DATA.DEVICE_TYPES[d.type];
        const seg = DATA.SEGMENTS[p.segment] || DATA.SEGMENTS.mid;
        const fair = Math.round(t.refPrice * (0.45 + engine.designValue(d) / 100 * 1.15) * seg.fairMult);
        return p.price > fair * 1.15;
      });
      if (overpriced) {
        out.push({ id: 'overpriced-' + overpriced.id, icon: '🏷️', severity: 'warn', text: overpriced.name + ' is priced well above its suggested price — lower it to attract buyers.', view: 'products' });
      }
      if (!s.campaigns.some(c => c.daysLeft > 0)) {
        out.push({ id: 'no-marketing', icon: '📣', severity: 'info', text: 'No marketing is running — an active campaign gives your products a visible sales boost.', view: 'marketing' });
      }
    }
    if (!s.research.active.length && s.employees.some(e => e.role === 'researcher')) {
      out.push({ id: 'no-research', icon: '🔬', severity: 'info', text: 'Your researchers are idle — start a research project to unlock better components.', view: 'research' });
    }
    if (!s.designProjects.length && active.length) {
      out.push({ id: 'next-gen', icon: '✨', severity: 'info', text: 'Nothing is in development — design the next generation before sales taper off.', view: 'design' });
    }
    if (s.marketEvent) {
      out.push({ id: 'active-event-' + s.marketEvent.id, icon: '🌐', severity: 'info', text: s.marketEvent.name + ' is active — review pricing, stock, and component costs in Market Intelligence.', view: 'market' });
    }
    const compact = s.factories.find(f => (f.layout || 'balanced') === 'compact');
    if (compact) {
      out.push({ id: 'compact-' + compact.id, icon: '⚙️', severity: 'info', text: compact.name + ' uses a Compact layout — retool it for higher output when cash allows.', view: 'factories' });
    }
    const rank = { critical: 0, warn: 1, info: 2 };
    return out.sort((a, b) => rank[a.severity] - rank[b.severity]).slice(0, 4);
  };


  // ---------- save system (Phase 13) ----------
  const SAVE_PREFIX = 'dtc-slot-';
  engine.listSaves = function () {
    const slots = [];
    for (let i = 1; i <= 3; i++) {
      const raw = localStorage.getItem(SAVE_PREFIX + i);
      slots.push({ slot: i, exists: !!raw, meta: raw ? safeParse(raw)?.meta : null });
    }
    const auto = localStorage.getItem(SAVE_PREFIX + 'auto');
    slots.push({ slot: 'auto', exists: !!auto, meta: auto ? safeParse(auto)?.meta : null });
    return slots;
  };

  function safeParse(raw) { try { return JSON.parse(raw); } catch (e) { return null; } }

  engine.saveTo = function (slot) {
    const s = engine.state;
    if (!s) return { ok: false, error: 'No game' };
    s.meta.savedAt = now();
    s.meta.version = DATA.SAVE_VERSION;
    try {
      localStorage.setItem(SAVE_PREFIX + slot, JSON.stringify(s));
      engine.emit('saved', { slot });
      return { ok: true };
    } catch (e) {
      return { ok: false, error: 'Save failed: ' + e.message };
  }
  };

  engine.autosave = function () {
    const r = engine.saveTo('auto');
    if (r.ok) engine.notify('💾', 'Autosaved', 'info');
  };

  engine.loadFrom = function (slot) {
    const raw = localStorage.getItem(SAVE_PREFIX + slot);
    if (!raw) return { ok: false, error: 'Empty slot' };
    const data = safeParse(raw);
    if (!data || !data.meta || !data.time || typeof data.money !== 'number') {
      localStorage.removeItem(SAVE_PREFIX + slot);
      return { ok: false, error: 'Corrupted save — removed' };
    }
    let migrated;
    try { migrated = engine.migrate(data); } catch (e) { return { ok: false, error: 'Incompatible save data' }; }
    if (!migrated) return { ok: false, error: 'Incompatible save' };
    engine.state = migrated;
    stateSeq = 0;
    engine.emit('state');
    engine.notify('📂', `Loaded save from ${new Date(migrated.meta.savedAt).toLocaleString()}`, 'success');
    return { ok: true };
  };

  engine.migrate = function (data) {
    let v = data.meta.version || 0;
    if (v > DATA.SAVE_VERSION) return null;
    const fixCalendar = (d) => {
      d.time.weekday = d.time.weekday || 0;
      const dim = engine.daysInMonth(d.time.year, d.time.month);
      if (d.time.day > dim) d.time.day = dim;
    };
    const migrations = {
      0: fixCalendar,
      1: fixCalendar,
      2: (d) => {
        d.designProjects = Array.isArray(d.designProjects) ? d.designProjects : [];
        for (const des of (d.designs || [])) {
          des.model = des.model || des.name;
          des.generation = des.generation || 1;
          des.appearance = des.appearance || 'classic';
          des.colors = Array.isArray(des.colors) ? des.colors : [];
          des.segment = des.segment || 'mid';
          des.power = des.power != null ? des.power : 45;
          des.batteryLife = des.batteryLife != null ? des.batteryLife : null;
        }
        for (const p of (d.products || [])) {
          p.segment = p.segment || 'mid';
          p.generation = p.generation || 1;
          p.model = p.model || p.name;
        }
      },
      3: (d) => {
        for (const chip of (d.chips || [])) {
          chip.family = chip.family || chip.name;
          chip.gpu = chip.gpu != null ? chip.gpu : clamp(Math.round((chip.perf || 40) * 0.3), 0, 60);
          chip.heat = chip.heat != null ? chip.heat : clamp(Math.round(25 + (chip.cores || 4) * 2 + (chip.clock || 2) * 6), 10, 100);
          chip.complexity = chip.complexity != null ? chip.complexity : 5;
        }
        for (const proj of (d.chipProjects || [])) {
          proj.family = proj.family || proj.name;
          proj.gpuTierId = proj.gpuTierId || 'none';
        }
      },
      4: (d) => {
        const allTypes = Object.keys(DATA.DEVICE_TYPES);
        for (const os of (d.osReleases || [])) os.compat = Array.isArray(os.compat) && os.compat.length ? os.compat : allTypes.slice();
        for (const proj of (d.osProjects || [])) proj.compat = Array.isArray(proj.compat) && proj.compat.length ? proj.compat : allTypes.slice();
        d.osLicenses = Array.isArray(d.osLicenses) ? d.osLicenses : [];
      },
      5: (d) => {
        d.tech = d.tech || {};
        d.tech.cooling = d.tech.cooling || 1;
      },
      6: (d) => {
        for (const f of (d.factories || [])) {
          f.upgrades = f.upgrades || 0;
          f.qc = f.qc || 0;
          f.maintWarned = false;
        }
        d.warehouseExtra = d.warehouseExtra || 0;
      },
      7: (d) => {
        for (const e of (d.employees || [])) e.level = e.level || 1;
        for (const p of (d.products || [])) {
          p.discontinued = p.discontinued || (!p.active && p.launchedDay != null);
          p.launchedDay = p.launchedDay == null ? (p.active ? d.time.day : null) : p.launchedDay;
        }
      },
      8: (d) => {
        d.achievements = d.achievements && typeof d.achievements === 'object' ? d.achievements : {};
        d.achievementPoints = Number.isFinite(d.achievementPoints) ? d.achievementPoints : 0;
        d.totals = d.totals || {};
        d.meta.tutorialStep = Number.isFinite(d.meta.tutorialStep) ? d.meta.tutorialStep : 0;
        for (const design of (d.designs || [])) design.generation = design.generation || 1;
      }
    };
    while (v < DATA.SAVE_VERSION) {
      const step = migrations[v];
      if (!step) return null;
      step(data);
      v++;
      data.meta.version = v;
    }
    data.meta.version = DATA.SAVE_VERSION;
    data.time.paused = true;
    return data;
  };

  engine.deleteSave = function (slot) {
    localStorage.removeItem(SAVE_PREFIX + slot);
  };

  window.DT_ENGINE = engine;
})();
