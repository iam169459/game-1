'use strict';
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const { JSDOM } = require('jsdom');

const root = path.join(__dirname, '..');

async function testClient() {
  const dom = new JSDOM('<!doctype html><body></body>', { url: 'https://game.example/games/device-tycoon.html', runScripts: 'outside-only' });
  const { window } = dom;
  const calls = [];
  let response = {};
  window.DT_CLOUD_CONFIG = { url: 'https://supabase.example', anon: 'public-test-key' };
  window.fetch = async (url, options) => {
    calls.push({ url, options });
    return { ok: true, text: async () => JSON.stringify(response) };
  };
  window.eval(fs.readFileSync(path.join(root, 'games/dt/supabase-client.js'), 'utf8'));
  await window.DT_SUPA.signup('person@example.com', 'password', 'Person');
  assert.strictEqual(window.DT_SUPA.session, null);
  assert.ok(calls[0].url.startsWith('https://supabase.example/auth/v1/signup?redirect_to='));
  assert.strictEqual(decodeURIComponent(calls[0].url.split('redirect_to=')[1]), 'https://game.example/games/device-tycoon.html');
  response = { session: { access_token: 'test-token', user: { id: 'user-1' } } };
  await window.DT_SUPA.signup('person@example.com', 'password', 'Person');
  assert.strictEqual(window.DT_SUPA.session.user.id, 'user-1');
  response = {};
  await window.DT_SUPA.resendConfirmation('person@example.com');
  const resend = calls.at(-1);
  assert.ok(resend.url.startsWith('https://supabase.example/auth/v1/resend?redirect_to='));
  assert.deepStrictEqual(JSON.parse(resend.options.body), { type: 'signup', email: 'person@example.com' });
  window.close();
  console.log('  ✔ Auth client uses app redirects, resend requests, and nested sessions');
}

async function testModal() {
  const dom = new JSDOM('<!doctype html><body><input id="dt-auth-email"><input id="dt-auth-pass"><input id="dt-auth-user"><div id="dt-auth-msg"></div></body>', { url: 'https://game.example/', runScripts: 'outside-only' });
  const { window } = dom;
  let actions = [];
  const sent = [];
  window.DT_DATA = { absoluteDay: () => 0, SAVE_VERSION: 9 };
  window.DT_UI = { modal(title, body, buttons) { actions = buttons; }, closeModal() {}, toast() {}, render() {}, currentView: 'dashboard' };
  window.DT_SUPA = {
    cfg: { url: 'https://supabase.example' }, session: null,
    async signup() { return {}; },
    async login() { const error = new Error('Email not confirmed'); error.data = { error_code: 'email_not_confirmed' }; throw error; },
    async resendConfirmation(email) { sent.push(email); }
  };
  window.eval(fs.readFileSync(path.join(root, 'games/dt/cloud.js'), 'utf8'));
  window.document.getElementById('dt-auth-email').value = 'person@example.com';
  window.document.getElementById('dt-auth-pass').value = 'password';
  window.DT_CLOUD.showAuthModal();
  assert.ok(actions.some(action => action.label === 'Resend confirmation'));
  await actions.find(action => action.label === 'Create account').onClick();
  assert.ok(window.document.getElementById('dt-auth-msg').textContent.includes('Resend confirmation'));
  await actions.find(action => action.label === 'Resend confirmation').onClick();
  assert.deepStrictEqual(sent, ['person@example.com']);
  await actions.find(action => action.label === 'Sign in').onClick();
  assert.ok(window.document.getElementById('dt-auth-msg').textContent.includes('Use Resend confirmation'));
  window.close();
  console.log('  ✔ Auth modal handles confirmation-required signup and login responses');
}

(async () => {
  await testClient();
  await testModal();
  console.log('✅ Auth regression tests passed');
})().catch(error => { console.error(error); process.exitCode = 1; });
