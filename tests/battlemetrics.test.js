import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../worker/battlemetrics-worker.js';

const request = (path) => new Request(`https://worker.example${path}`, { headers: { Origin: 'https://site.example' } });

test('worker refuses live lookup when token is not configured', async () => {
  const response = await worker.fetch(request('/players/76561198755035987'), { ALLOWED_ORIGIN: 'https://site.example' });
  assert.equal(response.status, 503);
  assert.equal((await response.json()).status, 'not_configured');
});

test('worker rejects non SteamID64 identifiers', async () => {
  const response = await worker.fetch(request('/players/not-an-id'), { BATTLEMETRICS_TOKEN: 'test' });
  assert.equal(response.status, 400);
  assert.equal((await response.json()).status, 'invalid_identifier');
});

test('worker maps BattleMetrics forbidden response without inventing player data', async () => {
  const original = globalThis.fetch;
  globalThis.fetch = async () => new Response('', { status: 403 });
  try {
    const response = await worker.fetch(request('/players/76561198755035987'), { BATTLEMETRICS_TOKEN: 'test' });
    assert.equal(response.status, 403);
    assert.deepEqual(await response.json(), { status: 'forbidden' });
  } finally { globalThis.fetch = original; }
});

test('worker maps a confirmed player resource', async () => {
  const original = globalThis.fetch;
  globalThis.fetch = async () => new Response(JSON.stringify({ data: [{ type: 'player', id: '42', attributes: { name: 'Atlas', avatar: 'https://cdn.example/avatar.png' } }] }), { status: 200 });
  try {
    const response = await worker.fetch(request('/players/76561198755035987'), { BATTLEMETRICS_TOKEN: 'test' });
    const data = await response.json();
    assert.equal(response.status, 200);
    assert.equal(data.nickname, 'Atlas');
    assert.equal(data.battlemetrics.player_id, '42');
    assert.equal(data.status, 'unknown');
    assert.equal(data.bans.checked, false);
  } finally { globalThis.fetch = original; }
});
