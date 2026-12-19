# Game Arcade

A small collection of browser games — pure HTML/CSS/JS, no build step, no dependencies.

## Games

- **Snake** — arrow keys or swipe, space to pause
- **Tetris** — arrows to move/rotate, space to pause
- **2048** — arrow keys or swipe
- **Breakout** — mouse or arrow keys
- **Device Tycoon** — full tech-company simulation with native Canvas and CSS 3D previews, animated factory floors, ten device categories (including VR headsets and drones), custom chips and operating systems, production lines, selectable factory layouts, hiring and promotions, research, marketing, market events, global expansion, and evolving AI rivals. Includes guided onboarding, twelve achievement badges, generation bonuses, Expert difficulty, draft/live/archived products, portable saves, accessible 3D controls, community seasons and design challenges, and installable offline support.
- **Mining Tycoon** — idle tycoon, autosaves

Arcade games include UTC daily challenges, persistent achievements, sound/music toggles, and touch/swipe controls. Scores persist locally via `localStorage`, and the four arcade games (Snake, Tetris, 2048, Breakout) have a global leaderboard.

## Expansion highlights

- Guided, action-driven onboarding with replay controls
- Reduced-motion and high-contrast modes, keyboard 3D controls, and skip links
- Achievement points, company milestones, product-generation bonuses, and Expert mode
- Community valuation seasons, design challenges, and browser-local friend filters
- Installable PWA with static asset offline caching, update checks, and online-only API/cloud traffic
- Privacy-safe local browser error diagnostics in Device Tycoon settings
- Headless Chromium smoke tests for every page, with optional screenshot capture and GitHub Actions coverage

## Further ideas

- Real-time multiplayer trading and cooperative factory challenges
- Advanced visual design editor and shareable product showcases

## Verification

```bash
npm test
npm run test:browser       # requires Chromium; set BROWSER_BIN if needed
SCREENSHOT_DIR=/tmp/shots npm run test:browser  # optional visual captures
```

The browser harness uses a loopback-only test server and skips explicitly when no Chromium executable is available. Service workers require HTTPS or localhost.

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
