(function () {
  'use strict';

  const A = {};
  window.Arcade = A;
  const PROFILE_KEY = 'arcade-profile-v1';
  const DAILY_KEY = 'arcade-daily-v1';
  const AUDIO_KEY = 'arcade-audio-v1';
  const GAME_DEFS = {
    snake: { name: 'Snake', icon: '🐍', base: 100, unit: 'points' },
    tetris: { name: 'Tetris', icon: '🧱', base: 500, unit: 'points' },
    '2048': { name: '2048', icon: '🔢', base: 2048, unit: 'points' },
    breakout: { name: 'Breakout', icon: '🕹️', base: 500, unit: 'points' },
    mining: { name: 'Mining Tycoon', icon: '⛏️', base: 1000, unit: 'ore' }
  };
  const ACHIEVEMENTS = [
    { id: 'first_play', icon: '🎮', name: 'First move', description: 'Play any arcade game', target: 1, points: 10, progress: p => p.plays },
    { id: 'snake_100', icon: '🐍', name: 'Snake charmer', description: 'Score 100 in Snake', target: 100, points: 20, progress: p => p.best.snake || 0 },
    { id: 'tetris_500', icon: '🧱', name: 'Block builder', description: 'Score 500 in Tetris', target: 500, points: 25, progress: p => p.best.tetris || 0 },
    { id: 'merge_2048', icon: '🔢', name: 'Tile master', description: 'Score 2048 in 2048', target: 2048, points: 40, progress: p => p.best['2048'] || 0 },
    { id: 'breakout_500', icon: '🕹️', name: 'Brick breaker', description: 'Score 500 in Breakout', target: 500, points: 25, progress: p => p.best.breakout || 0 },
    { id: 'mine_1000', icon: '⛏️', name: 'Deep diver', description: 'Mine 1,000 ore', target: 1000, points: 25, progress: p => p.best.mining || 0 },
    { id: 'daily_5', icon: '📅', name: 'Daily regular', description: 'Claim five daily challenges', target: 5, points: 50, progress: p => p.dailyClaims }
  ];

  let current = null;
  let profile = read(PROFILE_KEY, {});
  let daily = read(DAILY_KEY, null);
  let audio = Object.assign({ sound: true, music: false }, read(AUDIO_KEY, {}));
  let audioCtx = null;
  let musicTimer = null;
  let musicStep = 0;

  function read(key, fallback) {
    try {
      const value = JSON.parse(localStorage.getItem(key));
      return value && typeof value === 'object' ? value : fallback;
    } catch (e) { return fallback; }
  }

  function write(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) {}
  }

  function normalizeProfile() {
    profile = Object.assign({ plays: 0, best: {}, achievements: {}, points: 0, dailyClaims: 0 }, profile || {});
    profile.best = profile.best && typeof profile.best === 'object' ? profile.best : {};
    profile.achievements = profile.achievements && typeof profile.achievements === 'object' ? profile.achievements : {};
    profile.plays = Number(profile.plays) || 0;
    profile.points = Number(profile.points) || 0;
    profile.dailyClaims = Number(profile.dailyClaims) || 0;
    return profile;
  }

  function dayKey() { return new Date().toISOString().slice(0, 10); }

  function seedFor(game, day) {
    let seed = 0;
    for (const char of game + day) seed = (seed * 31 + char.charCodeAt(0)) >>> 0;
    return seed;
  }

  function freshDaily(game) {
    const def = GAME_DEFS[game];
    const seed = seedFor(game, dayKey());
    const titles = ['Score attack', 'High score hunt', 'Comeback run', 'Daily grind'];
    return { date: dayKey(), game, title: titles[seed % titles.length], target: def.base + (seed % 4) * Math.max(1, Math.round(def.base * 0.25)), progress: 0, claimed: false };
  }

  function ensureDaily() {
    if (!daily || daily.date !== dayKey() || daily.game !== current) daily = freshDaily(current);
    return daily;
  }

  function definition() { return GAME_DEFS[current] || GAME_DEFS.snake; }

  function achievementList() {
    normalizeProfile();
    return ACHIEVEMENTS.map(def => {
      const currentValue = Math.max(0, Number(def.progress(profile)) || 0);
      return { ...def, current: Math.min(currentValue, def.target), unlocked: !!profile.achievements[def.id] };
    });
  }

  function unlockAchievements() {
    let changed = false;
    for (const def of achievementList()) {
      if (def.unlocked || def.current < def.target) continue;
      profile.achievements[def.id] = true;
      profile.points += def.points;
      changed = true;
      A.play('achievement');
    }
    if (changed) write(PROFILE_KEY, profile);
  }

  function render() {
    if (!current) return;
    const host = document.querySelector('.game-shell');
    if (!host) return;
    let panel = document.getElementById('arcade-extras');
    if (!panel) {
      panel = document.createElement('section');
      panel.id = 'arcade-extras';
      panel.className = 'arcade-extras';
      host.appendChild(panel);
    }
    const def = definition();
    const day = ensureDaily();
    const list = achievementList();
    const unlocked = list.filter(item => item.unlocked).length;
    const percent = Math.min(100, day.progress / day.target * 100);
    panel.innerHTML = `
      <div class="arcade-panel-head"><div><span class="arcade-kicker">DAILY CHALLENGE</span><strong>${day.title} · ${def.icon} ${def.name}</strong></div><span class="arcade-points">${profile.points} pts</span></div>
      <p class="arcade-muted">Reach ${day.target.toLocaleString()} ${def.unit} today. Best: ${day.progress.toLocaleString()}.</p>
      <div class="arcade-progress"><div style="width:${percent}%"></div></div>
      <div class="arcade-panel-actions"><button class="arcade-button" type="button" data-arcade-claim ${day.progress < day.target || day.claimed ? 'disabled' : ''}>${day.claimed ? 'Claimed' : 'Claim daily reward'}</button><span class="arcade-muted">${day.claimed ? 'Reward claimed' : '+50 points'}</span></div>
      <div class="arcade-achievements"><span class="arcade-kicker">ACHIEVEMENTS ${unlocked}/${list.length}</span><div class="arcade-badges">${list.map(item => `<span class="arcade-badge ${item.unlocked ? 'unlocked' : ''}" title="${item.name}: ${item.description}">${item.icon}</span>`).join('')}</div></div>
      <div class="arcade-audio"><button class="arcade-button" type="button" data-arcade-sound aria-pressed="${audio.sound}">Sound ${audio.sound ? 'on' : 'off'}</button><button class="arcade-button" type="button" data-arcade-music aria-pressed="${audio.music}">Music ${audio.music ? 'on' : 'off'}</button></div>`;
    panel.querySelector('[data-arcade-claim]').addEventListener('click', claimDaily);
    panel.querySelector('[data-arcade-sound]').addEventListener('click', () => {
      audio.sound = !audio.sound;
      write(AUDIO_KEY, audio);
      if (!audio.sound) stopMusic();
      else if (audio.music) startMusic();
      render();
    });
    panel.querySelector('[data-arcade-music]').addEventListener('click', () => setMusic(!audio.music));
  }

  function init(game) {
    if (!GAME_DEFS[game]) return;
    current = game;
    normalizeProfile();
    profile.plays += 1;
    ensureDaily();
    write(PROFILE_KEY, profile);
    write(DAILY_KEY, daily);
    unlockAchievements();
    render();
  }

  function score(value) {
    if (!current) return;
    normalizeProfile();
    const number = Math.max(0, Number(value) || 0);
    profile.best[current] = Math.max(profile.best[current] || 0, number);
    const day = ensureDaily();
    day.progress = Math.max(day.progress, number);
    write(PROFILE_KEY, profile);
    write(DAILY_KEY, day);
    unlockAchievements();
    render();
  }

  function claimDaily() {
    const day = ensureDaily();
    if (day.claimed || day.progress < day.target) return;
    day.claimed = true;
    profile.dailyClaims += 1;
    profile.points += 50;
    write(PROFILE_KEY, profile);
    write(DAILY_KEY, day);
    unlockAchievements();
    render();
    A.play('win');
  }

  function getAudioContext() {
    if (audioCtx) return audioCtx;
    const Context = window.AudioContext || window.webkitAudioContext;
    if (!Context) return null;
    try { audioCtx = new Context(); } catch (e) { return null; }
    return audioCtx;
  }

  function tone(frequency, duration, volume, type) {
    if (!audio.sound) return;
    const context = getAudioContext();
    if (!context) return;
    try {
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = type || 'sine';
      oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(volume || 0.025, context.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + duration);
      oscillator.connect(gain);
      gain.connect(context.destination);
      oscillator.start();
      oscillator.stop(context.currentTime + duration);
    } catch (e) {}
  }

  A.play = function (kind) {
    if (!audio.sound) return;
    const notes = { start: [260, 390], score: [520], achievement: [440, 660, 880], win: [523, 659, 784], end: [220, 165] }[kind] || [340];
    notes.forEach((note, index) => setTimeout(() => tone(note, 0.12, 0.025, 'triangle'), index * 70));
  };

  function stopMusic() {
    if (musicTimer) clearInterval(musicTimer);
    musicTimer = null;
  }

  function startMusic() {
    if (!audio.sound || !audio.music || musicTimer) return;
    if (!getAudioContext()) return;
    const notes = [196, 246.94, 293.66, 246.94];
    const playNote = () => {
      if (!audio.music) { stopMusic(); return; }
      tone(notes[musicStep++ % notes.length], 0.45, 0.012, 'sine');
    };
    playNote();
    musicTimer = setInterval(playNote, 700);
  }

  function setMusic(enabled) {
    audio.music = !!enabled;
    write(AUDIO_KEY, audio);
    if (audio.sound && audio.music) startMusic(); else stopMusic();
    render();
  }

  A.init = init;
  A.score = score;
  A.end = function (value) { score(value); A.play('end'); };
  A.claimDaily = claimDaily;
  A.render = render;
  A.state = () => ({ game: current, profile, daily, audio });
  A.swipe = function (element, callback) {
    if (!element) return;
    let start = null;
    element.addEventListener('touchstart', event => {
      const touch = event.touches[0];
      start = { x: touch.clientX, y: touch.clientY };
    }, { passive: true });
    element.addEventListener('touchend', event => {
      if (!start) return;
      const touch = event.changedTouches[0];
      const dx = touch.clientX - start.x;
      const dy = touch.clientY - start.y;
      start = null;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
      callback(dx, dy);
    }, { passive: true });
  };
  A.drag = function (element, callback) {
    if (!element) return;
    const move = event => {
      const touch = event.touches[0];
      const rect = element.getBoundingClientRect();
      if (!rect.width) return;
      callback((touch.clientX - rect.left) * (element.width / rect.width));
    };
    element.addEventListener('touchstart', move, { passive: true });
    element.addEventListener('touchmove', event => {
      move(event);
      if (event.cancelable) event.preventDefault();
    }, { passive: false });
  };
  A.controls = function (host, buttons) {
    if (!host || !Array.isArray(buttons)) return;
    let wrap = host.querySelector('.arcade-touch-controls');
    if (!wrap) {
      wrap = document.createElement('div');
      wrap.className = 'arcade-touch-controls';
      host.appendChild(wrap);
    }
    wrap.innerHTML = '';
    buttons.forEach(item => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'arcade-touch-button';
      button.textContent = item.label;
      button.setAttribute('aria-label', item.label);
      button.addEventListener('click', item.action);
      wrap.appendChild(button);
    });
  };
  A.setMusic = setMusic;
  A.stopMusic = stopMusic;
  window.addEventListener('pagehide', () => {
    stopMusic();
    if (audioCtx && audioCtx.close) audioCtx.close();
  });
})();
