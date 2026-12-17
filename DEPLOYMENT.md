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

## 3. Scheduled simulation (Vercel Cron)

`vercel.json` defines:
- `*/10 * * * *` → `POST/GET /api/sim` — advances all due companies (catch-up, capped at
  120 game days per run; the remainder is processed on the next run or on load —
  **no game time is ever lost**, and nothing is processed twice).
- `0 3 * * *` → `/api/sim?mode=backup` — daily automatic backups + retention
  (last 7 daily / 4 weekly / 3 monthly; weekly on Sundays, monthly on the 1st).

> **Hobby-plan note:** Vercel Cron runs once per day on the Hobby plan. That is fine:
> correctness does not depend on cron frequency (catch-up is lazy and idempotent) —
> players simply see longer offline progress on return. For more frequent ticks, use
> any external scheduler (e.g. cron-job.org / Upstash QStash) hitting
> `POST /api/sim?key=<CRON_SECRET>` every 5–10 minutes, or upgrade to Pro.

## 4. How simulation correctness works

- Each company row stores full game state, `speed`, `paused`, `last_sim_at` (server
  time) and `abs_day` (absolute game-day counter). 1 game day = 1600 ms ÷ speed.
- The worker skips companies that are paused or actively played (`active_until`
  heartbeat, refreshed by the browser every 60 s).
- Every write is an optimistic compare-and-swap on `version`; if a write loses the
  race it is discarded (identical work) or resolved by the player (conflict modal:
  load cloud copy / overwrite with an automatic safety backup).

## 5. Local development

`npm start` runs the Express server. Cloud features activate automatically when
`SUPABASE_URL` + `SUPABASE_ANON_KEY` are provided to `/api/config.js`; without them
the game runs in local mode (localStorage only), exactly as before.

## 6. Verify the deployment

- `GET /api/sim` → `{"ok":true,...}` (health).
- Sign up in-game → check email → sign in → Settings/Cloud page shows your account.
- Close the browser for a few minutes at 4× speed → sign back in → the offline
  progress report should show real production/sales/finance deltas.
- Admin: with your email in `ADMIN_EMAILS`, the Cloud page shows the monitoring panel.
