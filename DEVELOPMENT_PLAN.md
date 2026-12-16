# Device Tycoon — Development Plan

Living document for the Device Tycoon evolution project. Created during the STEP 1 repository audit.
Baseline: commit `c625a3e` (PR #2). All tests green (`npm test`). P1 complete: save version is now 2 (calendar migration from v0/v1).

---

## 1. Architecture Overview

- **Hosting:** Vercel static site + zero-dependency serverless function (`api/leaderboard.js`, unrelated to this game). No build step. Device Tycoon must stay framework-free and Vercel-compatible.
- **Game structure (all client-side, no frameworks):**
  - `games/device-tycoon.html` — shell: layout, topbar (date, cash, reputation, speed controls), sidebar, CSS (dark/light themes via CSS variables, responsive).
  - `games/dt/data.js` — static catalogs: 8 device types, 34 components in 9 categories, CPU archs/nodes, 31-node research tree, 6 regions, 5 competitor seeds, 7 employee roles, 4 campaign types, 5 event templates, difficulty presets.
  - `games/dt/engine.js` — simulation core (`window.DT_ENGINE`): game state, clock (1 tick = 1 day, 1.6 s at 1×), all daily systems (production → sales → projects → employees → competitors → marketing → events), monthly close (payroll, upkeep, interest, taxes, candidate refresh, valuation snapshot), save/load with validation + version migration.
  - `games/dt/ui.js` — 13 views, canvas line/donut charts, modal/toast system, new-game flow, save-slot UI. Render throttled to 400 ms; re-renders on engine `tick`/`notify`/`month` events.
  - **Decoupling:** engine never touches the DOM; UI communicates through engine API + event listeners (`engine.on`). This keeps the headless test suite possible.
- **Tests:** `tests/dt-engine.test.cjs` (headless engine, 55+ assertions incl. 24-month scripted playthrough), `tests/dt-ui.test.cjs` (jsdom page-level smoke test). Run via `npm test`.
- **State shape (summary):** `meta, time, money, reputation, tech[category→tier], mods, designs[], products[], chips[], chipProjects[], osProjects[], osReleases[], factories[] (jobs[]), inventory{}, employees[], candidates[], research{unlocked,active}, campaigns[], regionBrand{}, regionsUnlocked[], competitors[] (products[]), marketEvent, finance{history[],loans[]}, valuationHistory[], salesHistory[], notifications[], totals`.

## 2. Existing Functionality (verified working, retain)

- Game clock with pause/1×/2×/4×; pausing clears the interval — no simulation runs while paused.
- 8 device types with per-type part lists and stat weights; design studio computes cost/perf/quality/appeal/value from chosen components; suggested price.
- Component economy: auto-buy at market price with discount/event modifiers; inventory consumption per unit produced.
- Production: lines, worker staffing, skill-scaled output, defect rates, job queues.
- Sales model: value/price/brand/momentum share vs competitor products per segment; regional demand with population, demand bias, brand; stock-outs lose momentum.
- 5 AI competitors: persistent tech-level growth, periodic product launches, momentum decay, product retirement.
- Chip lab (arch/cores/clock/node → perf/efficiency/unit cost; chips usable as components) and OS lab (budget/scope/focus, bugs, releases, updates, license cost; quality flows into device quality/appeal).
- Research tree (31 nodes, prerequisites, RP + money costs, component-tier unlocks, global modifiers).
- Employees: 7 roles with mechanical effects, candidate pool, training, raises, satisfaction drift, quits.
- Finance: revenue/COGS/payroll/upkeep/R&D/interest tracked from actual transactions, 19% quarterly tax, loans with amortization + debt cap, monthly P&L history, valuation, company tiers.
- Marketing campaigns (4 types, cost, duration, region/product targeting, marketer effectiveness).
- World: 6 regions, unlock costs, brand per region, factory placement.
- Events: 5 templates with durations (holiday, hype, shortage, recession, viral).
- Saves: 3 manual slots + autosave, metadata, corruption detection/removal, version migration chain, future-version rejection.
- UI: 13 views, valuation/revenue charts, market share donut, modals, toasts, dark/light themes, responsive.

## 3. Known Bugs (verified during audit)

| # | Severity | Description |
|---|----------|-------------|
| B1 | High | **Campaigns never affect sales.** `activeCampaignBoost()` is defined but never called by the sales model — campaigns cost money with zero gameplay effect. |
| B2 | High | **Viral Review event's `playerBoost` is never applied** to demand — only used to pick the toast color. |
| B3 | Medium | **Finance "Debt" card renders a placeholder** — `Math.round((1 - (s.money > 0 ? 0 : 0)) * 100) + '%'` always shows "0%". |
| B4 | Medium | **Invalid calendar dates:** every month has 30 days (Feb 30, etc.). Date label math (`day % 30`) is fragile. |
| B5 | Medium | **`consumeComponents` can partially purchase** components, then return `false` when money runs out mid-loop — inconsistent transactions. |
| B6 | Low | **`playerShare()`/share history track smartphones only**, regardless of what the player sells. |
| B7 | Low | **Competitors never adjust prices after launch** and ignore events (recession, holidays) — static pricing. |
| B8 | Low | Products auto-created by production sell immediately at a default 1.6× cost price even before an explicit launch. |

## 4. Missing Functionality (gap analysis vs. target spec)

- Device design: development budget/time (designs are instant), model names, generations, appearance/dimensions/weight/colors, target segment, cooling & GPU component categories, power-consumption stat.
- Chip lab: GPU development, chip families, heat output, manufacturing complexity.
- Research: no required-employee thresholds; no "research duration" separate from RP accumulation (equivalent in practice but not configurable).
- Factories: no upgrades, maintenance, warehouse capacity, efficiency investment (efficiency is fixed at 1.0).
- Employees: no promotions; missing chip-designer / hardware-developer style roles (engineers cover this partially).
- Products: no model numbers, generations, product-line upgrades, discontinued-product archive.
- Market: no customer segments/price sensitivity differentiation; competitors don't research or respond to conditions.
- Marketing: no launch events, sponsorships, retail partnerships.
- Finance: no cash-flow statement; reports are tables only (no interactive drill-down).
- World: no regional offices/distribution centers or regional taxes.
- Saves: no import/export.
- Dashboard: no production/sales reports, competitor alerts, or milestones.
- No weekly processing (daily + monthly only).

## 5. Planned Development Phases

Each phase: implement → test (`npm test` + targeted assertions) → commit separately.

| Phase | Scope | STEP |
|-------|-------|------|
| **P1 — Engine correctness & clock** ✅ | Fix B1–B5: wire campaign boost + event playerBoost into sales; real calendar (variable month lengths, correct date labels, no Feb 30); make `consumeComponents` transactional (pre-check all costs); fix Debt card; add weekly processing hook; per-segment player share (B6). Regression-test all. **DONE — commit `P1`, save v1→v2 migration added.** | 2 |
| **P2 — Device design depth** ✅ | Development budget/time for designs, model names + generations, appearance/weight/dimensions/color options (cosmetic stats feeding appeal), cooling category + power consumption stat, target segment selection. **DONE — designs are now development projects (budget $20k–$200k → 5–40 days, designer/engineer-driven progress, polish bonus); new `SEGMENTS` (budget/mid/premium/flagship → demand & price-tolerance multipliers), `APPEARANCES` + 8 `COLORS` feeding appeal; cooling component category (4 tiers) on laptop/desktop/console with power draw & battery-life math; `deviceSpecs()` computes weight/dimensions; save v2→v3 migration.** | 3 |
| **P3 — Chip lab depth** ✅ | GPU development, chip families, heat output, manufacturing complexity; heat/compat constraints on device designs. **DONE — chip projects take a GPU tier (none/integrated/mid/halo, research-gated) and a family name; finished chips carry gpu, heat and complexity (1–10) stats and cost scales with them; families shorten later projects (−5%/chip, cap −15%) and add small perf/gpu bonuses; device designs apply thermal throttling: hot chips lose perf/quality unless the device's cooling (per-type base + cooling component) dissipates the heat — design preview shows a throttling warning; save v3→v4 migration for old chips.** | 4 |
| **P4 — OS lab polish** ✅ | Compatibility management per device type, licensing income option, OS teams (programmer allocation). **DONE — OS projects pick supported device types (each adds dev time); using an OS on an unsupported type costs −10 quality / −8 appeal with a design-preview warning and ⚠️ hints in the OS picker; `licenseOs()` signs a 12-month OEM deal paying quality×compat-scaled monthly income but lets competitors learn (+tech); updates can extend compatibility; per-project programmer assignment (focused ×1.2 vs shared pool split across projects) with team UI + quick-hire; licensing income flows through monthClose P&L and the finance view; save v4→v5 migration.** | 5 |
| **P5 — Research expansion** ✅ | Cooling tech branch, required-employee minimums, configurable durations, unlock interplay with new component categories. **DONE — new cooling research branch (Heat Pipe → Vapor Chamber → Liquid Cooling) gating cooling component tiers 2–4 incl. new k_5 dual-chamber loop; staff minimums on advanced nodes (proc/os/ai/materials/cooling) block starting research with a clear "Needs N Engineers" message in tree + toast; ⚡ Rush option completes an active project instantly for $250/RP (charged to R&D); research view shows cooling tier stat card, staff lines and rush buttons; save v5→v6 migration defaults tech.cooling.** | 6 |
| **P6 — Factory management** ✅ | Upgrades, maintenance (efficiency decay + repair), warehouse capacity, quality-control investment. **DONE — factory ⚡ upgrades (5 levels, +80 u/line each, escalating cost & upkeep), monthly efficiency decay (−4%/mo, floor 55%) with warning at ≤65% and 🔧 repair scaled to decay; 🔍 quality-control investment (3 levels, −12% defects each); warehouse capacity (25k base + 10k/factory + 10k expansions) enforced transactionally in auto-buy — production stalls with a once-a-day warning when full, inventory untouched; factories view shows all controls + capacity bar; save v6→v7 migration.** | 7 |
| **P7 — Employees & products** | Promotions, chip-designer/hardware roles, product model/generation management, discontinuation archive, product-line upgrades. | 8, 9 |
| **P8 — Living market** | Competitor price adjustment, event-aware competitors, customer segments with price sensitivity, brand loyalty per segment, seasonal demand per region. | 10, 14 |
| **P9 — Marketing & finance depth** | Launch events, sponsorships, retail partnerships; cash-flow report; richer finance drill-down. | 11, 12 |
| **P10 — World expansion** | Regional offices/distribution centers, regional taxes, import/export costs. | 13 |
| **P11 — Dashboard intelligence** | Production/sales reports, competitor alerts, milestones, active-marketing summary. | 15 |
| **P12 — Save system completion** | Import/export, integrity checksum, migration tests for every schema change introduced above. | 16 |
| **P13 — Full cycle QA & tuning** | 17-step gameplay-cycle test, long-run performance (10+ in-game years), mobile responsiveness, balance pass. | 17 |

## 6. Working Rules

- Never remove working features; extend the existing engine/UI modules (no rewrite).
- All financial numbers must originate from engine transactions (single source of truth; no UI-side math).
- New state fields must ship with a save-migration step and a test assertion.
- Every phase ends with `npm test` green and a separate commit.
