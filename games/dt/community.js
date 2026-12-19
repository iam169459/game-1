(function () {
  'use strict';

  const E = window.DT_ENGINE;
  const UI = window.DT_UI;
  const C = { friends: [], friendsOnly: false, entries: { season: [], designs: [] }, errors: {}, lastLoad: 0, loading: false };
  window.DT_COMMUNITY = C;

  const esc = value => UI.esc(value);
  const seasonGame = 'device-tycoon-season';
  const designGame = 'device-tycoon-designs';

  function seasonLabel() {
    const s = E.state;
    return `${s.time.year} · Q${Math.ceil(s.time.month / 3)}`;
  }

  function loadFriends() {
    try {
      const saved = JSON.parse(localStorage.getItem('dtc-community-friends') || '[]');
      C.friends = Array.isArray(saved) ? saved.filter(name => typeof name === 'string').slice(0, 30) : [];
    } catch (e) { C.friends = []; }
  }

  function saveFriends() {
    try { localStorage.setItem('dtc-community-friends', JSON.stringify(C.friends)); } catch (e) {}
  }

  function filterEntries(entries) {
    if (!C.friendsOnly) return entries;
    const names = new Set([E.state.meta.companyName, ...C.friends].filter(Boolean).map(name => name.trim().slice(0, 20).toLowerCase()));
    return entries.filter(entry => names.has(String(entry.name || '').trim().toLowerCase()));
  }
  C.filterEntries = filterEntries;

  function rows(entries, emptyText) {
    if (!entries.length) return `<p class="dt-muted dt-small">${emptyText}</p>`;
    return `<div class="dt-community-table">${entries.map((entry, index) => `<div class="dt-community-row"><span class="dt-rank">${index + 1}</span><span class="dt-community-name">${esc(entry.name)}</span><strong>${Number(entry.score || 0).toLocaleString()}</strong></div>`).join('')}</div>`;
  }

  function renderAll() {
    const season = document.getElementById('dt-season-entries');
    const designs = document.getElementById('dt-design-entries');
    const friends = document.getElementById('dt-friend-entries');
    if (season) season.innerHTML = C.errors.season ? `<p class="dt-bad dt-small">${esc(C.errors.season)}</p>` : rows(C.entries.season, 'No season scores yet — submit your company valuation.');
    if (designs) designs.innerHTML = C.errors.designs ? `<p class="dt-bad dt-small">${esc(C.errors.designs)}</p>` : rows(C.entries.designs, 'No design entries yet — share your best design.');
    if (friends) {
      const combined = [
        ...C.entries.season.map(entry => ({ ...entry, kind: 'Season' })),
        ...C.entries.designs.map(entry => ({ ...entry, kind: 'Design' }))
      ];
      const filtered = filterEntries(combined);
      friends.innerHTML = `<p class="dt-muted dt-small">${C.friendsOnly ? 'Showing your friends and company only.' : 'Showing the global community board.'}</p>` + rows(filtered, 'Add a friend or turn off the friend filter.');
    }
    const chipWrap = document.getElementById('dt-friend-chips');
    if (chipWrap) chipWrap.innerHTML = C.friends.map((name, index) => `<span class="dt-friend-chip">${esc(name)}<button onclick="DT_COMMUNITY.removeFriend(${index})" aria-label="Remove ${esc(name)}">×</button></span>`).join('');
  }

  async function request(game, options) {
    const response = await fetch(`/api/leaderboard?game=${encodeURIComponent(game)}`, options);
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || 'Community leaderboard unavailable');
    return data;
  }

  async function loadKind(kind) {
    const game = kind === 'season' ? seasonGame : designGame;
    try {
      const data = await request(game);
      C.entries[kind] = data.entries || [];
      delete C.errors[kind];
    } catch (error) {
      C.errors[kind] = error.message;
    }
    renderAll();
  }

  C.afterRender = function () {
    renderAll();
    const now = Date.now();
    if (C.loading || now - C.lastLoad < 10000) return;
    C.lastLoad = now;
    C.loading = true;
    Promise.all([loadKind('season'), loadKind('designs')]).finally(() => { C.loading = false; });
  };

  C.submitSeason = function () {
    const s = E.state;
    const score = Math.min(1000000000, Math.round(E.valuation()));
    if (score <= 0) return UI.toast('⚠️', 'Build some company value before submitting.', 'warn');
    UI.confirmModal('Submit season score', `Submit ${s.meta.companyName} with a valuation of $${score.toLocaleString()} to the ${seasonLabel()} season?`, async () => {
      try {
        const data = await request(seasonGame, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: s.meta.companyName, score }) });
        C.entries.season = data.entries || [];
        delete C.errors.season;
        UI.toast('🏆', `Season score submitted — rank #${data.rank}`, 'success');
        renderAll();
      } catch (error) { UI.toast('⚠️', error.message, 'warn'); }
    });
  };

  C.submitDesign = function (designId) {
    const design = E.state.designs.find(item => item.id === designId);
    if (!design) return;
    const score = E.designValue(design);
    request(designGame, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: `${design.name} G${design.generation || 1}`.slice(0, 20), score }) })
      .then(data => {
        C.entries.designs = data.entries || [];
        delete C.errors.designs;
        UI.toast('🎨', `Design submitted — rank #${data.rank}`, 'success');
        renderAll();
      })
      .catch(error => UI.toast('⚠️', error.message, 'warn'));
  };

  C.addFriend = function () {
    const input = document.getElementById('dt-friend-name');
    if (!input) return;
    const name = input.value.trim().slice(0, 20);
    if (!name) return UI.toast('⚠️', 'Enter a player name first.', 'warn');
    if (C.friends.some(friend => friend.toLowerCase() === name.toLowerCase())) return UI.toast('⚠️', 'That friend is already on your list.', 'warn');
    C.friends.push(name);
    saveFriends();
    input.value = '';
    renderAll();
  };

  C.removeFriend = function (index) {
    if (!C.friends[index]) return;
    C.friends.splice(index, 1);
    saveFriends();
    renderAll();
  };

  C.toggleFriendsOnly = function (enabled) {
    C.friendsOnly = !!enabled;
    renderAll();
  };

  UI.views.community = function () {
    const s = E.state;
    return `
      <div class="dt-cards">
        <div class="dt-card dt-stat dt-stat-accent"><div class="dt-stat-label">Active season</div><div class="dt-stat-value">${seasonLabel()}</div><div class="dt-stat-sub">Submit your company valuation</div></div>
        <div class="dt-card dt-stat"><div class="dt-stat-label">Design entries</div><div class="dt-stat-value">${s.designs.length}</div><div class="dt-stat-sub">Share your best product designs</div></div>
        <div class="dt-card dt-stat"><div class="dt-stat-label">Friends</div><div class="dt-stat-value">${C.friends.length}</div><div class="dt-stat-sub">Filter the community board locally</div></div>
      </div>
      <div class="dt-cols">
        <div class="dt-card"><div class="dt-card-head"><div><h3 class="dt-h3">${seasonLabel()} season</h3><p class="dt-muted dt-small">Company valuation leaderboard</p></div><button class="dt-btn dt-btn-primary" onclick="DT_COMMUNITY.submitSeason()">Submit score</button></div><div id="dt-season-entries"></div></div>
        <div class="dt-card"><div class="dt-card-head"><div><h3 class="dt-h3">Design challenges</h3><p class="dt-muted dt-small">Higher design value climbs the board</p></div></div><div id="dt-design-entries"></div><div class="dt-actions dt-community-design-actions">${s.designs.map(design => `<button class="dt-btn" onclick="DT_COMMUNITY.submitDesign('${design.id}')">Submit ${esc(design.name)}</button>`).join('')}</div></div>
      </div>
      <div class="dt-card"><div class="dt-card-head"><div><h3 class="dt-h3">Friend leaderboard</h3><p class="dt-muted dt-small">Friend names are stored only in this browser</p></div></div><div class="dt-row dt-friend-add"><input id="dt-friend-name" class="dt-input" maxlength="20" placeholder="Player name" aria-label="Friend player name"><button class="dt-btn dt-btn-primary" onclick="DT_COMMUNITY.addFriend()">Add friend</button></div><div id="dt-friend-chips" class="dt-friend-chips"></div><label class="dt-check"><input type="checkbox" ${C.friendsOnly ? 'checked' : ''} onchange="DT_COMMUNITY.toggleFriendsOnly(this.checked)"> Show friends and my company only</label><div id="dt-friend-entries"></div></div>`;
  };

  loadFriends();
})();
