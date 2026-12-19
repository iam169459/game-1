(function () {
  'use strict';

  const KEY = 'dtc-theme';
  const T = {};
  window.DT_THEME = T;

  function savedTheme() {
    try { return localStorage.getItem(KEY) === 'light' ? 'light' : 'dark'; } catch (e) { return 'dark'; }
  }

  function apply(theme) {
    const light = theme === 'light';
    document.body.classList.toggle('dt-light', light);
    document.body.classList.toggle('arcade-light', light);
    document.documentElement.dataset.theme = light ? 'light' : 'dark';
    const themeColor = document.querySelector('meta[name="theme-color"]');
    if (themeColor) themeColor.content = light ? '#f3f6fc' : '#0b1020';
    document.querySelectorAll('[data-theme-toggle]').forEach(button => {
      button.setAttribute('aria-pressed', light ? 'true' : 'false');
      button.setAttribute('aria-label', light ? 'Switch to dark theme' : 'Switch to light theme');
      button.title = light ? 'Switch to dark theme' : 'Switch to light theme';
    });
    return theme;
  }

  T.apply = apply;
  T.toggle = function () {
    const theme = document.body.classList.contains('arcade-light') || document.body.classList.contains('dt-light') ? 'dark' : 'light';
    try { localStorage.setItem(KEY, theme); } catch (e) {}
    apply(theme);
    window.dispatchEvent(new CustomEvent('dt-theme-change', { detail: { theme } }));
    if (window.DT_UI && window.DT_ENGINE && window.DT_ENGINE.state && window.DT_UI.render) window.DT_UI.render(true);
    return theme;
  };

  apply(savedTheme());
  document.querySelectorAll('[data-theme-toggle]').forEach(button => button.addEventListener('click', T.toggle));
})();
