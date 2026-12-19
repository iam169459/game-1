const GAMES = new Set(['snake', 'tetris', '2048', 'breakout', 'device-tycoon-season', 'device-tycoon-designs']);
const MAX_NAME_LENGTH = 20;
const KEEP_ENTRIES = 100;
const TOP_ENTRIES = 10;

const memoryStore = new Map();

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

function memoryTop(game) {
  const list = memoryStore.get(game) || [];
  return [...list]
    .sort((a, b) => b.score - a.score || a.ts - b.ts)
    .slice(0, TOP_ENTRIES);
}

function memoryAdd(game, name, score) {
  const list = memoryStore.get(game) || [];
  const ts = Date.now();
  list.push({ name, score, ts });
  memoryStore.set(game, list);
  const sorted = [...list].sort((a, b) => b.score - a.score || a.ts - b.ts);
  memoryStore.set(game, sorted.slice(0, KEEP_ENTRIES));
  return sorted.findIndex(e => e.ts === ts) + 1;
}

function kvEntries(flat) {
  const entries = [];
  for (let i = 0; i < flat.length; i += 2) {
    const [name, ts] = String(flat[i]).split('|');
    entries.push({ name, score: Number(flat[i + 1]), ts: Number(ts) });
  }
  return entries;
}

async function kvTop(game) {
  const key = `leaderboard:${game}`;
  const results = await kvPipeline([['ZRANGE', key, 0, TOP_ENTRIES - 1, 'REV', 'WITHSCORES']]);
  return kvEntries(results[0] || []);
}

export async function handleLeaderboard({ method, game, body, memoryFallback = false }) {
  if (!GAMES.has(game)) return { status: 400, body: { error: 'Unknown game' } };

  if (method === 'GET') {
    try {
      if (kvConfig()) return { status: 200, body: { entries: await kvTop(game) } };
      if (memoryFallback) return { status: 200, body: { entries: memoryTop(game) } };
      return { status: 503, body: { error: 'Storage not configured. Create a KV store in the Vercel dashboard and connect it to this project.' } };
    } catch (err) {
      return { status: 500, body: { error: 'Storage error', detail: String(err && err.message) } };
    }
  }

  if (method === 'POST') {
    const score = Number(body && body.score);
    const name = String((body && body.name) || '').trim().slice(0, MAX_NAME_LENGTH) || 'Anonymous';
    if (!Number.isFinite(score) || score < 0 || score > 1e9) {
      return { status: 400, body: { error: 'Invalid score' } };
    }
    try {
      if (kvConfig()) {
        const key = `leaderboard:${game}`;
        const member = `${name}|${Date.now()}|${Math.random().toString(36).slice(2, 8)}`;
        const [, , rank0] = await kvPipeline([
          ['ZADD', key, score, member],
          ['ZREMRANGEBYRANK', key, 0, -(KEEP_ENTRIES + 1)],
          ['ZREVRANK', key, member]
        ]);
        return { status: 200, body: { rank: rank0 + 1, entries: await kvTop(game) } };
      }
      if (memoryFallback) {
        return { status: 200, body: { rank: memoryAdd(game, name, score), entries: memoryTop(game) } };
      }
      return { status: 503, body: { error: 'Storage not configured. Create a KV store in the Vercel dashboard and connect it to this project.' } };
    } catch (err) {
      return { status: 500, body: { error: 'Storage error', detail: String(err && err.message) } };
    }
  }

  return { status: 405, body: { error: 'Method not allowed' } };
}
