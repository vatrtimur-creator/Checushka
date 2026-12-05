const API = 'https://api.battlemetrics.com';
const STEAM_API = 'https://api.steampowered.com';
const RUST_APP_ID = 252490;
const ID_RE = /^\d{17}$/;

export default {
  async fetch(request, env) {
    const headers = cors(request, env);
    if (request.method === 'OPTIONS') return new Response(null, {headers});
    const url = new URL(request.url);
    if (url.pathname === '/health') return json({ok:true, service:'checushka-battlemetrics', source:'battlemetrics'}, 200, headers);
    if (request.method !== 'GET' || !url.pathname.startsWith('/players/')) return json({status:'not_found'}, 404, headers);
    const steamid = decodeURIComponent(url.pathname.slice('/players/'.length));
    if (!ID_RE.test(steamid)) return json({status:'invalid_identifier', message:'Expected SteamID64'}, 400, headers);

    const result = baseResult(steamid);
    result.battlemetrics.search_url = `https://www.battlemetrics.com/players?filter[search]=${encodeURIComponent(steamid)}`;
    if (env.BATTLEMETRICS_TOKEN) {
      const bm = await lookupBattleMetrics(steamid, env.BATTLEMETRICS_TOKEN);
      if (bm.error) return json({status:bm.error}, bm.httpStatus, headers);
      if (bm.resource) applyBattleMetrics(result, bm.resource, steamid);
      else result.battlemetrics.status = bm.status;
    }
    if (env.STEAM_API_KEY) await enrichFromSteam(result, env.STEAM_API_KEY);
    return json(result, 200, headers);
  }
};

function baseResult(steamid) {
  return {steamid, nickname:'', avatar_url:'', status:'unknown', steam_hours:null, timecreated:null,
    bans:{checked:false,banned:null,vac_banned:null,game_banned:null,community_banned:null,economy_banned:null,vac_bans:null,game_bans:null,days_since_last_ban:null},
    steam_source:'not_configured', battlemetrics:{status:'not_configured',profile_url:'',search_url:'',player_id:'',name:'',servers:[],last_seen:'',source:API}, checkedAt:Date.now()};
}
async function lookupBattleMetrics(steamid, token) {
  let response;
  try { response = await fetch(`${API}/players/match`, {method:'POST', headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json',Accept:'application/json'}, body:JSON.stringify({data:[{type:'identifier',attributes:{type:'steamID',identifier:steamid}}]})}); }
  catch { return {status:'source_unavailable'}; }
  if (response.status === 401 || response.status === 403) return {error:'forbidden',httpStatus:response.status};
  if (response.status === 404) return {status:'not_found'};
  if (response.status === 429) return {status:'rate_limited'};
  if (!response.ok) return {status:'source_unavailable'};
  let payload;
  try { payload = await response.json(); } catch { return {status:'source_unavailable'}; }
  return {resource:firstResource(payload), status:'not_found'};
}
function applyBattleMetrics(result, resource, steamid) {
  const attrs = resource.attributes || {};
  result.battlemetrics = {status:'confirmed', player_id:String(resource.id || ''), name:stringValue(attrs.name || attrs.nickname), profile_url:`https://www.battlemetrics.com/players/${encodeURIComponent(String(resource.id || ''))}`, search_url:`https://www.battlemetrics.com/players?filter[search]=${encodeURIComponent(steamid)}`, servers:Array.isArray(attrs.servers) ? attrs.servers.slice(0,20) : [], last_seen:stringValue(attrs.lastSeen || attrs.last_seen), source:API};
  result.nickname = result.nickname || result.battlemetrics.name;
  result.avatar_url = result.avatar_url || httpsUrl(attrs.avatar || attrs.avatarUrl);
}
async function enrichFromSteam(result, key) {
  const query = new URLSearchParams({key, steamids:result.steamid});
  try {
    const [summaryResponse, gamesResponse, bansResponse] = await Promise.all([
      fetch(`${STEAM_API}/ISteamUser/GetPlayerSummaries/v0002/?${query}`),
      fetch(`${STEAM_API}/IPlayerService/GetOwnedGames/v0001/?${query}&include_appinfo=false&include_played_free_games=true`),
      fetch(`${STEAM_API}/ISteamUser/GetPlayerBans/v1/?${query}`)
    ]);
    if (!summaryResponse.ok || !gamesResponse.ok || !bansResponse.ok) { result.steam_source='source_unavailable'; return; }
    const summary = (await summaryResponse.json())?.response?.players?.[0];
    const games = (await gamesResponse.json())?.response?.games || [];
    const ban = (await bansResponse.json())?.players?.[0];
    if (summary) { result.nickname=stringValue(summary.personaname)||result.nickname; result.avatar_url=httpsUrl(summary.avatarfull||summary.avatarmedium||summary.avatar)||result.avatar_url; result.status=summary.personastate===1?'online':'offline'; result.timecreated=Number.isFinite(summary.timecreated)?summary.timecreated:null; }
    const rust = games.find(game => Number(game.appid) === RUST_APP_ID);
    result.steam_hours = rust && Number.isFinite(rust.playtime_forever) ? rust.playtime_forever / 60 : null;
    result.bans = {checked:true, banned:Boolean(ban?.VACBanned || ban?.NumberOfGameBans || ban?.CommunityBanned || (ban?.EconomyBan && ban.EconomyBan !== 'none')), vac_banned:Boolean(ban?.VACBanned), game_banned:Number(ban?.NumberOfGameBans || 0)>0, community_banned:Boolean(ban?.CommunityBanned), economy_banned:Boolean(ban?.EconomyBan && ban.EconomyBan !== 'none'), vac_bans:Number.isInteger(ban?.NumberOfVACBans)?ban.NumberOfVACBans:0, game_bans:Number.isInteger(ban?.NumberOfGameBans)?ban.NumberOfGameBans:0, days_since_last_ban:Number.isInteger(ban?.DaysSinceLastBan)?ban.DaysSinceLastBan:null};
    result.steam_source='confirmed';
  } catch { result.steam_source='source_unavailable'; }
}
function firstResource(payload) { const candidates=[]; if (Array.isArray(payload?.data)) candidates.push(...payload.data); else if (payload?.data) candidates.push(payload.data); if (Array.isArray(payload?.included)) candidates.push(...payload.included); return candidates.find(item=>item&&item.type==='player') || candidates.find(item=>item&&item.attributes); }
function stringValue(value) { return typeof value === 'string' ? value.slice(0,128) : ''; }
function httpsUrl(value) { try { const url=new URL(value); return url.protocol==='https:' ? url.href : ''; } catch { return ''; } }
function cors(request, env) { const origin=request.headers.get('Origin'); const allowed=env.ALLOWED_ORIGIN||'*'; return {'Access-Control-Allow-Origin':allowed==='*'||allowed===origin?(allowed==='*'?'*':origin):allowed,'Access-Control-Allow-Methods':'GET, OPTIONS','Access-Control-Allow-Headers':'Content-Type',Vary:'Origin'}; }
function json(data, status, headers) { return new Response(JSON.stringify(data), {status, headers:{...headers,'Content-Type':'application/json; charset=utf-8'}}); }
