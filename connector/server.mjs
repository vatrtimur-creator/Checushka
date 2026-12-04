import http from 'node:http';
import {randomBytes, createCipheriv, createDecipheriv} from 'node:crypto';
import {readFile, writeFile, rename, mkdir} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {dirname} from 'node:path';
import RustPlus from '@liamcottle/rustplus.js';

const PORT = Number(process.env.PORT || 8787);
const HOST = process.env.HOST || '0.0.0.0';
const DATA_FILE = process.env.CONNECTOR_DATA_FILE || './data/accounts.enc';
const SHARED_SECRET = process.env.CONNECTOR_SHARED_SECRET || '';
const DATA_KEY = decodeKey(process.env.CONNECTOR_DATA_KEY || '');
const POLL_MS = Math.max(15_000, Number(process.env.CONNECTOR_POLL_MS || 30_000));
const accounts = new Map();

if (!SHARED_SECRET) throw new Error('CONNECTOR_SHARED_SECRET is required');
if (!DATA_KEY) throw new Error('CONNECTOR_DATA_KEY must be 32 random bytes encoded as base64 or hex');

await loadAccounts();
const server = http.createServer(handle);
server.listen(PORT, HOST, () => console.log(`Rust+ connector listening on ${HOST}:${PORT}`));

async function handle(request, response) {
  setHeaders(response);
  if (request.method === 'OPTIONS') return response.writeHead(204).end();
  if (!authorized(request)) return json(response, 401, {ok:false, error:'unauthorized'});
  const url = new URL(request.url, `http://${request.headers.host || 'localhost'}`);
  try {
    if (url.pathname === '/health' && request.method === 'GET') return json(response, 200, {ok:true, service:'rustplus-account-connector', accounts:accounts.size});
    const match = url.pathname.match(/^\/v1\/accounts\/(\d{17})(?:\/(state|servers|pair|pairing\/complete|refresh))?$/);
    if (!match) return json(response, 404, {ok:false, error:'not_found'});
    const steamid = match[1];
    const action = match[2] || 'state';
    if (action === 'state' && request.method === 'GET') return json(response, 200, publicState(accountFor(steamid)));
    if (action === 'servers' && request.method === 'GET') return json(response, 200, {ok:true, source:'rust-plus', servers:serverList(accountFor(steamid))});
    if (action === 'pair' && request.method === 'POST') return pair(response, steamid, await readJson(request));
    if (action === 'pairing/complete' && request.method === 'POST') return completePairing(response, steamid, await readJson(request));
    if (action === 'refresh' && request.method === 'POST') return refresh(response, steamid);
    return json(response, 405, {ok:false, error:'method_not_allowed'});
  } catch (error) {
    console.error(error);
    return json(response, 500, {ok:false, error:'internal_error'});
  }
}

async function pair(response, steamid, body) {
  if (body?.mode === 'discover') {
    return json(response, 202, {ok:true, status:'waiting_for_rustplus_pairing', owner_steamid:steamid, message:'Pair the server in Rust with Esc → Rust+ → Pair with Server, then submit the pairing notification to this account.'});
  }
  const input = body?.server && typeof body.server === 'object' ? body.server : body;
  const host = String(input?.ip || input?.host || '').trim();
  const port = Number(input?.port);
  const playerToken = String(input?.player_token || input?.playerToken || '').trim();
  const name = String(input?.name || '').trim().slice(0, 160);
  if (!host || host.length > 255 || /\s/.test(host) || !Number.isInteger(port) || port < 10000 || port > 65535 || !playerToken || playerToken.length > 512) {
    return json(response, 400, {ok:false, error:'invalid_pairing_payload', message:'Pairing requires server ip, app.port >= 10000 and player_token'});
  }
  const existing = accounts.get(steamid);
  if (existing?.connector) existing.connector.disconnect?.();
  const account = {steamid, config:{host, port, playerToken, name}, state:emptyState(steamid), connector:null, timer:null};
  accounts.set(steamid, account);
  await persistAccounts();
  await connectAccount(account);
  return json(response, 202, {ok:true, status:'pairing_started', state:publicState(account)});
}

async function completePairing(response, steamid, body) {
  const input = body?.server && typeof body.server === 'object' ? body.server : body;
  const playerId = String(input?.playerId || input?.player_id || input?.steamid || '').trim();
  if (playerId && playerId !== steamid) return json(response, 403, {ok:false, error:'pairing_account_mismatch'});
  return pair(response, steamid, {
    host: input?.ip || input?.host,
    port: input?.port,
    player_token: input?.playerToken || input?.player_token,
    name: input?.name || input?.serverName || ''
  });
}

function refresh(response, steamid) {
  const account = accounts.get(steamid);
  if (!account) return json(response, 404, {ok:false, error:'pairing_required'});
  connectAccount(account).catch(error => console.error(`refresh ${steamid}`, error));
  return json(response, 202, {ok:true, status:'refresh_started', state:publicState(account)});
}

async function connectAccount(account) {
  clearInterval(account.timer);
  account.state.reason = 'connecting';
  const {host, port, playerToken} = account.config;
  const connector = new RustPlus(host, port, account.steamid, playerToken);
  account.connector = connector;
  connector.on('connected', () => {
    account.state.connected = true;
    account.state.reason = '';
    account.state.updated_at = new Date().toISOString();
    pollAccount(account).catch(error => markError(account, error));
  });
  connector.on('disconnected', () => {
    account.state.connected = false;
    account.state.reason = 'disconnected';
    account.state.updated_at = new Date().toISOString();
  });
  connector.on('error', error => markError(account, error));
  connector.connect();
  account.timer = setInterval(() => pollAccount(account).catch(error => markError(account, error)), POLL_MS);
}

async function pollAccount(account) {
  if (!account.connector || !account.state.connected) return;
  const response = await account.connector.sendRequestAsync({getTeamInfo:{}});
  const team = response?.getTeamInfo || response?.teamInfo || {};
  const members = Array.isArray(team.members || team.teamMembers) ? (team.members || team.teamMembers) : [];
  const previous = new Map(account.state.players.map(player => [player.steamid, player]));
  const players = members.filter(member => /^\d{17}$/.test(String(member.playerId || member.steamid || ''))).map(member => {
    const steamid = String(member.playerId || member.steamid);
    const online = member.isOnline === true || member.online === true;
    const old = previous.get(steamid);
    if (old && old.status !== (online ? 'online' : 'offline')) account.state.events.unshift({id:randomBytes(6).toString('hex'), steamid, type:online ? 'joined' : 'left', server:account.config.name, at:new Date().toISOString(), source:'rust-plus'});
    return {steamid, nickname:String(member.name || member.displayName || '').slice(0,128), avatar_url:'', status:online ? 'online' : 'offline', server:account.config.name, session_started_at:online ? (old?.session_started_at || new Date().toISOString()) : null, last_seen_at:online ? null : new Date().toISOString(), rust_plus_available:true, source:'rust-plus'};
  });
  account.state.players = players;
  account.state.events = account.state.events.slice(0, 100);
  account.state.updated_at = new Date().toISOString();
  await persistAccounts();
}

function markError(account, error) {
  account.state.connected = false;
  account.state.reason = 'connector_error';
  account.state.updated_at = new Date().toISOString();
  console.error(`Rust+ ${account.steamid}:`, error?.message || error);
}

function accountFor(steamid) {
  return accounts.get(steamid) || {steamid, state:emptyState(steamid)};
}

function emptyState(steamid) {
  return {source:'rust-plus', connected:false, reason:'pairing_required', owner_steamid:steamid, updated_at:null, players:[], events:[]};
}

function publicState(account) {
  return {...account.state, owner_steamid:account.steamid};
}

function serverList(account) {
  if (!account?.config?.host || !account?.config?.port) return [];
  return [{
    id: account.config.id || `${account.config.host}:${account.config.port}`,
    name: account.config.name || account.config.host,
    host: account.config.host,
    port: account.config.port,
    connected: account.state.connected === true,
    selected: true,
    source: 'rust-plus'
  }];
}

async function loadAccounts() {
  if (!existsSync(DATA_FILE)) return;
  const encrypted = JSON.parse(await readFile(DATA_FILE, 'utf8'));
  const plain = decrypt(encrypted);
  for (const [steamid, saved] of Object.entries(plain)) {
    if (!/^\d{17}$/.test(steamid) || !saved?.config) continue;
    accounts.set(steamid, {steamid, config:saved.config, state:saved.state || emptyState(steamid), connector:null, timer:null});
    connectAccount(accounts.get(steamid)).catch(error => console.error(`restore ${steamid}`, error));
  }
}

async function persistAccounts() {
  const plain = Object.fromEntries([...accounts].map(([steamid, account]) => [steamid, {config:account.config, state:account.state}]));
  const encrypted = encrypt(plain);
  await mkdir(dirname(DATA_FILE), {recursive:true, mode:0o700});
  const temp = `${DATA_FILE}.tmp`;
  await writeFile(temp, JSON.stringify(encrypted), {mode:0o600});
  await rename(temp, DATA_FILE);
}

function encrypt(value) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', DATA_KEY, iv);
  const data = Buffer.concat([cipher.update(JSON.stringify(value), 'utf8'), cipher.final()]);
  return {v:1, iv:iv.toString('base64'), tag:cipher.getAuthTag().toString('base64'), data:data.toString('base64')};
}
function decrypt(value) {
  const decipher = createDecipheriv('aes-256-gcm', DATA_KEY, Buffer.from(value.iv, 'base64'));
  decipher.setAuthTag(Buffer.from(value.tag, 'base64'));
  return JSON.parse(Buffer.concat([decipher.update(Buffer.from(value.data, 'base64')), decipher.final()]).toString('utf8'));
}
function decodeKey(value) {
  try { const key = /^[0-9a-f]{64}$/i.test(value) ? Buffer.from(value, 'hex') : Buffer.from(value, 'base64'); return key.length === 32 ? key : null; } catch { return null; }
}
function authorized(request) { return request.headers.authorization === `Bearer ${SHARED_SECRET}`; }
function setHeaders(response) { response.setHeader('Access-Control-Allow-Origin', '*'); response.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS'); response.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type'); response.setHeader('Cache-Control', 'no-store'); }
function json(response, status, data) { response.writeHead(status, {'Content-Type':'application/json; charset=utf-8'}); response.end(JSON.stringify(data)); }
function readJson(request) { return new Promise((resolve, reject) => { let text=''; request.on('data', chunk => { text += chunk; if (text.length > 20_000) request.destroy(); }); request.on('end', () => { try { resolve(text ? JSON.parse(text) : {}); } catch { reject(new Error('invalid_json')); } }); request.on('error', reject); }); }
