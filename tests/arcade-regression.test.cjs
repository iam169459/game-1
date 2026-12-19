'use strict';
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const { JSDOM } = require('jsdom');

const root = path.join(__dirname, '..');
const inlineScript = file => fs.readFileSync(path.join(root, 'games', file), 'utf8').match(/<script>([\s\S]*?)<\/script>/)[1];
const context2d = () => ({
  clearRect() {}, fillRect() {}, beginPath() {}, arc() {}, fill() {},
  fillStyle: '', strokeStyle: '', lineWidth: 1
});

async function testLeaderboard() {
  const dom = new JSDOM('<!doctype html><body data-leaderboard="snake"><div id="leaderboard"></div><div id="overlay"><button id="overlay-btn">Start</button></div></body>', { url: 'https://example.test/', runScripts: 'outside-only' });
  const { window } = dom;
  const requests = [];
  window.fetch = async (url, options) => {
    requests.push({ url, options });
    return { ok: true, json: async () => ({ entries: [], rank: 1 }) };
  };
  window.prompt = () => 'Player';
  window.eval(fs.readFileSync(path.join(root, 'games/leaderboard.js'), 'utf8'));
  window.Leaderboard.offer(100);
  window.Leaderboard.offer(200);
  const button = window.document.getElementById('lb-save');
  assert.strictEqual(window.document.querySelectorAll('#lb-save').length, 1);
  button.click();
  await new Promise(resolve => setTimeout(resolve, 0));
  const post = requests.find(request => request.options && request.options.method === 'POST');
  assert.ok(post, 'score is submitted');
  assert.strictEqual(JSON.parse(post.options.body).score, 200, 'latest score replaces stale score');
  assert.strictEqual(button.disabled, true);
  window.close();
}

function test2048() {
  const dom = new JSDOM(fs.readFileSync(path.join(root, 'games/2048.html'), 'utf8'), { url: 'https://example.test/', runScripts: 'outside-only' });
  const { window } = dom;
  window.eval(inlineScript('2048.html') + '\nwindow.__getWon = () => won; window.__runWinTest = () => { grid = [[1024, 1024, 2, 4], [2, 4, 2, 4], [4, 2, 4, 2], [2, 4, 2, 4]]; score = 0; move(\'left\'); };');
  assert.strictEqual(window.document.getElementById('overlay-title').textContent, '2048');
  window.document.getElementById('overlay-btn').click();
  window.__runWinTest();
  assert.strictEqual(window.__getWon(), true, 'win state is recorded');
  assert.strictEqual(window.document.getElementById('overlay-title').textContent, 'You win! 🎉');
  window.close();
}

function testSnake() {
  const dom = new JSDOM(fs.readFileSync(path.join(root, 'games/snake.html'), 'utf8'), { url: 'https://example.test/', runScripts: 'outside-only' });
  const { window } = dom;
  window.HTMLCanvasElement.prototype.getContext = context2d;
  window.eval(inlineScript('snake.html') + '\nwindow.__runTailTest = () => { overlay.classList.add(\'hidden\'); snake = [{x:0,y:0},{x:0,y:1},{x:1,y:1},{x:1,y:0}]; dir = {x:1,y:0}; nextDir = dir; food = {x:5,y:5}; step(); }; window.__getHead = () => snake[0];');
  window.__runTailTest();
  assert.strictEqual(window.__getHead().x, 1, 'snake may move into the departing tail cell');
  assert.strictEqual(window.document.getElementById('overlay-title').textContent, 'Snake');
  window.close();
}

function testMining() {
  const dom = new JSDOM(fs.readFileSync(path.join(root, 'games/mining-tycoon.html'), 'utf8'), { url: 'https://example.test/', runScripts: 'outside-only' });
  const { window } = dom;
  window.setInterval = () => 0;
  window.localStorage.setItem('mining-tycoon', JSON.stringify({ money: 0, ore: 0, dug: 0, lastSaved: Date.now() }));
  window.eval(inlineScript('mining-tycoon.html') + '\nwindow.__getMiningState = () => state; window.__setSaleState = () => { state.ore = 1; state.money = 0; update(); };');
  assert.strictEqual(Object.keys(window.__getMiningState().picks).length, 0, 'old saves receive upgrade maps');
  assert.strictEqual(Object.keys(window.__getMiningState().crews).length, 0, 'old saves receive crew maps');
  window.__setSaleState();
  window.document.getElementById('sell').click();
  assert.strictEqual(window.__getMiningState().money, 0.5, 'one ore can be sold');
  window.close();
}

(async () => {
  await testLeaderboard();
  test2048();
  testSnake();
  testMining();
  console.log('✅ Arcade regression tests passed');
})().catch(error => { console.error(error); process.exitCode = 1; });
