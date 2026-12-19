# Device Tycoon — Online Accounts, Cloud Saves & 24/7 Simulation

## Phase 1 audit (existing project)

### Frontend
- Pure static site, no build step: `index.html` arcade + `games/device-tycoon.html` shell.
- Game code in `games/dt/`:
  - `data.js` — catalogs + `DATA.SAVE_VERSION = 8`.
  - `engine.js` (1,343 lines) — the whole simulation. Key facts:
    - `engine.tick()` advances exactly **one game day** and calls, in order:
      `tickProduction, tickSales, tickProjects, tickEmployees, tickCompetitors, tickMarketing, tickEvents`, `monthClose`, and (on day 15) `autosave`.
    - Real-time mapping: `TICK_MS = 1600` → 1 game day = 1.6 s at **1×**, 0.8 s at **2×**, 0.4 s at **4×**. `setSpeed(0)` pauses and stops the timer.
    - Event system: `engine.on/emit/notify` — no DOM coupling.
    - Save format: one JSON blob, `engine.migrate()` upgrades old versions up to `SAVE_VERSION`; saves validated on load (money number, meta, time).
    - Already proven to run headless in Node: `tests/dt-engine.test.cjs` evals it with `window`/`localStorage` stubs and drives ticks directly. **This makes the same engine usable as the authoritative server-side simulator.**
- `ui.js` — views + shell (sidebar, topbar `dt-date / dt-money / dt-rep`, speed buttons), renders into `#dt-view`.

### Current persistence (what must be preserved)
- Saves live **only in `localStorage`**: keys `dtc-slot-1`, `dtc-slot-2`, `dtc-slot-3`, `dtc-slot-auto` (`SAVE_PREFIX = 'dtc-slot-'`).
- Autosave writes the `auto` slot on the 15th of every game month; manual saves via the UI. No account, no sync, no server state. Local saves must keep working and must be migratable.

### Backend
- `api/leaderboard.js` — single Vercel function (Vercel KV / Upstash REST) for arcade scores. No auth, no game data.
- `server.js` — Express for local dev (`npm start`), same leaderboard API.
- **No existing authentication, no database, no accounts.** → Supabase (Auth + Postgres) is adopted per the brief.

### Deployment
- Vercel static + functions (`vercel.json`: `cleanUrls`, security headers, `no-store` on `/api/*`). Node 18+ runtime available for new functions. Vercel Cron available for scheduled jobs (Hobby plan: 2 crons, daily granularity — see DEPLOYMENT.md for the external-scheduler fallback; the design does not *depend* on cron frequency).

### Gaps to close
| Gap | Solution |
|---|---|
| No accounts | Supabase Auth (email+password, verification, recovery) via REST — no plaintext passwords, no custom auth code |
| Local-only saves | Postgres tables with RLS; versioned concurrent saves |
| No server simulation | Reuse `engine.js` headless inside Vercel functions; authoritative catch-up simulation keyed by absolute game day |
| No backups | `backup_records` + scheduled jobs with retention |
| No admin/monitoring | `api/admin.js` gated by `ADMIN_EMAILS` |

## Architecture (phases 2–9)

```
Browser (local mode)                    Browser (logged in)
 └─ localStorage (unchanged)             ├─ plays live in engine.js
                                         ├─ heartbeat every 60 s → companies.active_until
                                         ├─ pushes saves with version check (conflict-safe)
                                         └─ pulls server-advanced state + offline report
                                                   │
Vercel Functions (service key) ────────────────────┘
 ├─ /api/sim      cron + on-demand: authoritative catch-up simulation (idempotent, capped)
 ├─ /api/backup   create/restore/rename/delete/validate/download (ownership-checked)
 ├─ /api/admin    stats for ADMIN_EMAILS
 └─ /api/config   public runtime config (URL + anon key only)
                                                   │
Supabase Postgres (RLS on every table) ────────────┘
 profiles · companies · backup_records · simulation_events · simulation_ticks
```

**Authoritative simulation (the core idea).** A company row stores the full game `state` (jsonb), `speed`, `paused`, `last_sim_at` (DB time), `abs_day` (absolute game-day counter) and `version`. 1 game day = `1600 ms ÷ speed`. Any processor (cron worker, or the game on load) advances a company by ticking `engine.tick()` once per due day up to a per-run cap, then persists with an optimistic `WHERE version = seen` update. Because processing always resumes from `last_processed` day state, ticks are **idempotent** — nothing can be processed twice, and no elapsed time is discarded (the remainder is simply processed next run / next load).

**Conflict safety.** Player heartbeat marks a company "active"; the worker skips active companies so live play and background sim don't write concurrently. Every write is a version-checked compare-and-swap; on mismatch the client is offered *load newer / overwrite (with automatic safety backup) / keep both*.

**Local-mode guarantee.** Without Supabase configured, the game behaves exactly as today (localStorage saves, local simulation). Cloud features light up only when `/api/config` returns a project URL.

### Table map (adapted to existing schema — there was none for game data)
| Prompt table | Implementation |
|---|---|
| profiles | `profiles` (trigger-created from `auth.users`) |
| companies | `companies` — one row per save slot; **is** the authoritative save slot + `simulation_state` |
| save_slots | slots are rows in `companies` (`unique(user_id, slot)`) |
| game_saves | covered by `backup_records` (type `manual`) to avoid duplicate state stores |
| backup_records | `backup_records` (type: auto_daily/auto_weekly/auto_monthly/manual/pre_restore/import) |
| simulation_state | columns on `companies` (`last_sim_at`, `abs_day`, `version`, `speed`, `paused`, `active_until`) |
| simulation_ticks | `simulation_ticks` journal (one row per catch-up run, trimmed by retention) |
| simulation_events | `simulation_events` (offline reports, marked seen) |
| account_settings | columns on `profiles` (display name, prefs) |

### Environment variables (all server-side except the two public ones)
- Public (served by `/api/config.js`): `SUPABASE_URL`, `SUPABASE_ANON_KEY`.
- Server-only: `SUPABASE_SERVICE_KEY`, `CRON_SECRET`, `ADMIN_EMAILS`.
See `.env.example`, `DEPLOYMENT.md`, `BACKUP_GUIDE.md`.

### Phase status
- Phase 1 audit — this document.
- Phase 2 accounts — Supabase Auth + profiles + account UI.
- Phase 3 cloud saves — versioned slot rows, migration of local saves, conflict resolution.
- Phase 4 24/7 sim — headless engine in `/api/sim`, cron + lazy catch-up, offline reports.
- Phase 5 backups — scheduled + manual + retention + safe restore (pre-restore backup always).
- Phase 6 DB & security — schema.sql with RLS, server-side validation, rate limiting, service key isolation.
- Phase 7 UI — account menu, cloud & backups page, cloud status — same dark theme.
- Phase 8 offline report — real diffs from the simulation, shown on return.
- Phase 9 admin — `/api/admin` + monitoring section on the Cloud page (admins only).
- Phase 10 tests — `tests/dt-cloud.test.cjs` (simulation idempotency, speeds, caps, conflicts, backups, retention, validation, admin gate, rate limit).
- Phase 11 deployment — `vercel.json` crons, `.env.example`, `DEPLOYMENT.md`, `BACKUP_GUIDE.md`.
