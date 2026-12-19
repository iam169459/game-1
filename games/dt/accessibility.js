(function () {
  'use strict';

  const KEY = 'dtc-accessibility';
  const A = { settings: { reducedMotion: false, highContrast: false } };
  window.DT_ACCESSIBILITY = A;
  let initialized = false;

  function systemReducedMotion() {
    return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }

  function load() {
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { saved = null; }
    A.settings.reducedMotion = saved && typeof saved.reducedMotion === 'boolean' ? saved.reducedMotion : systemReducedMotion();
    A.settings.highContrast = !!(saved && saved.highContrast);
  }

  function apply() {
    if (!document.body) return;
    document.body.classList.toggle('dt-reduced-motion', A.settings.reducedMotion);
    document.body.classList.toggle('dt-high-contrast', A.settings.highContrast);
    document.documentElement.dataset.reducedMotion = A.settings.reducedMotion ? 'true' : 'false';
    document.querySelectorAll('[data-accessibility-label="reducedMotion"]').forEach(el => {
      el.textContent = `Reduced motion: ${A.settings.reducedMotion ? 'On' : 'Off'}`;
      el.setAttribute('aria-pressed', A.settings.reducedMotion ? 'true' : 'false');
    });
    document.querySelectorAll('[data-accessibility-label="highContrast"]').forEach(el => {
      el.textContent = `High contrast: ${A.settings.highContrast ? 'On' : 'Off'}`;
      el.setAttribute('aria-pressed', A.settings.highContrast ? 'true' : 'false');
    });
  }

  A.toggle = function (key) {
    if (!['reducedMotion', 'highContrast'].includes(key)) return;
    A.settings[key] = !A.settings[key];
    try { localStorage.setItem(KEY, JSON.stringify(A.settings)); } catch (e) {}
    apply();
    if (window.DT_UI && window.DT_ENGINE.state && window.DT_UI.render) window.DT_UI.render(true);
  };

  A.init = function () {
    if (initialized) return;
    initialized = true;
    load();
    apply();
    document.addEventListener('keydown', event => {
      if (!event.altKey || !event.shiftKey) return;
      const key = event.key.toLowerCase();
      if (key === 'm' || key === 'c') {
        event.preventDefault();
        A.toggle(key === 'm' ? 'reducedMotion' : 'highContrast');
      }
    });
    if (window.matchMedia) {
      const query = window.matchMedia('(prefers-reduced-motion: reduce)');
      if (query.addEventListener) query.addEventListener('change', event => {
        let saved = null;
        try { saved = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) {}
        if (saved && typeof saved.reducedMotion === 'boolean') return;
        A.settings.reducedMotion = event.matches;
        apply();
      });
    }
    if (window.DT_UI && window.DT_ENGINE.state && window.DT_UI.render) window.DT_UI.render(true);
  };

  load();
  apply();
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', A.init);
  else A.init();
})();
