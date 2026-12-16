const GAMES = new Set(['snake', 'tetris', '2048', 'breakout']);
const MAX_NAME_LENGTH = 20;
const KEEP_ENTRIES = 100;
const TOP_ENTRIES = 10;

function kvConfig() {
  const url = process.env.KV_REST_API_URL;
  const token = process.env.KV_REST_API_TOKEN;
  return url && token ? { url, token } : null;
}

async function kvPipeline(commands) {
  const { url, token } = kvConfig();
  const res = await fetch(`${url}/pipeline`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(commands)
  });
  if (!res.ok) throw new Error(`KV request failed (${res.status})`);
  const results = await res.json();
  if (!Array.isArray(results)) throw new Error('Unexpected KV response');
  for (const r of results) {
    if (r.error) throw new Error(r.error);
  }
  return results.map(r => r.result);
}

async function getEntries(key) {
  const raw = await kvPipeline([['ZRANGE', key, 0, TOP_ENTRIES - 1, 'REV', 'WITHSCORES']]);
  const flat = raw[0] || [];
  const entries = [];
  for (let i = 0; i < flat.length; i += 2) {
    const [name, ts] = String(flat[i]).split('|');
    entries.push({ name, score: Number(flat[i + 1]), ts: Number(ts) });
  }
  return entries;
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.status(204).end();

  if (!kvConfig()) {
    return res.status(503).json({
      error: 'Storage not configured. Create a KV store in the Vercel dashboard and connect it to this project.'
    });
  }

  const { searchParams } = new URL(req.url, 'http://localhost');
  const game = searchParams.get('game');
  if (!GAMES.has(game)) return res.status(400).json({ error: 'Unknown game' });
  const key = `leaderboard:${game}`;

  try {
    if (req.method === 'GET') {
      return res.status(200).json({ entries: await getEntries(key) });
    }

    if (req.method === 'POST') {
      const score = Number(req.body && req.body.score);
      const name = String((req.body && req.body.name) || '').trim().slice(0, MAX_NAME_LENGTH) || 'Anonymous';
      if (!Number.isFinite(score) || score < 0 || score > 1e9) {
        return res.status(400).json({ error: 'Invalid score' });
      }
      const member = `${name}|${Date.now()}|${Math.random().toString(36).slice(2, 8)}`;
      const [, , rank0] = await kvPipeline([
        ['ZADD', key, score, member],
        ['ZREMRANGEBYRANK', key, 0, -(KEEP_ENTRIES + 1)],
        ['ZREVRANK', key, member]
      ]);
      const entries = await getEntries(key);
      return res.status(200).json({ rank: rank0 + 1, entries });
    }

    return res.status(405).json({ error: 'Method not allowed' });
  } catch (err) {
    return res.status(500).json({ error: 'Storage error', detail: String(err && err.message) });
  }
}
