'use strict';
const fs = require('fs');
const http = require('http');
const path = require('path');
const { spawnSync } = require('child_process');

const root = path.join(__dirname, '..');
const types = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png' };
const browser = [process.env.BROWSER_BIN, 'chromium', 'chromium-browser', 'google-chrome', 'google-chrome-stable'].filter(Boolean).find(candidate => {
  if (candidate.includes('/')) return fs.existsSync(candidate);
  return spawnSync('sh', ['-c', `command -v ${candidate}`], { stdio: 'ignore' }).status === 0;
});

if (!browser) {
  console.log('Browser smoke test skipped: set BROWSER_BIN to a Chromium executable to run it.');
  process.exit(0);
}

const server = http.createServer((req, res) => {
  const pathname = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
  if (pathname === '/api/config') {
    res.setHeader('content-type', 'text/javascript');
    return res.end('window.DT_CLOUD_CONFIG = {};');
  }
  const relative = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
  const file = path.resolve(root, relative);
  if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
    res.statusCode = 404;
    return res.end('Not found');
  }
  res.setHeader('content-type', types[path.extname(file)] || 'application/octet-stream');
  fs.createReadStream(file).pipe(res);
});

function run(browserUrl, expected, name) {
  const args = ['--headless', '--disable-gpu', '--no-sandbox', '--disable-dev-shm-usage', '--virtual-time-budget=2500', '--dump-dom', browserUrl];
  if (process.env.SCREENSHOT_DIR) {
    fs.mkdirSync(process.env.SCREENSHOT_DIR, { recursive: true });
    args.push(`--screenshot=${path.join(process.env.SCREENSHOT_DIR, name + '.png')}`, '--window-size=1440,900');
  }
  const result = spawnSync(browser, args, { encoding: 'utf8', timeout: 45000, maxBuffer: 20 * 1024 * 1024 });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`${name} browser exited ${result.status}: ${result.stderr}`);
  if (!result.stdout.includes(expected)) throw new Error(`${name} did not render expected content: ${expected}`);
  console.log(`  ✔ ${name} rendered in headless Chromium`);
}

server.listen(0, '127.0.0.1', () => {
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    run(base + '/index.html', 'Game Arcade', 'arcade');
    run(base + '/games/device-tycoon.html', 'Device Tycoon', 'device-tycoon');
    console.log('✅ Browser smoke test passed');
  } catch (error) {
    console.error(error);
    process.exitCode = 1;
  } finally {
    server.close();
  }
});
