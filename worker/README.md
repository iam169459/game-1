# Device Tycoon simulation worker

This is the always-on process that advances companies while nobody has the game open.
The Vercel website and API remain serverless; this worker runs as a separate background
service and calls the authenticated `/api/sim` endpoint.

## Deploy as a background worker

Use a persistent background-worker service on Render, Railway, Fly.io, or a VPS.
Do not deploy this as a Vercel Function or as a short-lived web request.

**Build command:** `npm install` (there are no additional worker dependencies)

**Start command:** `npm run worker`

Set these environment variables on the worker:

| Variable | Value |
|---|---|
| `SIMULATION_API_URL` | `https://YOUR-VERCEL-DOMAIN/api/sim` |
| `CRON_SECRET` | The same strong random secret configured in Vercel |
| `WORKER_BUSY_INTERVAL_MS` | Optional; default 1000 |
| `WORKER_IDLE_INTERVAL_MS` | Optional; default 10000 |
| `WORKER_TIMEOUT_MS` | Optional; default 55000 |

Set `CRON_SECRET` in Vercel Project Settings → Environment Variables too, then redeploy
the Vercel project. Keep it secret and never put it in browser variables or Git.

The worker calls the API with `mode=backup`; due simulation is processed and the backup
routine runs idempotently. It polls quickly while time is being advanced and backs off
when idle or if the API is temporarily unavailable. It automatically retries transient
failures and exits cleanly on SIGTERM/SIGINT.

## Operations

- Keep the worker service running continuously and enable automatic restart on failure.
- Watch its logs for `processedDays`, backup counts, and errors.
- Keep the existing Vercel Cron as a fallback for scheduled backups.
- If the worker is stopped, elapsed game time remains due and is caught up when it returns
  or when a player signs in. Processing is capped per API run so long backlogs are resumed
  safely over multiple requests.
