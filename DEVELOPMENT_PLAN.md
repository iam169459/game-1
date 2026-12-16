# Device Tycoon Evolution — Development Plan

## 1. Repository audit (Step 1 findings)

### Architecture
- Static, no-build website: plain HTML/CSS/JS, deployed to Vercel (vercel.json, api/leaderboard.js serverless function, server.js for local dev).
- Global files: index.html (arcade hub), style.css (dark theme, CSS variables), favicon.svg.
- Shared leaderboard: games/leaderboard.js + lib/leaderboard-core.js + api/leaderboard.js (Vercel KV). Used only by the four arcade games.

### Device Tycoon — current state
- Single file: games/device-tycoon.html (~7.8 KB).
- Implemented: idle clicker loop — manual "Assemble device" button, 6 automated income lines (Workbench to Orbital Foundry), 3 chained upgrades, exponential costs (1.15x), localStorage autosave under key device-tycoon, manual reset.
- The interface described as existing in the mission brief (Dashboard, Products, Finance, Design Studio, Chip Lab, OS Lab, Research, Factories, Employees, Marketing, Market, World, game-speed controls, valuation, reputation, activity history) does NOT exist in the repository. The deployed URL matches this simple build.

### Conclusion
This is an evolution-by-rebuild: keep the file location, visual identity (dark theme, arcade shell), and migrate the existing save, but replace the single-file clicker with a modular simulation.

## 2. Existing functionality (to preserve)
- games/device-tycoon.html URL stays the entry point (redirects to the new app folder).
- Dark technology aesthetic from style.css variables.
- Autosave; existing progress converted into starting capital for the new simulation.
- Vercel static hosting compatibility (no build step, relative paths only).

## 3. Missing functionality (to build)
Full simulation: shared game clock, calendar, device Design Studio (8 categories, 10 hardware slots, design + business settings), Chip Lab (custom CPUs/GPUs), OS Lab, research tree, factories with production lines and inventory, employees (9 roles), product lifecycle and inventory, dynamic market with 5 persistent AI competitors, marketing campaigns, interconnected finance (ledger, taxes, loans), regional world expansion, random events, redesigned dashboard, multi-slot save system with versioning/export/import.

## 4. Known bugs / limitations of current build
- No calendar (no dates at all); setInterval keeps running regardless of any pause concept.
- Income is purely idle; no cost structure, so money has no meaning beyond buying lines.
- Old save (device-tycoon key) is a flat {money, clicks, counts, upg} object; it will be migrated, not reused.

## 5. Planned phases
1. Audit + plan (this document).
2. Simulation engine: calendar (correct month lengths, leap years), speed controls (pause/1x/2x/5x), daily tick, monthly/quarterly processing, finance core, random events.
3. Data layer: categories, component catalogs, tech tree, regions, competitors, events.
4. Save system v2: 3 slots + autosave, versioning, integrity check, migration of the legacy clicker save, export/import.
5. Design Studio, Chip Lab, OS Lab, Research UI + mechanics.
6. Factories, production, inventory, product lifecycle.
7. Employees, marketing, market + competitor AI, world regions.
8. Finance reports, dashboard redesign, activity history.
9. Full gameplay-cycle testing (per Step 17) and fixes.

Rules honored: no removed working features (old save migrated, arcade hub untouched), no placeholder-only buttons, no hardcoded financial outcomes, Vercel-compatible static files only, one commit per phase.