import test from 'node:test';
import assert from 'node:assert/strict';
import worker, { cookie, extractSteamId } from '../worker/index.js';

const env = { FRONTEND_ORIGIN: 'https://vatrtimur-creator.github.io/Checushka/' };

async function response(path, options = {}, bindings = env) {
  return worker.fetch(new Request(`https://rustplus-bridge.vatrtimur.workers.dev${path}`, options), bindings);
}

test('Worker exposes honest health and unauthenticated account state', async () => {
  const health = await response('/health');
  assert.equal(health.status, 200);
  assert.deepEqual(await health.json(), { ok: true, service: 'rustplus-bridge', steam: 'openid', rustplus: 'pairing-required' });

  const account = await response('/auth/me');
  assert.equal(account.status, 200);
  assert.deepEqual(await account.json(), { authenticated: false, reason: 'not_authenticated' });
});

test('Steam login refuses to run without a configured signing secret', async () => {
  const login = await response('/auth/steam');
  assert.equal(login.status, 503);
  assert.equal((await login.json()).error, 'not_configured');
});

test('Steam login redirects to the interactive OpenID login endpoint', async () => {
  const login = await response('/auth/steam', {}, { ...env, SESSION_SECRET: 'test-only-secret' });
  assert.equal(login.status, 302);
  assert.match(login.headers.get('Location') || '', /^https:\/\/steamcommunity\.com\/openid\/login\?/);
  assert.match(login.headers.get('Set-Cookie') || '', /rustutil_openid_state=/);
});

test('cross-site session cookie is explicitly usable from GitHub Pages', () => {
  assert.match(cookie('rustutil_session', 'signed-value', { maxAge: 60, sameSite: 'None' }), /Secure; SameSite=None$/);
});

test('OpenID claimed IDs accept only canonical Steam64 profiles', () => {
  assert.equal(extractSteamId('https://steamcommunity.com/openid/id/76561198000000000'), '76561198000000000');
  assert.equal(extractSteamId('http://steamcommunity.com/openid/id/76561198000000000/'), '76561198000000000');
  assert.equal(extractSteamId('https://steamcommunity.com/id/example'), '');
  assert.equal(extractSteamId('https://evil.example/openid/id/76561198000000000'), '');
});
