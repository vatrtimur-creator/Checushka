import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../worker/battlemetrics-worker.js';

const steamid = '76561198755035987';
const request = path => new Request(`https://worker.example${path}`, {headers:{Origin:'https://site.example'}});

 test('worker returns honest public BattleMetrics search link without paid token', async () => {
  const response = await worker.fetch(request(`/players/${steamid}`), {ALLOWED_ORIGIN:'https://site.example'});
  const data = await response.json();
  assert.equal(response.status, 200);
  assert.equal(data.battlemetrics.status, 'not_configured');
  assert.match(data.battlemetrics.search_url, /battlemetrics\.com\/players\?filter\[search\]=/);
  assert.equal(data.nickname, '');
});

test('worker rejects non SteamID64 identifiers', async () => {
  const response = await worker.fetch(request('/players/not-an-id'), {BATTLEMETRICS_TOKEN:'test'});
  assert.equal(response.status, 400);
  assert.equal((await response.json()).status, 'invalid_identifier');
});

test('worker maps BattleMetrics forbidden response without inventing player data', async () => {
  const original = globalThis.fetch;
  globalThis.fetch = async () => new Response('', {status:403});
  try {
    const response = await worker.fetch(request(`/players/${steamid}`), {BATTLEMETRICS_TOKEN:'test'});
    assert.equal(response.status, 403);
    assert.deepEqual(await response.json(), {status:'forbidden'});
  } finally { globalThis.fetch = original; }
});

test('worker maps a confirmed BattleMetrics resource and profile link', async () => {
  const original = globalThis.fetch;
  globalThis.fetch = async () => new Response(JSON.stringify({data:[{type:'player',id:'42',attributes:{name:'Atlas',avatar:'https://cdn.example/avatar.png'}}]}), {status:200});
  try {
    const response = await worker.fetch(request(`/players/${steamid}`), {BATTLEMETRICS_TOKEN:'test'});
    const data = await response.json();
    assert.equal(response.status, 200);
    assert.equal(data.nickname, 'Atlas');
    assert.equal(data.battlemetrics.player_id, '42');
    assert.equal(data.battlemetrics.profile_url, 'https://www.battlemetrics.com/players/42');
    assert.equal(data.status, 'unknown');
    assert.equal(data.bans.checked, false);
  } finally { globalThis.fetch = original; }
});

test('worker enriches Steam name, Rust hours and bans when Steam key is configured', async () => {
  const original = globalThis.fetch;
  globalThis.fetch = async url => {
    if (String(url).includes('/players/match')) return new Response(JSON.stringify({data:[]}), {status:200});
    if (String(url).includes('GetPlayerSummaries')) return new Response(JSON.stringify({response:{players:[{personaname:'Steam Atlas',avatarfull:'https://cdn.example/steam.png',personastate:1,timecreated:1700000000}]}}), {status:200});
    if (String(url).includes('GetOwnedGames')) return new Response(JSON.stringify({response:{games:[{appid:252490,playtime_forever:6000}]}}), {status:200});
    return new Response(JSON.stringify({players:[{VACBanned:false,NumberOfGameBans:0,CommunityBanned:false,EconomyBan:'none',NumberOfVACBans:0,DaysSinceLastBan:0}]}), {status:200});
  };
  try {
    const response = await worker.fetch(request(`/players/${steamid}`), {BATTLEMETRICS_TOKEN:'test', STEAM_API_KEY:'steam-test'});
    const data = await response.json();
    assert.equal(data.nickname, 'Steam Atlas');
    assert.equal(data.steam_hours, 100);
    assert.equal(data.status, 'online');
    assert.equal(data.bans.checked, true);
    assert.equal(data.steam_source, 'confirmed');
  } finally { globalThis.fetch = original; }
});
