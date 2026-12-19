(function () {
  'use strict';

  const E = window.DT_ENGINE;
  const UI = window.DT_UI;

  function progressBar(current, target, unlocked) {
    const percent = unlocked ? 100 : Math.max(0, Math.min(100, current / target * 100));
    return `<div class="dt-bar"><div style="width:${percent}%;background:${unlocked ? 'var(--dt-ok)' : 'var(--dt-accent)'}"></div></div>`;
  }

  UI.views.achievements = function () {
    const s = E.state;
    const list = E.achievementProgress();
    const unlocked = list.filter(item => item.unlocked);
    const next = list.find(item => !item.unlocked);
    return `
      <div class="dt-cards">
        <div class="dt-card dt-stat dt-stat-accent"><div class="dt-stat-label">Achievement points</div><div class="dt-stat-value">${s.achievementPoints || 0}</div><div class="dt-stat-sub">Earn points by reaching company milestones</div></div>
        <div class="dt-card dt-stat"><div class="dt-stat-label">Badges unlocked</div><div class="dt-stat-value">${unlocked.length} / ${list.length}</div><div class="dt-stat-sub">${next ? `Next: ${next.name}` : 'Every badge unlocked'}</div></div>
        <div class="dt-card dt-stat"><div class="dt-stat-label">Company tier</div><div class="dt-stat-value">${E.companyTier().name}</div><div class="dt-stat-sub">Keep building toward your next milestone</div></div>
      </div>
      ${next ? `<div class="dt-card dt-next-milestone"><div><div class="dt-eyebrow">NEXT MILESTONE</div><strong>${next.icon} ${next.name}</strong><p class="dt-muted dt-small">${next.description}</p></div><div class="dt-next-progress">${progressBar(next.current, next.target, false)}<span class="dt-muted dt-small">${next.current.toLocaleString()} / ${next.target.toLocaleString()}</span></div></div>` : ''}
      <div class="dt-grid-2">
        ${list.map(item => `<div class="dt-card dt-achievement ${item.unlocked ? 'dt-unlocked' : ''}"><div class="dt-design-head"><span class="dt-design-icon">${item.icon}</span><div><strong>${item.name}</strong><div class="dt-muted dt-small">${item.description}</div></div><span class="dt-badge ${item.unlocked ? 'dt-badge-green' : ''}">${item.unlocked ? `Day ${s.achievements[item.id]}` : `+${item.points} pts`}</span></div><div class="dt-achievement-progress">${progressBar(item.current, item.target, item.unlocked)}<span class="dt-muted dt-small">${item.current.toLocaleString()} / ${item.target.toLocaleString()}</span></div></div>`).join('')}
      </div>`;
  };
})();
