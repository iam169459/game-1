// Device Tycoon persistent simulation worker.
// Runs outside Vercel (for example as a Render Background Worker).
// Node 18+ provides the built-in fetch API; no third-party dependencies required.

import process from 'node:process';

const endpoint = process.env.SIMULATION_API_URL;
const secret = process.env.CRON_SECRET;
const busyInterval = Math.max(500, Number(process.env.WORKER_BUSY_INTERVAL_MS) || 1000);
const idleInterval = Math.max(busyInterval, Number(process.env.WORKER_IDLE_INTERVAL_MS) || 10000);
const timeoutMs = Math.max(5000, Number(process.env.WORKER_TIMEOUT_MS) || 55000);

if (!endpoint) throw new Error('SIMULATION_API_URL is required');
if (!secret) throw new Error('CRON_SECRET is required');

const url = new URL(endpoint);
url.searchParams.set('mode', 'backup');
let stopping = false;
let failures = 0;
let lastStatusLog = 0;

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

async function runOnce() {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${secret}`,
        'content-type': 'application/json',
      },
      body: '{}',
      signal: controller.signal,
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok || payload.ok !== true) {
      throw new Error(payload.message || `Simulation API returned HTTP ${response.status}`);
    }
    failures = 0;
    const processed = Number(payload.processedDays) || 0;
    const scanned = Number(payload.scanned) || 0;
    const errors = Number(payload.errors) || 0;
    if (errors) {
      process.stderr.write(`[device-tycoon-worker] ${errors} company processing error(s)\n`);
    }
    const backups = Number(payload.backups?.created) || 0;
    if (Date.now() - lastStatusLog >= 60000 || errors > 0 || backups > 0) {
      lastStatusLog = Date.now();
      process.stdout.write(`[device-tycoon-worker] scanned=${scanned} processedDays=${processed} backups=${backups}\n`);
    }
    return processed > 0 ? busyInterval : idleInterval;
  } finally {
    clearTimeout(timeout);
  }
}

process.on('SIGTERM', () => { stopping = true; });
process.on('SIGINT', () => { stopping = true; });

process.stdout.write('[device-tycoon-worker] started\n');
while (!stopping) {
  let delay = idleInterval;
  try {
    delay = await runOnce();
  } catch (error) {
    failures++;
    const backoff = Math.min(60000, 1000 * (2 ** Math.min(failures, 6)));
    delay = backoff;
    process.stderr.write(`[device-tycoon-worker] ${error.message}; retrying in ${delay}ms\n`);
  }
  if (!stopping) await sleep(delay);
}
process.stdout.write('[device-tycoon-worker] stopped\n');
