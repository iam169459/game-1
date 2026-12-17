# Game Arcade

A small collection of browser games — pure HTML/CSS/JS, no build step, no dependencies.

## Games

- **Snake** — arrow keys or swipe, space to pause
- **Tetris** — arrows to move/rotate, space to pause
- **2048** — arrow keys or swipe
- **Breakout** — mouse or arrow keys
- **Device Tycoon** — full technology-company simulation: design devices, develop chips and operating systems, run research, manage factories, employees, marketing, world regions and AI competitors. Autosaves with multiple slots.
- **Mining Tycoon** — idle tycoon, autosaves

Scores persist locally via `localStorage`, and the four arcade games (Snake, Tetris, 2048, Breakout) have a global leaderboard.

## Device Tycoon

A deep browser simulation (see `DEVELOPMENT_PLAN.md` for the architecture and audit). All state lives in `localStorage` with save slots, autosave, versioning and checksum integrity. Engine smoke tests:

```bash
npm test
```

### How to play (short version)

1. **Employees** — hire Engineers, a Researcher and a Designer; staff drive all progress.
2. **Design Studio** — design a device (supplier chip, cheap parts, price near the shown fair value).
3. **Factories** — build one (Asia is cheapest), set a production line for your finished product.
4. **Products** — press 🚀 Launch once inventory builds up.
5. **Marketing** — run a campaign to raise awareness and demand.
6. **Research / Chip Lab / OS Lab** — reinvest profits, then design a better generation 2.
7. **World** — open offices and distribution centers abroad to multiply sales.

Pause stops everything; speed buttons are in the top bar. The in-game **How to Play** page repeats this guide.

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
