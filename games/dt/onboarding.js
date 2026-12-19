(function () {
  'use strict';

  const E = window.DT_ENGINE;
  const UI = window.DT_UI;
  const O = { active: false, step: 0 };
  window.DT_ONBOARDING = O;

  const steps = [
    { id: 'design', title: 'Design your first device', text: 'Open the 3D Design Studio and start a development project.', view: 'design', action: 'Open Design Studio', done: s => s.designs.length > 0 || s.designProjects.length > 0 },
    { id: 'factory', title: 'Build a factory', text: 'Create a production facility in Operations.', view: 'factories', action: 'Open Factories', done: s => s.factories.length > 0 },
    { id: 'team', title: 'Hire your production team', text: 'Hire Factory Workers so your production lines can run.', view: 'employees', action: 'Meet the team', done: s => s.employees.some(e => e.role === 'worker') },
    { id: 'launch', title: 'Launch your product', text: 'Choose a price and region to put your first product on sale.', view: 'products', action: 'Open Products', done: s => s.products.some(p => p.active) },
    { id: 'grow', title: 'Keep growing', text: 'Start research or sell your first units to complete the guided start.', view: 'research', action: 'Open Research', done: s => s.research.unlocked.length > 0 || s.totals.unitsSold > 0 }
  ];
  O.steps = steps;

  function removePanel() {
    const panel = document.getElementById('dt-tutorial');
    if (panel) panel.remove();
  }

  function render() {
    if (!O.active || !E.state) return removePanel();
    const step = steps[O.step];
    if (!step) return O.skip();
    let panel = document.getElementById('dt-tutorial');
    if (!panel) {
      panel = document.createElement('aside');
      panel.id = 'dt-tutorial';
      panel.className = 'dt-tutorial';
      panel.setAttribute('aria-live', 'polite');
      document.body.appendChild(panel);
    }
    const progress = Math.round(O.step / steps.length * 100);
    panel.innerHTML = `
      <div class="dt-tutorial-top"><span>GUIDED START · ${O.step + 1}/${steps.length}</span><button class="dt-tutorial-x" onclick="DT_ONBOARDING.skip()" aria-label="Skip tutorial">×</button></div>
      <strong>${step.title}</strong><p>${step.text}</p>
      <div class="dt-bar"><div style="width:${progress}%"></div></div>
      <div class="dt-actions"><button class="dt-btn dt-btn-primary" onclick="DT_ONBOARDING.go()">${step.action} →</button><button class="dt-btn" onclick="DT_ONBOARDING.skip()">Skip</button></div>`;
  }

  function completeIfNeeded() {
    if (!O.active || !E.state) return;
    const step = steps[O.step];
    if (!step || !step.done(E.state)) return;
    O.step++;
    E.state.meta.tutorialStep = O.step;
    if (O.step >= steps.length) {
      O.active = false;
      E.state.meta.tutorialSeen = true;
      removePanel();
      if (UI && UI.toast) UI.toast('🎉', 'Guided start complete — your company is ready to grow!', 'success');
      return;
    }
    if (UI && UI.toast) UI.toast('🎯', `Next: ${steps[O.step].title}`, 'info');
    render();
  }

  O.start = function (force) {
    if (!E.state || !document.body) return;
    if (!force && E.state.meta.tutorialSeen) return;
    if (force) {
      E.state.meta.tutorialSeen = false;
      E.state.meta.tutorialStep = 0;
    }
    O.active = true;
    O.step = Math.max(0, Math.min(steps.length - 1, Number(E.state.meta.tutorialStep) || 0));
    render();
    completeIfNeeded();
  };

  O.go = function () {
    const step = steps[O.step];
    if (!step) return;
    if (UI && UI.nav) UI.nav(step.view);
    completeIfNeeded();
  };

  O.skip = function () {
    if (E.state) {
      E.state.meta.tutorialSeen = true;
      E.state.meta.tutorialStep = steps.length;
    }
    O.active = false;
    removePanel();
    if (UI && UI.toast) UI.toast('💡', 'Tutorial skipped. You can replay it from Settings.', 'info');
  };

  E.on('tick', completeIfNeeded);
  E.on('state', completeIfNeeded);
})();
