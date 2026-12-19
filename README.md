# Game Arcade

A small collection of browser games — pure HTML/CSS/JS, no build step, no dependencies.

## Games

- **Snake** — arrow keys or swipe, space to pause
- **Tetris** — arrows to move/rotate, space to pause
- **2048** — arrow keys or swipe
- **Breakout** — mouse or arrow keys
- **Device Tycoon** — full tech-company simulation: design devices from 8 categories with an interactive native Canvas 3D preview, develop your own processors and operating systems, build factories with production lines, hire and promote staff across 7 roles, research a 31-node tech tree, launch marketing campaigns, expand into 6 world regions, and compete against 5 evolving AI companies. Includes draft/live/archived product lifecycles, portable JSON save import/export, leap-year calendars, and detailed cash-flow reporting. Autosave + 3 manual save slots, dark/light themes, 1×/2×/4× speed.
- **Mining Tycoon** — idle tycoon, autosaves

Scores persist locally via `localStorage`, and the four arcade games (Snake, Tetris, 2048, Breakout) have a global leaderboard.

## Suggested next features

- Achievement badges and company milestones with shareable results
- Guided onboarding and keyboard shortcuts for the 3D studio
- More accessibility options, including reduced motion and high-contrast themes
- Optional multiplayer market seasons and community design challenges

## Backend (global leaderboards)

Two entry points share one implementation in `lib/leaderboard-core.js`:

- **Production (Vercel):** `api/leaderboard.js` is a zero-dependency Vercel Serverless Function — `GET/POST /api/leaderboard?game=<name>`, storing scores in **Vercel KV** (Upstash Redis REST API).
- **Local (npm):** `server.js` is an Express server that serves the whole site and the same API, using the KV store when `KV_REST_API_URL`/`KV_REST_API_TOKEN` are set, or an in-memory store otherwise.

```bash
npm install
npm start        # http://localhost:3000
```

To enable the production KV store:

1. Vercel dashboard → your project → **Storage** tab → **Create Database** → **KV**
2. Connect the store to the `game-1` project — this adds the `KV_REST_API_URL` and `KV_REST_API_TOKEN` environment variables automatically
3. **Redeploy** (Deployments → latest → Redeploy)

Until the KV store is connected, the deployed leaderboard shows "unavailable" while `npm start` locally keeps scores in memory.

## Run locally

Open `index.html` in a browser, serve statically, or run the full backend:

```bash
npm install && npm start   # site + API on http://localhost:3000
npx serve .                # static files only
```

## Deploy on Vercel

1. Push this repo to GitHub (already done).
2. Go to [vercel.com/new](https://vercel.com/new) and import the repo.
3. Framework preset: **Other** — Vercel auto-detects the static site; leave build command and output directory empty.
4. Click **Deploy**.

Or with the CLI:

```bash
npm i -g vercel
vercel
```
