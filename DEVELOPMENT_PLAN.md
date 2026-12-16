# Device Tycoon — Development Plan

## Step 1: Repository Audit

### Repository overview

- Pure static site (HTML/CSS/JS, no build step, no framework), deployed on Vercel.
- `index.html` — arcade landing page linking to individual games.
- `games/*.html` — self-contained games. `games/device-tycoon.html` is Device Tycoon.
- `api/leaderboard.js` + `lib/leaderboard-core.js` + `server.js` — optional global leaderboard backend (Vercel Functions + KV). Not used by Device Tycoon.
- `style.css` — shared dark-tech design system (CSS variables: `--bg #0f1220`, `--panel #1b1f35`, `--accent #7c5cff`, `--text`, `--muted`).
- `vercel.json` — security/cache headers, `cleanUrls: true`. The live URL `/games/device-tycoon` maps to `games/device-tycoon.html`; this URL must be preserved.

### Existing Device Tycoon functionality (audit result)

The current `games/device-tycoon.html` (243 lines) is a simple idle clicker:

- Click "Assemble device" for manual income.
- Six purchasable income lines (Workbench → Orbital Foundry) with 1.15× cost scaling.
- Three linear upgrades (Pro Toolkit, Ergonomic Workshop, AI Optimization).
- Autosave to `localStorage` key `device-tycoon` every 5 s; manual reset.

**Important audit finding:** the multi-page interface referenced in the project brief (Dashboard, Products, Finance, Design Studio, Chip Lab, OS Lab, Research, Factories, Employees, Marketing, Market, World, Settings, speed controls, valuation, activity history) does **not exist** in the repository. The brief describes the target, not the current state. The upgrade therefore builds these systems for real, on top of the existing shell, rather than auditing/preexisting code that was never written.

### Architecture of the upgrade

- `games/device-tycoon.html` stays the entry point (URL unchanged). It becomes the app shell: sidebar navigation, top bar (cash, valuation, date, speed controls), and page containers. It loads plain scripts (no ES modules, no build step — keeps file:// and Vercel compatibility).
- New `games/tycoon/` directory with modular scripts sharing a single `DT` namespace:
  - `data.js` — static catalogs: device categories, components, processors/architectures/nodes, research tree, OS features, regions, events, competitor definitions.
  - `state.js` — game-state model, save/load (3 slots + autosave), versioning, checksum integrity, migration of the legacy clicker save, import/export.
  - `engine.js` — the single simulation clock: daily/weekly/monthly/yearly processing, production, sales, employees, research, chips, OS, competitors, marketing, finance, events. All systems read the same clock; pause stops everything.
  - `ui.js` — rendering and event wiring for every page.
- No backend dependencies; all state in `localStorage`. Vercel-compatible static files only.

### Known issues in the current code

- Income is purely clicker/idle arithmetic; no economy, products, or simulation.
- `state.total` conflates "total cps bought" with progress; no date/time system.
- Autosave has no versioning, integrity check, or multiple slots; reset can silently destroy progress.
- Legacy save will be migrated (clicker money converts to starting capital bonus) rather than silently discarded.

### Planned development phases

1. **Engine core** — calendar (safe month lengths, no Feb 30), speeds (pause/1×/2×/3×), tick loop, finance ledger, single simulation clock. *(done in this PR — Steps 2, 12, 16 core)*
2. **Data catalogs** — device categories/components, chips, research tree, OS, regions, events. *(done)*
3. **Company systems** — Design Studio, Chip Lab, OS Lab, Research, Factories + component inventory, Employees. *(done)*
4. **Market systems** — Products/inventory/sales, competitors with persistent progression, marketing campaigns, world regions, events. *(done)*
5. **Interface** — all pages, dashboard with real-time simulation data, charts, toasts, activity log. *(done)*
6. **Save system** — slots, autosave, versioning, integrity, migration, import/export. *(done)*
7. **Testing** — Node smoke test of the full gameplay cycle (design → manufacture → launch → sell → profit → next generation), pause/speed, calendar edge cases, financial consistency. *(done)*

### Deliberate scope decisions

- Competitors are simulated (tech level, cash, product launches, pricing, share) — not placeholder stat dummies.
- All financial numbers originate from ledger entries written by actual game events; no hardcoded outcomes.
- The legacy clicker mechanics are superseded; the legacy save is offered for migration on first load of the new version.
