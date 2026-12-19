# DEPLOYMENT.md — Device Tycoon online accounts, cloud saves & 24/7 simulation

The web app deploys exactly as before (static site + Vercel functions). The cloud
layer adds Supabase (auth + Postgres) and a scheduled simulation worker.

## 1. Create the Supabase project

1. Create a project at [supabase.com](https://supabase.com).
2. SQL Editor → run `supabase/schema.sql` in full. This creates:
   `profiles`, `companies`, `backup_records`, `simulation_events`, `simulation_ticks`,
   the signup trigger, the `admin_stats()` RPC, and **Row Level Security on every table**.
   To undo: `supabase/rollback.sql` (destructive — dump first).
3. Authentication → Providers → Email: keep "Confirm email" ON (email verification).
4. Authentication → URL Configuration → set the Site URL to your Vercel URL and add it
   to Redirect URLs, so password-recovery links work.

## 2. Environment variables (Vercel → Settings → Environment Variables)

See `.env.example` for the exact list. Summary:

| Variable | Scope | Purpose |
|---|---|---|
| `SUPABASE_URL` | public | served to browsers by `/api/config.js` |
| `SUPABASE_ANON_KEY` | public | client auth + RLS-scoped queries |
| `SUPABASE_SERVICE_KEY` | server-only | API functions (bypasses RLS, always scoped by verified JWT) |
| `CRON_SECRET` | server-only | authenticates the simulation cron |
| `ADMIN_EMAILS` | server-only | comma-separated admin emails for `/api/admin` |

Redeploy after adding variables.

## 3. Always-on simulation worker (required for continuous progression)

Vercel Functions are request-driven and do not stay alive as a permanent process.
The included `worker/` service polls the authenticated simulation endpoint and must be
deployed separately as a persistent background worker for near-continuous progression.

1. Deploy this repository as a Background Worker on Render, Railway, Fly.io, or a VPS.
2. Set its start command to `npm run worker`.
3. Set `SIMULATION_API_URL=https://YOUR-VERCEL-DOMAIN/api/sim`.
4. Set `CRON_SECRET` to the same strong secret configured in Vercel.
5. Enable automatic restart on failure and monitor the worker logs.

See [worker/README.md](worker/README.md) for complete environment-variable and container
instructions. The worker uses bounded batches and retries; missed simulation time remains
owed and is resumed, rather than silently discarded.

## 4. Scheduled backups (Vercel Cron fallback)

`vercel.json` retains one daily cron:
- `0 3 * * *` → `/api/sim?mode=backup` — runs daily backup creation and retention
  (last 7 daily / 4 weekly / 3 monthly; weekly on Sundays, monthly on the 1st).

The persistent worker also calls this idempotent mode while active. Vercel Cron is a
fallback for scheduled backups, not a replacement for the persistent worker. Without
the worker, offline progress is eventually caught up on the next scheduled run or the
next player login, but it is not continuously processed.

Each API pass is capped at 120 game days per company. The remainder stays due and is
processed by subsequent worker runs or on-demand catch-up.

## 5. How simulation correctness works

- Each company row stores full game state, `speed`, `paused`, `last_sim_at` (server
  time) and `abs_day` (absolute game-day counter). 1 game day = 1600 ms ÷ speed.
- The worker skips companies that are paused or actively played (`active_until`
  heartbeat, refreshed by the browser every 60 s).
- Every write is an optimistic compare-and-swap on `version`; if a write loses the
  race it is discarded (identical work) or resolved by the player (conflict modal:
  load cloud copy / overwrite with an automatic safety backup).

## 6. Local development

`npm start` runs the Express server. Cloud features activate automatically when
`SUPABASE_URL` + `SUPABASE_ANON_KEY` are provided to `/api/config.js`; without them
the game runs in local mode (localStorage only), exactly as before.

## 7. Verify the deployment

- `GET /api/sim` → `{"ok":true,...}` (health).
- Sign up in-game → check email → sign in → Settings/Cloud page shows your account.
- Close the browser for a few minutes at 4× speed → sign back in → the offline
  progress report should show real production/sales/finance deltas.
- Admin: with your email in `ADMIN_EMAILS`, the Cloud page shows the monitoring panel.

## 8. PWA and offline behavior

- `manifest.webmanifest` and `icons/` provide install metadata and home-screen icons.
- `sw.js` precaches only static HTML, CSS, JavaScript, and icons. `/api/` requests are never cached, so leaderboard, authentication, backup, and cloud simulation traffic always uses the network.
- Register the service worker over HTTPS or localhost. Offline navigation falls back to cached pages; Device Tycoon continues in local mode when cloud configuration is unavailable.
- After changing precached assets, bump `CACHE` in `sw.js` so returning users receive the new shell.
