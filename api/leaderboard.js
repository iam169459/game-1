import { handleLeaderboard } from '../lib/leaderboard-core.js';

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.status(204).end();

  const { searchParams } = new URL(req.url, 'http://localhost');
  const result = await handleLeaderboard({
    method: req.method,
    game: searchParams.get('game'),
    body: req.body,
    memoryFallback: false
  });
  return res.status(result.status).json(result.body);
}
