(function () {
  'use strict';

  const VIEW = window.DT_VIEWER = {};
  const TAU = Math.PI * 2;
  const COLORS = {
    'Midnight Black': '#273247',
    'Arctic White': '#e8edf5',
    'Ocean Blue': '#2589bd',
    'Sunset Orange': '#e97845',
    'Forest Green': '#3c8b68',
    'Titanium Grey': '#8995a7',
    'Rose Pink': '#d77f9d',
    'Purple Haze': '#8265c7'
  };

  const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const mul = (a, n) => [a[0] * n, a[1] * n, a[2] * n];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const norm = (a) => {
    const length = Math.hypot(...a) || 1;
    return mul(a, 1 / length);
  };

  function rgb(color) {
    if (color[0] !== '#') {
      const values = color.match(/[\d.]+/g) || [80, 90, 120];
      return values.slice(0, 3).map(Number);
    }
    const value = parseInt(color.slice(1), 16);
    return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
  }

  function shade(hex, amount) {
    const c = rgb(hex).map(v => Math.max(0, Math.min(255, Math.round(v * amount))));
    return `rgb(${c[0]},${c[1]},${c[2]})`;
  }

  function box(w, h, d, x, y, z, color, accent) {
    const vertices = [
      [-w / 2, -h / 2, -d / 2], [w / 2, -h / 2, -d / 2], [w / 2, h / 2, -d / 2], [-w / 2, h / 2, -d / 2],
      [-w / 2, -h / 2, d / 2], [w / 2, -h / 2, d / 2], [w / 2, h / 2, d / 2], [-w / 2, h / 2, d / 2]
    ].map(v => add(v, [x, y, z]));
    const faces = [
      { ids: [0, 1, 2, 3], color: shade(color, 0.58) },
      { ids: [4, 7, 6, 5], color: shade(color, 1.12) },
      { ids: [0, 4, 5, 1], color: shade(color, 0.76) },
      { ids: [3, 2, 6, 7], color: shade(color, 0.9) },
      { ids: [0, 3, 7, 4], color: shade(color, 0.68) },
      { ids: [1, 5, 6, 2], color: shade(color, 1.02) }
    ];
    return faces.map(f => ({ ...f, vertices: f.ids.map(id => vertices[id]), accent: accent && f.ids[0] === 4 }));
  }

  function model(type, color) {
    const body = color;
    const dark = '#111a2b';
    const screen = '#172b49';
    const glow = '#68e1fd';
    const metal = '#a9b7ca';
    let faces = [];
    const addBox = (...args) => { faces = faces.concat(box(...args)); };

    if (type === 'smartphone') {
      addBox(1.45, 2.85, 0.22, 0, 0, 0, body);
      addBox(1.25, 2.48, 0.035, 0, 0.02, 0.13, screen);
      addBox(0.32, 0.055, 0.04, 0, 1.29, 0.15, dark);
      addBox(0.28, 0.28, 0.055, -0.43, 1.02, 0.15, dark);
      addBox(0.12, 0.12, 0.06, -0.43, 1.02, 0.18, glow);
      addBox(0.42, 0.035, 0.04, 0, -1.29, 0.15, metal);
    } else if (type === 'tablet') {
      addBox(2.15, 2.85, 0.18, 0, 0, 0, body);
      addBox(1.94, 2.58, 0.035, 0, 0, 0.11, screen);
      addBox(0.12, 0.12, 0.04, 0, 1.29, 0.13, dark);
      addBox(0.55, 0.035, 0.04, 0, -1.29, 0.13, metal);
    } else if (type === 'laptop') {
      addBox(3.15, 0.16, 2.05, 0, -1.05, 0.15, body);
      addBox(3.15, 1.95, 0.14, 0, 0.05, -0.82, body);
      addBox(2.85, 1.65, 0.035, 0, 0.08, -0.73, screen);
      addBox(2.65, 0.035, 1.25, 0, -0.94, 0.28, dark);
      for (let r = 0; r < 3; r++) for (let c = 0; c < 8; c++) addBox(0.25, 0.025, 0.22, -1.05 + c * 0.3, -0.91, -0.18 + r * 0.3, metal);
      addBox(1.0, 0.025, 0.42, 0, -0.91, 0.72, shade(body, 1.15));
    } else if (type === 'desktop') {
      addBox(3.0, 1.85, 0.18, 0, 0.55, -0.25, body);
      addBox(2.72, 1.58, 0.035, 0, 0.58, -0.14, screen);
      addBox(0.22, 0.8, 0.22, 0, -0.65, -0.25, metal);
      addBox(1.25, 0.12, 0.7, 0, -1.02, -0.25, body);
      addBox(3.0, 0.14, 1.0, 0, -1.12, 0.85, body);
      addBox(2.65, 0.025, 0.55, 0, -1.02, 0.82, dark);
    } else if (type === 'smartwatch') {
      addBox(1.15, 1.25, 0.38, 0, 0, 0, body);
      addBox(0.92, 1.0, 0.035, 0, 0, 0.21, screen);
      addBox(0.72, 1.25, 0.22, 0, 1.18, -0.03, shade(body, 0.72));
      addBox(0.72, 1.25, 0.22, 0, -1.18, -0.03, shade(body, 0.72));
      addBox(0.16, 0.28, 0.16, 0.64, 0.15, 0, metal);
    } else if (type === 'smarttv') {
      addBox(3.55, 2.05, 0.16, 0, 0.45, 0, body);
      addBox(3.28, 1.78, 0.035, 0, 0.45, 0.1, screen);
      addBox(0.18, 0.85, 0.18, 0, -0.95, 0, metal);
      addBox(1.45, 0.12, 0.65, 0, -1.35, 0, body);
    } else if (type === 'console') {
      addBox(2.55, 0.65, 1.55, 0, 0.2, 0, body);
      addBox(2.25, 0.035, 1.25, 0, 0.55, 0, dark);
      addBox(0.65, 0.08, 0.08, 0.7, 0.58, 0.45, glow);
      addBox(1.0, 0.35, 0.65, -1.65, -0.35, 0.45, body);
      addBox(1.0, 0.35, 0.65, 1.65, -0.35, 0.45, body);
      addBox(0.22, 0.08, 0.22, -1.65, -0.12, 0.45, dark);
      addBox(0.22, 0.08, 0.22, 1.65, -0.12, 0.45, dark);
    } else if (type === 'vr') {
      addBox(2.8, 1.45, 0.85, 0, 0, 0, body);
      addBox(2.35, 1.05, 0.035, 0, 0, 0.45, screen);
      addBox(0.42, 1.2, 0.42, -1.58, 0, 0, shade(body, 0.78));
      addBox(0.42, 1.2, 0.42, 1.58, 0, 0, shade(body, 0.78));
      addBox(0.28, 0.12, 0.08, 0, -0.48, 0.47, glow);
    } else if (type === 'drone') {
      addBox(1.9, 0.42, 1.25, 0, 0, 0, body);
      addBox(0.18, 0.12, 3.4, 0, -0.28, 0, metal);
      addBox(3.4, 0.12, 0.18, 0, -0.28, 0, metal);
      addBox(0.72, 0.08, 0.72, -1.55, -0.28, -1.55, dark);
      addBox(0.72, 0.08, 0.72, 1.55, -0.28, -1.55, dark);
      addBox(0.72, 0.08, 0.72, -1.55, -0.28, 1.55, dark);
      addBox(0.72, 0.08, 0.72, 1.55, -0.28, 1.55, dark);
      addBox(0.55, 0.42, 0.55, 0, 0.4, 0, shade(body, 0.8));
      addBox(0.28, 0.28, 0.08, 0, 0.4, 0.31, screen);
    } else {
      addBox(1.8, 0.72, 1.15, 0, -0.45, 0, body);
      addBox(1.55, 0.035, 0.9, 0, -0.06, 0, dark);
      addBox(0.48, 0.65, 0.42, -0.48, 0.55, 0, body);
      addBox(0.48, 0.65, 0.42, 0.48, 0.55, 0, body);
      addBox(0.22, 0.22, 0.46, -0.48, 0.55, 0.05, screen);
      addBox(0.22, 0.22, 0.46, 0.48, 0.55, 0.05, screen);
    }
    return faces;
  }

  function rotate(v, rx, ry, rz) {
    let [x, y, z] = v;
    let c = Math.cos(rx), s = Math.sin(rx);
    [y, z] = [y * c - z * s, y * s + z * c];
    c = Math.cos(ry); s = Math.sin(ry);
    [x, z] = [x * c + z * s, -x * s + z * c];
    c = Math.cos(rz); s = Math.sin(rz);
    [x, y] = [x * c - y * s, x * s + y * c];
    return [x, y, z];
  }

  function polygon(ctx, points, fill, stroke) {
    if (!points.length) return;
    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length; i++) ctx.lineTo(points[i].x, points[i].y);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 0.7; ctx.stroke(); }
  }

  VIEW.mount = function (canvas, design, options) {
    if (!canvas || typeof canvas.getContext !== 'function') return null;
    let ctx;
    try { ctx = canvas.getContext('2d'); } catch (e) { return null; }
    if (!ctx) return null;
    if (canvas._dtViewer) canvas._dtViewer.destroy();
    canvas.setAttribute('tabindex', '0');
    if (!canvas.hasAttribute('aria-label')) canvas.setAttribute('aria-label', 'Interactive 3D preview. Use arrow keys to orbit, plus and minus to zoom, and Home to reset.');
    design = design || {};
    const opts = Object.assign({ autoRotate: true, color: null }, options || {});
    if (opts.reducedMotion == null) {
      opts.reducedMotion = !!(typeof document !== 'undefined' && document.body && document.body.classList.contains('dt-reduced-motion')) || !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    }
    if (opts.reducedMotion) opts.autoRotate = false;
    const requestFrame = window.requestAnimationFrame ? window.requestAnimationFrame.bind(window) : (fn) => setTimeout(fn, 16);
    const cancelFrame = window.cancelAnimationFrame ? window.cancelAnimationFrame.bind(window) : clearTimeout;
    let rx = -0.28, ry = 0.65, rz = 0, zoom = 1, dragging = false, lastX = 0, lastY = 0, raf = null, destroyed = false;
    let width = 640, height = 420, dpr = 1;
    const colorName = design.colors && design.colors[0];
    const baseColor = opts.color || COLORS[colorName] || '#5268d8';
    let faces = model(design.type || 'smartphone', baseColor);

    function resize() {
      if (destroyed) return;
      const rect = canvas.getBoundingClientRect ? canvas.getBoundingClientRect() : { width: 0, height: 0 };
      width = Math.max(280, rect.width || canvas.clientWidth || 640);
      height = Math.max(240, rect.height || canvas.clientHeight || 420);
      dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function draw() {
      if (destroyed) return;
      const w = width, h = height;
      const bg = ctx.createLinearGradient(0, 0, w, h);
      bg.addColorStop(0, '#101a31');
      bg.addColorStop(1, '#17142f');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);
      const glow = ctx.createRadialGradient(w * 0.52, h * 0.42, 10, w * 0.52, h * 0.42, w * 0.55);
      glow.addColorStop(0, 'rgba(92,124,255,0.22)');
      glow.addColorStop(1, 'rgba(92,124,255,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, w, h);

      ctx.strokeStyle = 'rgba(130,157,211,0.12)';
      ctx.lineWidth = 1;
      for (let i = -6; i <= 6; i++) {
        ctx.beginPath();
        ctx.moveTo(w / 2 + i * 42, h * 0.72);
        ctx.lineTo(w / 2 + i * 90, h);
        ctx.stroke();
      }
      for (let i = 0; i < 5; i++) {
        ctx.beginPath();
        ctx.moveTo(0, h * 0.72 + i * i * 12);
        ctx.lineTo(w, h * 0.72 + i * i * 12);
        ctx.stroke();
      }

      ctx.save();
      ctx.translate(w / 2, h * 0.52);
      ctx.scale(1, 0.28);
      ctx.beginPath();
      ctx.arc(0, 150, 115 * zoom, 0, TAU);
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.fill();
      ctx.restore();

      const scale = Math.min(w / 5.8, h / 5.2) * zoom;
      const cameraZ = 7;
      const light = norm([-0.5, 0.8, 1]);
      const transformed = faces.map(face => {
        const vertices = face.vertices.map(v => rotate(v, rx, ry, rz));
        const normal = norm(cross(sub(vertices[1], vertices[0]), sub(vertices[2], vertices[0])));
        const brightness = 0.72 + Math.abs(dot(normal, light)) * 0.38;
        const depth = vertices.reduce((a, v) => a + v[2], 0) / vertices.length;
        const points = vertices.map(v => {
          const perspective = cameraZ / Math.max(2, cameraZ - v[2]);
          return { x: v[0] * scale * perspective, y: -v[1] * scale * perspective, z: v[2] };
        });
        return { points, depth, color: shade(face.color, brightness) };
      }).sort((a, b) => a.depth - b.depth);

      ctx.save();
      ctx.translate(w / 2, h * 0.5);
      for (const face of transformed) polygon(ctx, face.points, face.color, 'rgba(220,235,255,0.13)');
      ctx.restore();

      ctx.fillStyle = 'rgba(223,232,255,0.72)';
      ctx.font = '600 11px system-ui, sans-serif';
      ctx.fillText('DRAG TO ORBIT  ·  SCROLL TO ZOOM', 18, h - 18);
      raf = opts.reducedMotion ? null : requestFrame(animate);
    }

    function animate() {
      if (destroyed) return;
      if (opts.autoRotate && !dragging) ry += 0.004;
      draw();
    }

    function pointerDown(e) {
      dragging = true;
      lastX = e.clientX;
      lastY = e.clientY;
      if (canvas.setPointerCapture) canvas.setPointerCapture(e.pointerId);
    }
    function pointerMove(e) {
      if (!dragging) return;
      ry += (e.clientX - lastX) * 0.008;
      rx += (e.clientY - lastY) * 0.008;
      rx = Math.max(-1.25, Math.min(1.25, rx));
      lastX = e.clientX;
      lastY = e.clientY;
      if (opts.reducedMotion) draw();
    }
    function pointerUp() { dragging = false; }
    function wheel(e) {
      e.preventDefault();
      zoom = Math.max(0.65, Math.min(1.65, zoom - e.deltaY * 0.001));
      if (opts.reducedMotion) draw();
    }

    function keyDown(e) {
      let handled = true;
      if (e.key === 'ArrowLeft') ry -= 0.15;
      else if (e.key === 'ArrowRight') ry += 0.15;
      else if (e.key === 'ArrowUp') rx = Math.max(-1.25, rx - 0.1);
      else if (e.key === 'ArrowDown') rx = Math.min(1.25, rx + 0.1);
      else if (e.key === '+' || e.key === '=') zoom = Math.min(1.65, zoom + 0.1);
      else if (e.key === '-') zoom = Math.max(0.65, zoom - 0.1);
      else if (e.key === 'Home') { rx = -0.28; ry = 0.65; rz = 0; zoom = 1; }
      else handled = false;
      if (!handled) return;
      e.preventDefault();
      if (opts.reducedMotion) draw();
    }

    canvas.addEventListener('pointerdown', pointerDown);
    canvas.addEventListener('pointermove', pointerMove);
    canvas.addEventListener('pointerup', pointerUp);
    canvas.addEventListener('pointercancel', pointerUp);
    canvas.addEventListener('wheel', wheel, { passive: false });
    canvas.addEventListener('keydown', keyDown);
    window.addEventListener('resize', resize);
    const controller = {
      destroy() {
        destroyed = true;
        if (raf) cancelFrame(raf);
        canvas.removeEventListener('pointerdown', pointerDown);
        canvas.removeEventListener('pointermove', pointerMove);
        canvas.removeEventListener('pointerup', pointerUp);
        canvas.removeEventListener('pointercancel', pointerUp);
        canvas.removeEventListener('wheel', wheel);
        canvas.removeEventListener('keydown', keyDown);
        window.removeEventListener('resize', resize);
        if (canvas._dtViewer === controller) canvas._dtViewer = null;
      },
      reset() { rx = -0.28; ry = 0.65; rz = 0; zoom = 1; if (opts.reducedMotion) draw(); },
      rotate() { ry += Math.PI / 4; if (opts.reducedMotion) draw(); },
      setDesign(next) {
        design = next || {};
        const nextColor = COLORS[design.colors && design.colors[0]] || baseColor;
        faces = model(design.type || 'smartphone', nextColor);
        if (opts.reducedMotion) draw();
      }
    };
    canvas._dtViewer = controller;
    resize();
    animate();
    return controller;
  };
})();
