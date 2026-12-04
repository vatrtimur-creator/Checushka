const TRACKER_API_KEY = 'rustutil.trackerApi';
const DEFAULT_TRACKER_API = 'https://rustplus-bridge.vatrtimur.workers.dev';

export const emptyTrackerState = () => ({
  source: 'rust-plus',
  connected: false,
  reason: 'not-configured',
  updated_at: null,
  players: [],
  events: []
});

export const emptyAccount = () => ({
  authenticated: false,
  steamid: '',
  nickname: '',
  avatar_url: ''
});

export function trackerApiUrl() {
  try { return localStorage.getItem(TRACKER_API_KEY)?.trim() || DEFAULT_TRACKER_API; } catch { return DEFAULT_TRACKER_API; }
}

export function setTrackerApiUrl(value) {
  const url = String(value || '').trim().replace(/\/$/, '');
  try { if (url) localStorage.setItem(TRACKER_API_KEY, url); else localStorage.removeItem(TRACKER_API_KEY); } catch {}
  return url;
}

function asIso(value) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function normalizePlayer(player) {
  if (!player || typeof player !== 'object' || !/^\d{17}$/.test(String(player.steamid || ''))) return null;
  const status = ['online', 'offline', 'unknown'].includes(player.status) ? player.status : 'unknown';
  return {
    steamid: String(player.steamid),
    nickname: typeof player.nickname === 'string' ? player.nickname.slice(0, 128) : '',
    avatar_url: typeof player.avatar_url === 'string' ? player.avatar_url : '',
    status,
    server: typeof player.server === 'string' ? player.server.slice(0, 160) : '',
    session_started_at: asIso(player.session_started_at),
    last_seen_at: asIso(player.last_seen_at),
    rust_plus_available: player.rust_plus_available === true,
    source: typeof player.source === 'string' ? player.source : 'rust-plus'
  };
}

function normalizeEvent(event, index) {
  if (!event || typeof event !== 'object' || !/^\d{17}$/.test(String(event.steamid || ''))) return null;
  const at = asIso(event.at);
  if (!at) return null;
  return {
    id: String(event.id || `${event.steamid}-${at}-${index}`).slice(0, 160),
    steamid: String(event.steamid),
    type: ['joined', 'left', 'server_changed'].includes(event.type) ? event.type : 'unknown',
    server: typeof event.server === 'string' ? event.server.slice(0, 160) : '',
    at,
    source: typeof event.source === 'string' ? event.source : 'rust-plus'
  };
}

export function normalizeTrackerState(payload) {
  const data = payload?.data && typeof payload.data === 'object' ? payload.data : payload;
  if (!data || typeof data !== 'object') return emptyTrackerState();
  const players = Array.isArray(data.players) ? data.players.map(normalizePlayer).filter(Boolean) : [];
  const events = Array.isArray(data.events) ? data.events.map(normalizeEvent).filter(Boolean).slice(0, 100) : [];
  return {
    source: typeof data.source === 'string' ? data.source : 'rust-plus',
    connected: data.connected === true,
    reason: typeof data.reason === 'string' ? data.reason : (data.connected === true ? '' : 'unavailable'),
    updated_at: asIso(data.updated_at),
    players,
    events
  };
}

export async function fetchTrackerState(signal) {
  const base = trackerApiUrl();
  if (!base) return emptyTrackerState();
  const response = await fetch(`${base}/account/tracker/state`, {headers: {Accept: 'application/json'}, credentials: 'include', signal, cache: 'no-store'});
  if (response.status === 404) return fetchPublicTrackerState(base, signal);
  if (!response.ok) throw new Error(`trackerHttp${response.status}`);
  return normalizeTrackerState(await response.json());
}

async function fetchPublicTrackerState(base, signal) {
  const response = await fetch(`${base}/tracker/state`, {headers: {Accept: 'application/json'}, signal, cache: 'no-store'});
  if (!response.ok) throw new Error(`trackerHttp${response.status}`);
  return normalizeTrackerState(await response.json());
}

export async function fetchAccount(signal) {
  const base = trackerApiUrl();
  if (!base) return emptyAccount();
  const response = await fetch(`${base}/auth/me`, {headers: {Accept: 'application/json'}, credentials: 'include', signal, cache: 'no-store'});
  if (response.status === 404) return emptyAccount();
  if (!response.ok) throw new Error(`accountHttp${response.status}`);
  const data = await response.json();
  return {
    authenticated: data?.authenticated === true,
    steamid: /^\d{17}$/.test(String(data?.steamid || '')) ? String(data.steamid) : '',
    nickname: typeof data?.nickname === 'string' ? data.nickname.slice(0, 128) : '',
    avatar_url: typeof data?.avatar_url === 'string' ? data.avatar_url : ''
  };
}

export function accountLoginUrl() {
  const base = trackerApiUrl();
  return base ? `${base}/auth/steam?return_to=${encodeURIComponent(window.location.href)}` : '';
}

export async function requestRustPlusPairing(signal) {
  const base = trackerApiUrl();
  if (!base) throw new Error('trackerNotConfigured');
  const response = await fetch(`${base}/account/rustplus/pair`, {
    method: 'POST',
    headers: {Accept: 'application/json', 'Content-Type': 'application/json'},
    credentials: 'include',
    body: '{}',
    signal,
    cache: 'no-store'
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(typeof data.message === 'string' ? data.message : `pairHttp${response.status}`);
    error.status = response.status;
    error.reason = typeof data.reason === 'string' ? data.reason : '';
    throw error;
  }
  return data;
}

export async function requestRustPlusDiscovery(signal) {
  const base = trackerApiUrl();
  if (!base) throw new Error('trackerNotConfigured');
  const response = await fetch(`${base}/account/rustplus/pair`, {method:'POST', headers:{Accept:'application/json', 'Content-Type':'application/json'}, credentials:'include', body:JSON.stringify({mode:'discover'}), signal, cache:'no-store'});
  const data = await response.json().catch(() => ({}));
  if (!response.ok) { const error = new Error(data.message || `pairHttp${response.status}`); error.status = response.status; error.reason = data.reason || ''; throw error; }
  return data;
}

export async function fetchRustPlusServers(signal) {
  const base = trackerApiUrl();
  if (!base) return {servers: []};
  const response = await fetch(`${base}/account/servers`, {headers:{Accept:'application/json'}, credentials:'include', signal, cache:'no-store'});
  if (!response.ok) throw new Error(`serversHttp${response.status}`);
  const data = await response.json();
  return {servers: Array.isArray(data?.servers) ? data.servers : []};
}

export function sessionDuration(start, now = Date.now()) {
  if (!start) return '';
  const timestamp = Date.parse(start);
  if (!Number.isFinite(timestamp) || timestamp > now) return '';
  const minutes = Math.floor((now - timestamp) / 60000);
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);
  if (days) return `${days}д ${hours % 24}ч`;
  if (hours) return `${hours}ч ${minutes % 60}м`;
  return `${Math.max(1, minutes)}м`;
}

export { TRACKER_API_KEY };
