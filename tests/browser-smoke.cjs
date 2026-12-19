'use strict';
const fs = require('fs');
const http = require('http');
const path = require('path');
const { spawn, spawnSync } = require('child_process');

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
  const args = ['--headless', '--disable-gpu', '--no-sandbox', '--disable-dev-shm-usage', '--no-proxy-server', '--dump-dom', browserUrl];
  if (process.env.SCREENSHOT_DIR) {
    fs.mkdirSync(process.env.SCREENSHOT_DIR, { recursive: true });
    args.push(`--screenshot=${path.join(process.env.SCREENSHOT_DIR, name + '.png')}`, '--window-size=1440,900');
  }
  return new Promise((resolve, reject) => {
    const child = spawn(browser, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';
    let settled = false;
    const finish = error => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (error) reject(error);
      else resolve();
    };
    const timer = setTimeout(() => {
      child.kill('SIGKILL');
      finish(new Error(`${name} browser timed out`));
    }, 45000);
    child.stdout.on('data', chunk => { stdout += chunk.toString(); });
    child.stderr.on('data', chunk => { stderr += chunk.toString(); });
    child.on('error', finish);
    child.on('close', code => {
      if (code !== 0) return finish(new Error(`${name} browser exited ${code}: ${stderr}`));
      if (!stdout.includes(expected)) return finish(new Error(`${name} did not render expected content: ${expected}`));
      console.log(`  ✔ ${name} rendered in headless Chromium`);
      finish();
    });
  });
}

server.listen(0, '127.0.0.1', async () => {
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    await run(base + '/index.html', 'Game Arcade', 'arcade');
    await run(base + '/games/snake.html', 'Snake', 'snake');
    await run(base + '/games/tetris.html', 'Tetris', 'tetris');
    await run(base + '/games/2048.html', '2048', '2048');
    await run(base + '/games/breakout.html', 'Breakout', 'breakout');
    await run(base + '/games/mining-tycoon.html', 'Mining Tycoon', 'mining-tycoon');
    await run(base + '/games/device-tycoon.html', 'Device Tycoon', 'device-tycoon');
    console.log('✅ Browser smoke test passed');
  } catch (error) {
    console.error(error);
    process.exitCode = 1;
  } finally {
    server.close();
  }
});
