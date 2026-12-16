/* Device Tycoon — game state, save/load, versioning, migration. Exposes DT.state helpers. */
window.DT = window.DT || {};

DT.SAVE_VERSION = 3;
DT.SAVE_PREFIX = 'device-tycoon-v3-slot';
DT.AUTOSAVE_SLOT = 'auto';
DT.LEGACY_KEY = 'device-tycoon';

DT.SAVE_SLOTS = [DT.AUTOSAVE_SLOT, 'slot1', 'slot2', 'slot3'];

DT.freshState = function () {
  const s = {
    meta: { version: DT.SAVE_VERSION, created: 0, savedAt: 0, companyName: 'Nova Devices', started: false },
    time: { day: 1, month: 1, year: 2025, speed: 1, paused: true, dayCounter: 0 },
    company: {
      cash: 5_000_000,
      reputation: 50,
      valuation: 2_000_000,
      brandAwareness: 5,
      researchPoints: 0,
      loans: [],
      loanDebt: 0
    },
    market: {
      componentCostMult: 1, componentCostDays: 0,
      demandMult: 1, demandDays: 0,
      appealMult: 1, appealDays: 0,
      trend: null, trendDays: 0
    },
    products: [],
    designs: [],
    chips: [],
    chipProjects: [],
    osVersions: [],
    osProjects: [],
    research: { unlocked: [], active: null, progress: 0 },
    factories: [],
    inventory: { screens: 100, chips: 100, batteries: 100, casings: 100 },
    employees: [],
    candidates: [],
    campaigns: [],
    regions: { na: { office: true, distribution: false, factory: null } },
    competitors: [],
    finance: {
      ledger: [],
      month: { revenue: 0, cogs: 0, salaries: 0, research: 0, marketing: 0, factory: 0, other: 0, interest: 0 },
      year: { revenue: 0, cogs: 0, salaries: 0, research: 0, marketing: 0, factory: 0, other: 0, interest: 0, taxes: 0, profit: 0 },
      history: []
    },
    activity: [],
    milestones: [],
    alerts: [],
    ratingSamples: [],
    revenueSamples: []
  };
  DT.COMPETITOR_SEEDS.forEach(seed => {
    s.competitors.push({
      id: seed.id, name: seed.name, icon: seed.icon,
      cash: 5e6 + Math.random() * 5e6,
      techLevel: 5 + Math.random() * 5,
      aggression: seed.aggression, techSpeed: seed.techSpeed,
      share: 0, products: [], lastLaunchDay: 0
    });
  });
  return s;
};

DT.MONTH_DAYS = () => [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

DT.daysInMonth = function (year, month) {
  let d = DT.MONTH_DAYS()[month - 1];
  if (month === 2) {
    const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
    if (leap) d = 29;
  }
  return d;
};

DT.advanceDate = function (time) {
  time.day++;
  if (time.day > DT.daysInMonth(time.year, time.month)) {
    time.day = 1;
    time.month++;
    if (time.month > 12) { time.month = 1; time.year++; return 'year'; }
    return 'month';
  }
  return 'day';
};

DT.seasonOf = function (time) {
  const m = time.month;
  if (m === 12 || m <= 2) return DT.SEASONS[0];
  if (m <= 5) return DT.SEASONS[1];
  if (m <= 8) return DT.SEASONS[2];
  return DT.SEASONS[3];
};

DT.dateLabel = function (time) {
  const names = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return names[time.month - 1] + ' ' + time.day + ', ' + time.year;
};

DT.logActivity = function (s, icon, text) {
  s.activity.unshift({ d: DT.dateLabel(s.time), icon, text });
  if (s.activity.length > 120) s.activity.length = 120;
};

DT.addAlert = function (s, text, kind) {
  s.alerts.unshift({ text, kind: kind || 'info', day: s.time.dayCounter });
  if (s.alerts.length > 30) s.alerts.length = 30;
};

/* Ledger: single source of truth for money movement. kind is a category key. */
DT.LEDGER_KINDS = ['revenue', 'cogs', 'salaries', 'research', 'marketing', 'factory', 'other', 'interest', 'taxes', 'loan'];
DT.spend = function (s, kind, amount, note) {
  if (!(amount > 0)) return false;
  if (kind === 'loan' || kind === 'revenue') {
    s.company.cash += amount;
  } else {
    if (s.company.cash < amount) return false;
    s.company.cash -= amount;
  }
  const m = s.finance.month, y = s.finance.year;
  const bucket = k => { m[k] = (m[k] || 0) + amount; y[k] = (y[k] || 0) + amount; };
  bucket(kind);
  s.finance.ledger.unshift({ d: DT.dateLabel(s.time), kind, amount, note: note || '' });
  if (s.finance.ledger.length > 400) s.finance.ledger.length = 400;
  return true;
};

DT.canAfford = (s, amount) => s.company.cash >= amount;

/* Save/load with checksum + versioning */
DT.checksum = function (str) {
  let h = 5381;
  for (let i = 0; i < str.length; i++) h = ((h << 5) + h + str.charCodeAt(i)) | 0;
  return h.toString(36);
};

DT.serialize = function (state) {
  state.meta.savedAt = Date.now();
  state.meta.version = DT.SAVE_VERSION;
  const json = JSON.stringify(state);
  return JSON.stringify({ v: DT.SAVE_VERSION, sum: DT.checksum(json), data: json });
};

DT.deserialize = function (blob) {
  try {
    const wrap = JSON.parse(blob);
    if (!wrap || typeof wrap.data !== 'string') return { error: 'Malformed save file.' };
    if (wrap.sum !== DT.checksum(wrap.data)) return { error: 'Save data is corrupted (checksum mismatch).' };
    const state = JSON.parse(wrap.data);
    if (!state || !state.meta) return { error: 'Save data is unreadable.' };
    return { state: DT.migrate(state) };
  } catch (e) {
    return { error: 'Save could not be parsed: ' + e.message };
  }
};

DT.migrate = function (state) {
  if (!state.meta.version) state.meta.version = 1;
  if (!state.finance.year.taxes) state.finance.year.taxes = 0;
  if (!state.company.loanDebt) state.company.loanDebt = 0;
  if (!state.ratingSamples) state.ratingSamples = [];
  if (!state.revenueSamples) state.revenueSamples = [];
  state.meta.version = DT.SAVE_VERSION;
  return state;
};

DT.slotKey = slot => (slot === DT.AUTOSAVE_SLOT ? 'device-tycoon-v3-autosave' : DT.SAVE_PREFIX + slot);

DT.saveTo = function (slot) {
  try {
    localStorage.setItem(DT.slotKey(slot), DT.serialize(DT.state));
    return { ok: true };
  } catch (e) {
    return { error: 'Saving failed: ' + e.message };
  }
};

DT.loadFrom = function (slot) {
  const blob = localStorage.getItem(DT.slotKey(slot));
  if (!blob) return { error: 'Slot is empty.' };
  return DT.deserialize(blob);
};

DT.slotInfo = function (slot) {
  const blob = localStorage.getItem(DT.slotKey(slot));
  if (!blob) return null;
  try {
    const wrap = JSON.parse(blob);
    const meta = JSON.parse(wrap.data).meta;
    return { company: meta.companyName, date: meta.savedAt ? new Date(meta.savedAt).toLocaleString() : 'unknown', dayCounter: 0 };
  } catch (e) {
    return { company: '⚠ corrupted', date: '—' };
  }
};

DT.exportSave = function () {
  const blob = DT.serialize(DT.state);
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([blob], { type: 'application/json' }));
  a.download = 'device-tycoon-save.json';
  a.click();
  URL.revokeObjectURL(a.href);
};

DT.importSave = function (file, cb) {
  const r = new FileReader();
  r.onload = () => {
    const res = DT.deserialize(r.result);
    cb(res);
  };
  r.readAsText(file);
};

/* Legacy clicker save migration: convert banked money into starting bonus. */
DT.legacyBonus = function () {
  try {
    const raw = localStorage.getItem(DT.LEGACY_KEY);
    if (!raw) return 0;
    const old = JSON.parse(raw);
    const money = Math.max(0, Math.floor(old.money || 0));
    localStorage.removeItem(DT.LEGACY_KEY);
    return Math.min(2_000_000, money * 100);
  } catch (e) { return 0; }
};
