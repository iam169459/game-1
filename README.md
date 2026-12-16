# Game Arcade

A small collection of browser games — pure HTML/CSS/JS, no build step, no dependencies.

## Games

- **Snake** — arrow keys or swipe, space to pause
- **Tetris** — arrows to move/rotate, space to pause
- **2048** — arrow keys or swipe
- **Breakout** — mouse or arrow keys
- **Device Tycoon** — idle tycoon, autosaves
- **Mining Tycoon** — idle tycoon, autosaves

Scores persist locally via `localStorage`.

## Run locally

Open `index.html` in a browser, or serve the folder:

```bash
npx serve .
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
