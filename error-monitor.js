(function () {
  'use strict';
  const KEY = 'arcade-error-log-v1';
  const read = () => {
    try {
      const value = JSON.parse(localStorage.getItem(KEY) || '[]');
      return Array.isArray(value) ? value : [];
    } catch (error) {
      return [];
    }
  };
  const record = (kind, message, source) => {
    const entry = {
      at: Date.now(),
      kind: String(kind || 'error').slice(0, 30),
      message: String(message || 'Unknown browser error').slice(0, 300),
      source: String(source || location.pathname).split('?')[0].slice(0, 300)
    };
    try {
      const events = read();
      events.unshift(entry);
      localStorage.setItem(KEY, JSON.stringify(events.slice(0, 20)));
    } catch (error) {}
  };
  window.ArcadeErrors = {
    list: read,
    record,
    clear: () => { try { localStorage.removeItem(KEY); } catch (error) {} }
  };
  window.addEventListener('error', event => record('error', event.message, event.filename));
  window.addEventListener('unhandledrejection', event => {
    const reason = event.reason;
    record('promise', reason && reason.message ? reason.message : reason, location.pathname);
  });
})();
