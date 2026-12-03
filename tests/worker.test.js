import test from 'node:test';
import assert from 'node:assert/strict';
import worker, { extractSteamId } from '../worker/index.js';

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

test('OpenID claimed IDs accept only canonical Steam64 profiles', () => {
  assert.equal(extractSteamId('https://steamcommunity.com/openid/id/76561198000000000'), '76561198000000000');
  assert.equal(extractSteamId('http://steamcommunity.com/openid/id/76561198000000000/'), '76561198000000000');
  assert.equal(extractSteamId('https://steamcommunity.com/id/example'), '');
  assert.equal(extractSteamId('https://evil.example/openid/id/76561198000000000'), '');
});
