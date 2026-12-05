const API = 'https://api.battlemetrics.com';
const ID_RE = /^\d{17}$/;

export default {
  async fetch(request, env) {
    const headers = cors(request, env);
    if (request.method === 'OPTIONS') return new Response(null, { headers });
    const url = new URL(request.url);
    if (url.pathname === '/health') return json({ ok: true, service: 'checushka-battlemetrics', source: 'battlemetrics' }, 200, headers);
    if (request.method !== 'GET' || !url.pathname.startsWith('/players/')) return json({ status: 'not_found' }, 404, headers);

    const steamid = decodeURIComponent(url.pathname.slice('/players/'.length));
    if (!ID_RE.test(steamid)) return json({ status: 'invalid_identifier', message: 'Expected SteamID64' }, 400, headers);
    if (!env.BATTLEMETRICS_TOKEN) return json({ status: 'not_configured', message: 'BattleMetrics token is not configured on the Worker' }, 503, headers);

    let response;
    try {
      response = await fetch(`${API}/players/match`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${env.BATTLEMETRICS_TOKEN}`, 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ data: [{ type: 'identifier', attributes: { type: 'steamID', identifier: steamid } }] })
      });
    } catch {
      return json({ status: 'source_unavailable' }, 502, headers);
    }
    if (response.status === 401 || response.status === 403) return json({ status: 'forbidden' }, response.status, headers);
    if (response.status === 404) return json({ status: 'not_found' }, 404, headers);
    if (response.status === 429) return json({ status: 'rate_limited' }, 429, headers);
    if (!response.ok) return json({ status: 'source_unavailable' }, 502, headers);

    let payload;
    try { payload = await response.json(); } catch { return json({ status: 'source_unavailable' }, 502, headers); }
    const resource = firstResource(payload);
    if (!resource) return json({ status: 'not_found', steamid }, 404, headers);
    const attrs = resource.attributes || {};
    const result = {
      steamid,
      nickname: stringValue(attrs.name || attrs.nickname),
      avatar_url: httpsUrl(attrs.avatar || attrs.avatarUrl),
      status: 'unknown',
      steam_hours: null,
      timecreated: null,
      bans: { checked: false, banned: null, vac_banned: null, game_banned: null, community_banned: null, economy_banned: null, vac_bans: null, game_bans: null, days_since_last_ban: null },
      battlemetrics: {
        status: 'confirmed',
        player_id: String(resource.id || ''),
        name: stringValue(attrs.name || attrs.nickname),
        servers: Array.isArray(attrs.servers) ? attrs.servers : [],
        last_seen: stringValue(attrs.lastSeen || attrs.last_seen),
        source: API
      },
      checkedAt: Date.now()
    };
    return json(result, 200, headers);
  }
};

function firstResource(payload) {
  const candidates = [];
  if (Array.isArray(payload?.data)) candidates.push(...payload.data);
  else if (payload?.data) candidates.push(payload.data);
  if (Array.isArray(payload?.included)) candidates.push(...payload.included);
  return candidates.find(item => item && item.type === 'player') || candidates.find(item => item && item.attributes);
}
function stringValue(value) { return typeof value === 'string' ? value.slice(0, 128) : ''; }
function httpsUrl(value) { try { const url = new URL(value); return url.protocol === 'https:' ? url.href : ''; } catch { return ''; } }
function cors(request, env) {
  const origin = request.headers.get('Origin');
  const allowed = env.ALLOWED_ORIGIN || '*';
  return { 'Access-Control-Allow-Origin': allowed === '*' || allowed === origin ? (allowed === '*' ? '*' : origin) : allowed, 'Access-Control-Allow-Methods': 'GET, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type', Vary: 'Origin' };
}
function json(data, status, headers) { return new Response(JSON.stringify(data), { status, headers: { ...headers, 'Content-Type': 'application/json; charset=utf-8' } }); }
