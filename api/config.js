// GET /api/config.js — public runtime config (only the URL + anon key, both
// designed to be public). Included by games/device-tycoon.html before game scripts.
// When Supabase is not configured, returns an empty config → the game runs in
// local mode exactly as before.

export default async function handler(req, res) {
  res.setHeader('content-type', 'application/javascript');
  res.setHeader('cache-control', 'no-store');
  const url = process.env.SUPABASE_URL || '';
  const anon = process.env.SUPABASE_ANON_KEY || '';
  const cfg = url && anon ? { url, anon } : {};
  res.end(`window.DT_CLOUD_CONFIG = ${JSON.stringify(cfg)};\n`);
};
