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

function test2048Directions() {
  const initial = [[2, 0, 2, 4], [2, 4, 0, 8], [4, 4, 8, 8], [0, 2, 4, 16]];
  const slide = row => {
    const values = row.filter(Boolean);
    const out = [];
    for (let i = 0; i < values.length; i++) {
      if (values[i] === values[i + 1]) { out.push(values[i] * 2); i++; }
      else out.push(values[i]);
    }
    while (out.length < 4) out.push(0);
    return out;
  };
  const expected = (grid, direction) => {
    if (direction === 'left') return grid.map(slide);
    if (direction === 'right') return grid.map(row => slide(row.slice().reverse()).reverse());
    const columns = [0, 1, 2, 3].map(x => grid.map(row => row[x]));
    const result = direction === 'up' ? columns.map(slide) : columns.map(column => slide(column.slice().reverse()).reverse());
    return [0, 1, 2, 3].map(y => result.map(column => column[y]));
  };
  for (const direction of ['left', 'right', 'up', 'down']) {
    const dom = new JSDOM(fs.readFileSync(path.join(root, 'games/2048.html'), 'utf8'), { url: 'https://example.test/', runScripts: 'outside-only' });
    const { window } = dom;
    window.eval(inlineScript('2048.html') + `\noverlay.classList.add('hidden'); addTile = () => {}; render = () => {}; end = () => {}; grid = ${JSON.stringify(initial)}; score = 0; won = true; over = false; move('${direction}'); window.__directionGrid = grid;`);
    assert.strictEqual(JSON.stringify(window.__directionGrid), JSON.stringify(expected(initial, direction)), '2048 ' + direction + ' move');
    window.close();
  }
}

function testArcadeAudio() {
  const dom = new JSDOM('<!doctype html><body><div class="game-shell"></div></body>', { url: 'https://example.test/', runScripts: 'outside-only' });
  const { window } = dom;
  let intervals = 0;
  let clears = 0;
  window.setTimeout = () => 0;
  window.setInterval = () => ++intervals;
  window.clearInterval = () => { clears++; };
  window.AudioContext = class {
    constructor() { this.currentTime = 0; this.destination = {}; }
    createOscillator() { return { frequency: {}, connect() {}, start() {}, stop() {} }; }
    createGain() { return { gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {} }; }
  };
  window.eval(fs.readFileSync(path.join(root, 'games/arcade.js'), 'utf8'));
  window.Arcade.init('snake');
  window.Arcade.setMusic(true);
  assert.strictEqual(intervals, 1, 'music starts');
  window.document.querySelector('[data-arcade-sound]').click();
  assert.strictEqual(window.Arcade.state().audio.sound, false);
  assert.strictEqual(clears, 1, 'sound off stops music');
  window.document.querySelector('[data-arcade-sound]').click();
  assert.strictEqual(intervals, 2, 'sound on resumes enabled music');
  window.close();
}

(async () => {
  await testLeaderboard();
  test2048();
  test2048Directions();
  testArcadeAudio();
  testSnake();
  testMining();
  console.log('✅ Arcade regression tests passed');
})().catch(error => { console.error(error); process.exitCode = 1; });
