/* Device Tycoon — save system v2: slots, autosave, versioning, integrity, migration, export/import. */
'use strict';
var SAVE = {};
SAVE.PREFIX = 'device-tycoon-v2-';
SAVE.LEGACY_KEY = 'device-tycoon';
SAVE.LEGACY_FLAG = 'device-tycoon-legacy-used';

SAVE.slots = function () {
  var out = [];
  for (var i = 1; i <= 3; i++) {
    var raw = null;
    try { raw = localStorage.getItem(SAVE.PREFIX + 'slot' + i); } catch (e) {}
    var meta = { slot: i, exists: false, name: '', date: '', ts: 0, ok: false };
    if (raw) {
      try {
        var s = JSON.parse(raw);
        if (s && s.version === 2 && s.company && s.date) { meta.exists = true; meta.name = s.company; meta.date = s.date.y + '-' + s.date.m + '-' + s.date.d; meta.ts = s.savedAt || 0; meta.ok = true; }
        else { meta.exists = true; meta.ok = false; }
      } catch (e) { meta.exists = true; meta.ok = false; }
    }
    out.push(meta);
  }
  return out;
};

SAVE.write = function (slot) {
  if (!S) return false;
  S.savedAt = Date.now();
  try { localStorage.setItem(SAVE.PREFIX + slot, JSON.stringify(S)); return true; } catch (e) { return false; }
};
SAVE.autosave = function () { return SAVE.write('auto'); };

SAVE.read = function (slot) {
  var raw = null;
  try { raw = localStorage.getItem(SAVE.PREFIX + slot); } catch (e) {}
  if (!raw) return null;
  try {
    var s = JSON.parse(raw);
    if (!s || s.version !== 2 || !s.company || !s.date || typeof s.cash !== 'number') return null;
    return s;
  } catch (e) { return null; }
};
SAVE.load = function (slot) {
  var s = SAVE.read(slot);
  if (s) { S = s; return true; }
  return false;
};
SAVE.del = function (slot) { try { localStorage.removeItem(SAVE.PREFIX + slot); } catch (e) {} };

/* Migrate the legacy idle-clicker save into starting capital (converted 100:1, capped). */
SAVE.consumeLegacy = function () {
  try {
    if (localStorage.getItem(SAVE.LEGACY_FLAG)) return 0;
    var raw = localStorage.getItem(SAVE.LEGACY_KEY);
    if (!raw) return 0;
    var old = JSON.parse(raw);
    var money = (old && typeof old.money === 'number') ? old.money : 0;
    var bonus = Math.min(2000000, Math.round(money / 100));
    localStorage.setItem(SAVE.LEGACY_FLAG, '1');
    return bonus;
  } catch (e) { return 0; }
};

SAVE.export = function () { return JSON.stringify(S); };
SAVE.import = function (json) {
  try {
    var s = JSON.parse(json);
    if (!s || s.version !== 2 || !s.company || !s.date) return false;
    S = s; return true;
  } catch (e) { return false; }
};