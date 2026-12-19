// Device Tycoon 3D layer — pure CSS-3D device previews and a canvas isometric
// factory floor. No dependencies, no build step. Loaded after ui.js.
(function () {
  'use strict';

  const T3 = {};
  window.DT_3D = T3;

  // ---------- shared scene registry + animation loop ----------
  const scenes = new Map();
  let rafStarted = false;

  function loop() {
    const now = performance.now();
    scenes.forEach((sc, key) => {
      if (!sc.el || !sc.el.isConnected) { scenes.delete(key); return; }
      if (sc.kind === 'device') stepDevice(sc, now);
      else if (sc.kind === 'factory') drawFactory(sc, now);
    });
    if (scenes.size) requestAnimationFrame(loop);
    else rafStarted = false;
  }

  function ensureLoop() {
    if (!rafStarted && typeof requestAnimationFrame === 'function') {
      rafStarted = true;
      requestAnimationFrame(loop);
    }
  }

  // ---------- palettes ----------
  T3.colorHex = function (name) {
    return {
      'Midnight Black': '#1a1c24',
      'Arctic White': '#e9ebf1',
      'Ocean Blue': '#2a5ca8',
      'Sunset Orange': '#e0713a',
      'Forest Green': '#2f7d50',
      'Titanium Grey': '#8b90a0',
      'Rose Pink': '#d98ba4',
      'Purple Haze': '#7c5cff'
    }[name] || '#2a2f4a';
  };

  const THEMES = {
    classic: { body: 'linear-gradient(145deg, #343a52, #22263c)', edge: 'rgba(255,255,255,0.18)', screen: 'linear-gradient(160deg, #3b4a7a, #1c2340)', glow: 'none', accent: '#7c5cff' },
    minimal: { body: 'linear-gradient(145deg, #f2f3f7, #cfd3de)', edge: 'rgba(0,0,0,0.12)', screen: 'linear-gradient(160deg, #ffffff, #dfe4f2)', glow: 'none', accent: '#5c7cff' },
    gamer: { body: 'linear-gradient(145deg, #1b1d28, #101220)', edge: '#ff3d6e', screen: 'linear-gradient(160deg, #ff3d6e, #4b1e5e 60%, #101220)', glow: '0 0 14px rgba(255,61,110,0.55)', accent: '#ff3d6e' },
    futuristic: { body: 'linear-gradient(145deg, #2a3350, #151a30)', edge: '#4dd7fa', screen: 'linear-gradient(160deg, #4dd7fa, #2a5ca8 55%, #101a33)', glow: '0 0 16px rgba(77,215,250,0.5)', accent: '#4dd7fa' },
    luxury: { body: 'linear-gradient(145deg, #3a3226, #1d1912)', edge: '#d9b45c', screen: 'linear-gradient(160deg, #f0dca0, #8a6c30 60%, #241d10)', glow: '0 0 12px rgba(217,180,92,0.45)', accent: '#d9b45c' }
  };

  T3.appearanceTheme = function (appearance) {
    return THEMES[appearance] || THEMES.classic;
  };

  // ---------- CSS-3D device preview ----------
  // box(): a cuboid made of 6 faces, centered on its part origin.
  // spec = { w, h, d, x, y, z, rx, ry, face, cls }
  function face(cls, w, h, style, transform) {
    return `<div class="dt3d-f ${cls || ''}" style="width:${w}px;height:${h}px;margin-left:${-w / 2}px;margin-top:${-h / 2}px;transform:${transform};${style || ''}"></div>`;
  }

  function box(b) {
    const { w, h, d } = b;
    const place = `translate3d(${b.x || 0}px,${b.y || 0}px,${b.z || 0}px)` + (b.rx ? ` rotateX(${b.rx}deg)` : '') + (b.ry ? ` rotateY(${b.ry}deg)` : '');
    const st = b.face || '';
    return `<div class="dt3d-part" style="transform:${place}">` +
      face('', w, h, st, `rotateY(0deg) translateZ(${d / 2}px)`) +
      face('', w, h, st, `rotateY(180deg) translateZ(${d / 2}px)`) +
      face('', d, h, st, `rotateY(90deg) translateZ(${w / 2}px)`) +
      face('', d, h, st, `rotateY(-90deg) translateZ(${w / 2}px)`) +
      face('', w, d, st, `rotateX(90deg) translateZ(${h / 2}px)`) +
      face('', w, d, st, `rotateX(-90deg) translateZ(${h / 2}px)`) +
      `</div>`;
  }

  const DEVICES = {
    smartphone: (th, body) =>
      box({ w: 96, h: 190, d: 11, face: `background:${body};border:1px solid ${th.edge};box-shadow:${th.glow}` }) +
      face('dt3d-screen', 84, 172, `background:${th.screen}`, `translateZ(6.5px)`) +
      face('dt3d-dot', 10, 10, `background:${th.accent};border-radius:50%`, `translate3d(30px,-78px,7px)`),
    tablet: (th, body) =>
      box({ w: 140, h: 192, d: 9, face: `background:${body};border:1px solid ${th.edge};box-shadow:${th.glow}` }) +
      face('dt3d-screen', 124, 174, `background:${th.screen}`, `translateZ(5.5px)`),
    laptop: (th, body) =>
      box({ w: 210, h: 11, d: 145, face: `background:${body};border:1px solid ${th.edge};box-shadow:${th.glow}` }) +
      face('dt3d-kb', 192, 122, `background:repeating-linear-gradient(0deg, rgba(255,255,255,0.10) 0 9px, rgba(0,0,0,0.18) 9px 12px), repeating-linear-gradient(90deg, rgba(255,255,255,0.08) 0 11px, rgba(0,0,0,0.15) 11px 14px), ${body}`, `rotateX(90deg) translateZ(6px)`) +
      `<div class="dt3d-part" style="transform:translate3d(0,0,-66px) rotateX(76deg)">` +
      face('', 210, 130, `background:${body};border:1px solid ${th.edge};box-shadow:${th.glow}`, `translate3d(0,-65px,4px)`) +
      face('dt3d-screen', 194, 118, `background:${th.screen}`, `translate3d(0,-65px,4.5px)`) +
      `</div>`,
    desktop: (th, body) =>
      box({ w: 86, h: 190, d: 160, x: -55, face: `background:${body};border:1px solid ${th.edge};box-shadow:${th.glow}` }) +
      face('dt3d-dot', 34, 8, `background:${th.accent};border-radius:4px`, `translate3d(-55px,60px,80.5px)`) +
      box({ w: 180, h: 105, d: 10, x: 45, y: -60, face: `background:${body};border:1px solid ${th.edge}` }) +
      face('dt3d-screen', 164, 90, `background:${th.screen}`, `translate3d(45px,-60px,5.5px)`) +
      box({ w: 12, h: 30, d: 12, x: 45, y: 0, face: `background:${body}` }),
    smartwatch: (th, body) =>
      box({ w: 74, h: 88, d: 13, face: `background:${body};border:1px solid ${th.edge};box-shadow:${th.glow}` }) +
      face('dt3d-screen', 62, 74, `background:${th.screen};border-radius:12px`, `translateZ(7px)`) +
      box({ w: 44, h: 70, d: 10, y: -76, face: `background:${body}` }) +
      box({ w: 44, h: 70, d: 10, y: 76, face: `background:${body}` }),
    smarttv: (th, body) =>
      box({ w: 250, h: 142, d: 8, y: -40, face: `background:${body};border:1px solid ${th.edge};box-shadow:${th.glow}` }) +
      face('dt3d-screen', 234, 126, `background:${th.screen}`, `translate3d(0,-40px,4.5px)`) +
      box({ w: 70, h: 8, d: 26, y: 44, face: `background:${body}` }) +
      box({ w: 8, h: 42, d: 8, y: 20, face: `background:${body}` }),
    console: (th, body) =>
      box({ w: 170, h: 42, d: 115, face: `background:${body};border:1px solid ${th.edge};box-shadow:${th.glow}` }) +
      face('dt3d-dot', 60, 6, `background:${th.accent};border-radius:3px`, `translate3d(0,8px,21.5px)`) +
      box({ w: 120, h: 8, d: 80, y: 25, face: `background:${body}` }),
    earbuds: (th, body) =>
      box({ w: 74, h: 58, d: 30, y: 24, face: `background:${body};border:1px solid ${th.edge};box-shadow:${th.glow}` }) +
      face('dt3d-dot', 40, 22, `background:${th.screen};border-radius:8px`, `translate3d(0,24px,15.5px)`) +
      box({ w: 20, h: 26, d: 20, x: -26, y: -32, rx: -14, face: `background:${body};border:1px solid ${th.edge}` }) +
      box({ w: 20, h: 26, d: 20, x: 26, y: -32, rx: 14, face: `background:${body};border:1px solid ${th.edge}` }),
    vr: (th, body) =>
      box({ w: 154, h: 82, d: 48, face: `background:${body};border:1px solid ${th.edge};box-shadow:${th.glow}` }) +
      face('dt3d-screen', 122, 52, `background:${th.screen};border-radius:10px`, `translateZ(25px)`) +
      box({ w: 28, h: 70, d: 24, x: -91, face: `background:${body};border:1px solid ${th.edge}` }) +
      box({ w: 28, h: 70, d: 24, x: 91, face: `background:${body};border:1px solid ${th.edge}` }) +
      face('dt3d-dot', 18, 8, `background:${th.accent};border-radius:50%`, `translate3d(0,-30px,25px)`),
    drone: (th, body) =>
      box({ w: 116, h: 24, d: 72, face: `background:${body};border:1px solid ${th.edge};box-shadow:${th.glow}` }) +
      box({ w: 116, h: 8, d: 12, y: -24, face: `background:${body}` }) +
      box({ w: 12, h: 8, d: 116, face: `background:${body}` }) +
      box({ w: 30, h: 8, d: 30, x: -58, y: -24, face: `background:${th.accent};border-radius:50%` }) +
      box({ w: 30, h: 8, d: 30, x: 58, y: -24, face: `background:${th.accent};border-radius:50%` }) +
      box({ w: 30, h: 8, d: 30, x: -58, y: 24, face: `background:${th.accent};border-radius:50%` }) +
      box({ w: 30, h: 8, d: 30, x: 58, y: 24, face: `background:${th.accent};border-radius:50%` }) +
      box({ w: 26, h: 22, d: 26, y: 26, face: `background:${body};border:1px solid ${th.edge}` }) +
      face('dt3d-dot', 14, 14, `background:${th.screen};border-radius:50%`, `translate3d(0,26px,14px)`)
  };

  // HTML for a device scene. opts = { type, appearance, colors, key }
  T3.deviceHTML = function (opts) {
    const th = T3.appearanceTheme(opts.appearance);
    const color = (opts.colors && opts.colors[0]) || 'Midnight Black';
    const body = `linear-gradient(145deg, ${T3.colorHex(color)}, rgba(0,0,0,0.55))`;
    const build = DEVICES[opts.type] || DEVICES.smartphone;
    const inner = build(th, body);
    const saved = scenes.get(opts.key);
    const rot = (saved && saved.kind === 'device' && saved.rot) || { yaw: -28, pitch: -16 };
    return `<div class="dt3d-scene" data-key="${opts.key}" tabindex="0">` +
      `<div class="dt3d-stage" style="transform:scale(1) rotateX(${rot.pitch}deg) rotateY(${rot.yaw}deg)">${inner}</div>` +
      `<div class="dt3d-hint">drag to rotate</div>` +
      `</div>`;
  };

  T3.mountDevice = function (key, el, opts) {
    if (!el) return;
    const sig = [opts.type, opts.appearance, (opts.colors || []).join(','), opts.model || ''].join('|');
    const prev = scenes.get(key);
    if (prev && prev.kind === 'device' && prev.sig === sig && prev.el) {
      el.innerHTML = '';
      el.appendChild(prev.el);
      return;
    }
    el.innerHTML = T3.deviceHTML({ ...opts, key });
    const stage = el.querySelector('.dt3d-stage');
    const sceneEl = el.querySelector('.dt3d-scene');
    const saved = scenes.get(key);
    const sc = {
      kind: 'device', key, el: sceneEl, wrap: el, stage, sig, opts: { ...opts },
      rot: (saved && saved.rot) || { yaw: -28, pitch: -16 },
      last: 0, dragging: false
    };
    scenes.set(key, sc);
    el.addEventListener('pointerdown', (e) => {
      sc.dragging = true; sc.px = e.clientX; sc.py = e.clientY; sc.last = performance.now();
      try { el.setPointerCapture(e.pointerId); } catch (err) {}
    });
    el.addEventListener('pointermove', (e) => {
      if (!sc.dragging) return;
      sc.rot.yaw += (e.clientX - sc.px) * 0.45;
      sc.rot.pitch = Math.max(-72, Math.min(72, sc.rot.pitch - (e.clientY - sc.py) * 0.35));
      sc.px = e.clientX; sc.py = e.clientY; sc.last = performance.now();
    });
    const stop = () => { sc.dragging = false; };
    el.addEventListener('pointerup', stop);
    el.addEventListener('pointercancel', stop);
    el.setAttribute('aria-label', 'Interactive 3D device. Use arrow keys to rotate and Home to reset.');
    el.addEventListener('keydown', event => {
      if (event.key === 'ArrowLeft') sc.rot.yaw -= 8;
      else if (event.key === 'ArrowRight') sc.rot.yaw += 8;
      else if (event.key === 'ArrowUp') sc.rot.pitch = Math.max(-72, sc.rot.pitch - 6);
      else if (event.key === 'ArrowDown') sc.rot.pitch = Math.min(72, sc.rot.pitch + 6);
      else if (event.key === 'Home') sc.rot = { yaw: -28, pitch: -16 };
      else return;
      event.preventDefault();
      applyTransform(sc);
    });
    applyTransform(sc);
    ensureLoop();
  };

  function applyTransform(sc) {
    if (sc.stage) sc.stage.style.transform = `scale(1) rotateX(${sc.rot.pitch}deg) rotateY(${sc.rot.yaw}deg)`;
  }

  // Swap the body color of a mounted device scene without losing its rotation.
  T3.recolor = function (key, color) {
    const sc = scenes.get(key);
    if (!sc || sc.kind !== 'device' || !sc.opts || !sc.el || !sc.el.parentNode) return;
    sc.opts.colors = [color];
    sc.sig = [sc.opts.type, sc.opts.appearance, (sc.opts.colors || []).join(','), sc.opts.model || ''].join('|');
    const tmp = document.createElement('div');
    tmp.innerHTML = T3.deviceHTML({ ...sc.opts, key });
    const newEl = tmp.firstElementChild;
    if (!newEl) return;
    sc.el.replaceWith(newEl);
    sc.el = newEl;
    sc.stage = newEl.querySelector('.dt3d-stage');
    applyTransform(sc);
  };

  function stepDevice(sc, now) {
    if (!sc.dragging && !document.body.classList.contains('dt-reduced-motion') && now - sc.last > 2200) {
      sc.rot.yaw += 0.35;
      applyTransform(sc);
    }
  }

  // ---------- isometric factory floor (canvas) ----------
  function isoPalette(light) {
    return light ? {
      bg: '#e9ecf6', floorA: '#dfe3f2', floorB: '#d4d9ec', line: 'rgba(30,40,90,0.15)',
      belt: '#b9bede', beltEdge: '#9ba1c6', box: '#7c5cff', box2: '#5c7cff', machine: '#ffffff',
      machineEdge: '#b7bdd8', worker: '#ff8787', text: '#6a7194', glow: 'rgba(124,92,255,0.25)'
    } : {
      bg: 'rgba(0,0,0,0)', floorA: '#20244a', floorB: '#1a1e3c', line: 'rgba(255,255,255,0.06)',
      belt: '#2e3357', beltEdge: '#454b7d', box: '#7c5cff', box2: '#4dd7fa', machine: '#2a2f52',
      machineEdge: '#4a5080', worker: '#ff9f43', text: '#9aa0c3', glow: 'rgba(124,92,255,0.4)'
    };
  }

  T3.mountFactory = function (key, canvas, factory, state) {
    if (!canvas || !canvas.getContext) return;
    const light = document.body.classList.contains('dt-light');
    const sc = {
      kind: 'factory', key, el: canvas, canvas,
      ctx: canvas.getContext('2d'),
      factory, state: state || {},
      pal: isoPalette(light)
    };
    scenes.set(key, sc);
    ensureLoop();
  };

  function drawFactory(sc, now) {
    const { ctx, canvas, factory: f, state, pal } = sc;
    const r = window.devicePixelRatio || 1;
    const w = canvas.clientWidth || 480, h = canvas.clientHeight || 200;
    if (canvas.width !== Math.round(w * r) || canvas.height !== Math.round(h * r)) {
      canvas.width = Math.round(w * r); canvas.height = Math.round(h * r);
    }
    ctx.setTransform(r, 0, 0, r, 0, 0);
    ctx.clearRect(0, 0, w, h);

    const lines = Math.max(1, Math.min(6, f.lines || 1));
    const speed = state.paused ? 0 : (state.speed || 1);
    const t = document.body.classList.contains('dt-reduced-motion') ? 0 : now / 1000;
    const s = 17, cos30 = 0.866, sin30 = 0.5;
    const cx = w / 2, cy = h * 0.62;
    const iso = (x, y, z) => [cx + (x - y) * cos30 * s, cy + (x + y) * sin30 * s - (z || 0) * s];

    const poly = (pts, fill, stroke) => {
      ctx.beginPath();
      pts.forEach((p, i) => { i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]); });
      ctx.closePath();
      if (fill) { ctx.fillStyle = fill; ctx.fill(); }
      if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 1; ctx.stroke(); }
    };
    const boxIso = (x, y, z, sx, sy, sz, fill, edge) => {
      const A = iso(x, y, z + sz), B = iso(x + sx, y, z + sz), C = iso(x + sx, y + sy, z + sz), D = iso(x, y + sy, z + sz);
      const B2 = iso(x + sx, y, z), C2 = iso(x + sx, y + sy, z), D2 = iso(x, y + sy, z);
      poly([D, C, C2, D2], shade(fill, -18), edge);
      poly([A, D, D2], shade(fill, -38), edge);
      poly([A, B, C, D], fill, edge);
    };
    function shade(hex, amt) {
      const m = hex.replace('#', '');
      const n = parseInt(m.length === 3 ? m.split('').map(c => c + c).join('') : m, 16);
      const cl = (v) => Math.max(0, Math.min(255, v + amt));
      return `rgb(${cl((n >> 16) & 255)},${cl((n >> 8) & 255)},${cl(n & 255)})`;
    }

    // floor
    const FW = 7, FD = 5 + lines;
    for (let gx = 0; gx < FW; gx++) {
      for (let gy = 0; gy < FD; gy++) {
        poly([iso(gx, gy, 0), iso(gx + 1, gy, 0), iso(gx + 1, gy + 1, 0), iso(gx, gy + 1, 0)],
          (gx + gy) % 2 ? pal.floorA : pal.floorB, pal.line);
      }
    }

    // conveyor + machines per production line
    const eff = f.efficiency != null ? f.efficiency : 1;
    for (let ln = 0; ln < lines; ln++) {
      const by = 1.2 + ln * 1.15;
      // belt
      boxIso(-0.2, by - 0.18, 0.12, FW - 0.4, 0.36, 0.1, pal.belt, pal.beltEdge);
      // machines at intervals
      for (let m = 0; m < 3; m++) {
        const mx = 0.6 + m * 2.2;
        boxIso(mx, by - 0.42, 0.22, 0.85, 0.85, 0.85 + (m === 1 ? 0.25 : 0), pal.machine, pal.machineEdge);
        // status light
        const [lx, ly] = iso(mx + 0.42, by + 0.01, 1.32);
        ctx.beginPath(); ctx.arc(lx, ly, 2.4, 0, Math.PI * 2);
        ctx.fillStyle = (m === 1 && eff < 0.9) ? '#ff6b6b' : '#69db7c';
        ctx.fill();
      }
      // moving units on the belt
      const job = (state.jobs && state.jobs[ln]) || null;
      const rate = job ? 1 : 0.25;
      const n = 3;
      for (let u = 0; u < n; u++) {
        const p = ((t * rate * speed * 0.35 + u / n + ln * 0.13) % 1);
        const ux = -0.2 + p * (FW - 0.4);
        boxIso(ux, by - 0.13, 0.24, 0.24, 0.24, 0.2, u % 2 ? pal.box : pal.box2, null);
      }
      // worker
      const wx = 1.6 + ((ln * 2.3) % 4);
      const [px1, py1] = iso(wx, by + 0.62, 0);
      ctx.fillStyle = pal.worker;
      ctx.beginPath(); ctx.arc(px1, py1 - 7, 3, 0, Math.PI * 2); ctx.fill();
      ctx.fillRect(px1 - 2.4, py1 - 4, 4.8, 8);
    }

    // finished stack near the end of the floor
    const done = state.doneLast || 0;
    for (let i = 0; i < Math.min(6, done); i++) {
      boxIso(FW - 0.9 - (i % 2) * 0.3, FD - 1.4 + (i % 3) * 0.28, 0.12 * Math.floor(i / 3), 0.3, 0.3, 0.12, pal.box, null);
    }

    // label
    ctx.fillStyle = pal.text;
    ctx.font = '600 11px system-ui, sans-serif';
    ctx.fillText(`${f.name || 'Factory'} — ${lines} line${lines > 1 ? 's' : ''} · ${state.jobLabel || 'idle'}`, 10, 16);
  }
})();
