(function () {
  const GAME = document.body.dataset.leaderboard;
  if (!GAME) return;
  const panel = document.getElementById('leaderboard');

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, c => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));
  }

  function render(entries) {
    if (!panel) return;
    if (!entries.length) {
      panel.innerHTML = '<h3>🏆 Leaderboard</h3><p class="lb-empty">No scores yet — be the first!</p>';
      return;
    }
    panel.innerHTML = '<h3>🏆 Leaderboard</h3>' + entries.map((e, i) =>
      `<div class="lb-row"><span class="rank">${i + 1}</span><span class="name">${escapeHtml(e.name)}</span><span class="score">${Number(e.score).toLocaleString()}</span></div>`
    ).join('');
  }

  async function refresh() {
    if (!panel) return;
    try {
      const res = await fetch(`/api/leaderboard?game=${encodeURIComponent(GAME)}`);
      if (!res.ok) throw new Error('unavailable');
      const data = await res.json();
      render(data.entries || []);
    } catch (e) {
      panel.innerHTML = '<h3>🏆 Leaderboard</h3><p class="lb-empty">Global leaderboard unavailable.</p>';
    }
  }

  async function submit(score, btn) {
    const saved = localStorage.getItem('arcade-name') || '';
    const input = prompt('Your name for the leaderboard:', saved);
    if (input === null) {
      btn.disabled = false;
      btn.textContent = '🏆 Save score';
      return;
    }
    const name = input.trim().slice(0, 20) || 'Anonymous';
    localStorage.setItem('arcade-name', name);
    btn.disabled = true;
    btn.textContent = 'Saving…';
    try {
      const res = await fetch(`/api/leaderboard?game=${encodeURIComponent(GAME)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, score })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'failed');
      btn.textContent = `Saved — rank #${data.rank}`;
      btn.disabled = true;
      render(data.entries || []);
    } catch (e) {
      btn.textContent = 'Save failed';
      btn.disabled = false;
    }
  }

  window.Leaderboard = {
    offer(score) {
      if (typeof score !== 'number') return;
      const overlayBtn = document.getElementById('overlay-btn');
      if (!overlayBtn) return;
      let btn = document.getElementById('lb-save');
      if (!btn) {
        btn = document.createElement('button');
        btn.id = 'lb-save';
        btn.className = 'primary secondary';
        overlayBtn.parentNode.insertBefore(btn, overlayBtn.nextSibling);
      }
      btn.disabled = false;
      btn.textContent = '🏆 Save score';
      btn.onclick = () => submit(score, btn);
    }
  };

  refresh();
  setInterval(refresh, 30000);
})();
