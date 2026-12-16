import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { handleLeaderboard } from './lib/leaderboard-core.js';

const root = path.dirname(fileURLToPath(import.meta.url));
const app = express();

app.disable('x-powered-by');
app.use(express.json());
app.use((req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.status(204).end();
  next();
});

app.all('/api/leaderboard', async (req, res) => {
  const result = await handleLeaderboard({
    method: req.method,
    game: req.query.game,
    body: req.body,
    memoryFallback: true
  });
  res.status(result.status).json(result.body);
});

app.use(express.static(root, { extensions: ['html'] }));

const port = Number(process.env.PORT) || 3000;
app.listen(port, () => {
  console.log(`Game arcade running at http://localhost:${port}`);
  if (!process.env.KV_REST_API_URL) {
    console.log('KV not configured — leaderboard uses an in-memory store (resets on restart).');
  }
});
