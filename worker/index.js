const STEAM_OPENID = 'https://steamcommunity.com/openid/login';
const DEFAULT_FRONTEND = 'https://vatrtimur-creator.github.io/Checushka/';
const SESSION_COOKIE = 'rustutil_session';
const STATE_COOKIE = 'rustutil_openid_state';
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 30;

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin') || '';
    const headers = corsHeaders(origin, env);
    if (request.method === 'OPTIONS') return new Response(null, { headers });

    const url = new URL(request.url);
    try {
      if (url.pathname === '/health') {
        return json({ ok: true, service: 'rustplus-bridge', steam: 'openid', rustplus: 'pairing-required' }, 200, headers);
      }
      if (url.pathname === '/auth/steam' && request.method === 'GET') return beginSteamLogin(request, env, headers);
      if (url.pathname === '/auth/callback' && request.method === 'GET') return finishSteamLogin(request, env, headers);
      if (url.pathname === '/auth/me' && request.method === 'GET') return authMe(request, env, headers);
      if (url.pathname === '/auth/logout' && (request.method === 'GET' || request.method === 'POST')) return logout(headers);
      if (url.pathname === '/account/servers' && request.method === 'GET') return accountServers(request, env, headers);
      if (url.pathname === '/account/tracker/state' && request.method === 'GET') return accountTrackerState(request, env, headers);
      if (url.pathname === '/account/rustplus/pair' && request.method === 'POST') return pairRustPlus(request, env, headers);
      if (url.pathname === '/account/rustplus/pairing/complete' && request.method === 'POST') return completeRustPlusPairing(request, env, headers);
      if (url.pathname === '/tracker/state' && request.method === 'GET') {
        return json({ ok: false, source: 'rustplus', status: 'auth_required', message: 'Sign in through Steam for personal tracker data' }, 401, headers);
      }
      return json({ ok: true, service: 'rustplus-bridge', endpoints: ['/health', '/auth/steam', '/auth/callback', '/auth/me', '/auth/logout', '/account/servers', '/account/tracker/state', '/account/rustplus/pair', '/account/rustplus/pairing/complete'] }, 200, headers);
    } catch (error) {
      return json({ ok: false, error: 'internal_error', message: error instanceof Error ? error.message : 'Unexpected error' }, 500, headers);
    }
  }
};

function corsHeaders(origin, env) {
  const allowed = env.FRONTEND_ORIGIN || DEFAULT_FRONTEND;
  const allow = origin && sameOrigin(origin, allowed) ? origin : allowed;
  return {
    'Access-Control-Allow-Origin': allow,
    'Access-Control-Allow-Credentials': 'true',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Accept',
    'Cache-Control': 'no-store',
    Vary: 'Origin'
  };
}

function sameOrigin(value, allowed) {
  try { return new URL(value).origin === new URL(allowed).origin; } catch { return false; }
}

function json(data, status, headers) {
  return new Response(JSON.stringify(data, null, 2), { status, headers: { ...headers, 'Content-Type': 'application/json; charset=utf-8' } });
}

function beginSteamLogin(request, env, headers) {
  if (!env.SESSION_SECRET) return json({ ok: false, error: 'not_configured', message: 'Set SESSION_SECRET in Worker secrets' }, 503, headers);
  const requestUrl = new URL(request.url);
  const requestedReturn = requestUrl.searchParams.get('return_to') || env.FRONTEND_ORIGIN || DEFAULT_FRONTEND;
  const returnTo = safeReturnTo(requestedReturn, env);
  const nonce = crypto.randomUUID();
  const state = `${nonce}.${base64urlEncode(returnTo)}`;
  const callback = new URL('/auth/callback', requestUrl.origin);
  callback.searchParams.set('state', nonce);
  const steam = new URL(STEAM_OPENID);
  steam.searchParams.set('openid.ns', 'http://specs.openid.net/auth/2.0');
  steam.searchParams.set('openid.mode', 'checkid_setup');
  steam.searchParams.set('openid.return_to', callback.toString());
  steam.searchParams.set('openid.realm', `${requestUrl.origin}/`);
  steam.searchParams.set('openid.identity', 'http://specs.openid.net/auth/2.0/identifier_select');
  steam.searchParams.set('openid.claimed_id', 'http://specs.openid.net/auth/2.0/identifier_select');
  headers = new Headers(headers);
  headers.set('Set-Cookie', cookie(STATE_COOKIE, state, { maxAge: 600 }));
  headers.set('Location', steam.toString());
  return new Response(null, { status: 302, headers });
}

async function finishSteamLogin(request, env, headers) {
  if (!env.SESSION_SECRET) return json({ ok: false, error: 'not_configured', message: 'Set SESSION_SECRET in Worker secrets' }, 503, headers);
  const url = new URL(request.url);
  const state = readCookie(request, STATE_COOKIE);
  const supplied = url.searchParams.get('state') || '';
  if (!state || !supplied || state.split('.')[0] !== supplied) return json({ ok: false, error: 'invalid_state' }, 400, headers);

  const fields = new URLSearchParams(url.searchParams);
  fields.delete('state');
  fields.set('openid.mode', 'check_authentication');
  const verification = await fetch(STEAM_OPENID, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: fields });
  const verificationText = await verification.text();
  if (!verification.ok || !/^is_valid:\s*true\s*$/mi.test(verificationText)) return json({ ok: false, error: 'steam_verification_failed' }, 401, headers);

  const steamid = extractSteamId(url.searchParams.get('openid.claimed_id') || '');
  if (!steamid) return json({ ok: false, error: 'invalid_steam_id' }, 400, headers);
  const profile = await loadSteamProfile(steamid);
  const session = { steamid, nickname: profile.nickname, avatar_url: profile.avatar_url, exp: Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS };
  const token = await signSession(session, env.SESSION_SECRET);
  const returnTo = safeReturnTo(base64urlDecode(state.slice(state.indexOf('.') + 1)), env);
  headers = new Headers(headers);
  headers.set('Set-Cookie', cookie(SESSION_COOKIE, token, { maxAge: SESSION_TTL_SECONDS, sameSite: 'None' }));
  headers.append('Set-Cookie', cookie(STATE_COOKIE, '', { maxAge: 0 }));
  headers.set('Location', returnTo);
  return new Response(null, { status: 302, headers });
}

async function authMe(request, env, headers) {
  const session = await readSession(request, env);
  if (!session) return json({ authenticated: false, reason: 'not_authenticated' }, 200, headers);
  return json({ authenticated: true, steamid: session.steamid, nickname: session.nickname || '', avatar_url: session.avatar_url || '' }, 200, headers);
}

function logout(headers) {
  const responseHeaders = new Headers(headers);
  responseHeaders.set('Set-Cookie', cookie(SESSION_COOKIE, '', { maxAge: 0, sameSite: 'None' }));
  return json({ ok: true, authenticated: false }, 200, responseHeaders);
}

async function accountServers(request, env, headers) {
  const session = await requireSession(request, env, headers);
  if (session instanceof Response) return session;
  const live = await connectorRequest(env, `/v1/accounts/${session.steamid}/servers`);
  if (live) return json(live.data, live.status, headers);
  return json({ source: 'rust-plus', connected: false, reason: 'pairing_required', servers: [] }, 200, headers);
}

async function accountTrackerState(request, env, headers) {
  const session = await requireSession(request, env, headers);
  if (session instanceof Response) return session;
  const live = await connectorRequest(env, `/v1/accounts/${session.steamid}/state`);
  if (live) return json(live.data, live.status, headers);
  return json({ source: 'rust-plus', connected: false, reason: 'pairing_required', owner_steamid: session.steamid, updated_at: null, players: [], events: [] }, 200, headers);
}

async function pairRustPlus(request, env, headers) {
  const session = await requireSession(request, env, headers);
  if (session instanceof Response) return session;
  if (env.RUSTPLUS_CONNECTOR_URL && env.RUSTPLUS_CONNECTOR_SECRET) {
    const body = await request.json().catch(() => ({}));
    const live = await connectorRequest(env, `/v1/accounts/${session.steamid}/pair`, { method: 'POST', body: JSON.stringify(body) });
    if (live) return json(live.data, live.status, headers);
  }
  return json({ ok: false, status: 'not_configured', reason: 'rustplus_pairing_connector_not_deployed', owner_steamid: session.steamid, message: 'Rust+ pairing requires a server-side player token and persistent connector; no token was accepted or stored.' }, 501, headers);
}

async function completeRustPlusPairing(request, env, headers) {
  const session = await requireSession(request, env, headers);
  if (session instanceof Response) return session;
  if (env.RUSTPLUS_CONNECTOR_URL && env.RUSTPLUS_CONNECTOR_SECRET) {
    const body = await request.json().catch(() => ({}));
    const live = await connectorRequest(env, `/v1/accounts/${session.steamid}/pairing/complete`, { method: 'POST', body: JSON.stringify(body) });
    if (live) return json(live.data, live.status, headers);
  }
  return json({ ok: false, status: 'not_configured', reason: 'rustplus_pairing_connector_not_deployed', message: 'Rust+ connector is not configured.' }, 501, headers);
}

async function connectorRequest(env, path, init = {}) {
  if (!env.RUSTPLUS_CONNECTOR_URL || !env.RUSTPLUS_CONNECTOR_SECRET) return null;
  const base = String(env.RUSTPLUS_CONNECTOR_URL).replace(/\/$/, '');
  const response = await fetch(`${base}${path}`, {
    ...init,
    headers: { Accept: 'application/json', 'Content-Type': 'application/json', Authorization: `Bearer ${env.RUSTPLUS_CONNECTOR_SECRET}`, ...(init.headers || {}) }
  });
  const data = await response.json().catch(() => ({ ok: false, error: 'connector_invalid_response' }));
  return { status: response.status, data };
}

async function requireSession(request, env, headers) {
  const session = await readSession(request, env);
  return session || json({ ok: false, error: 'authentication_required' }, 401, headers);
}

async function readSession(request, env) {
  if (!env.SESSION_SECRET) return null;
  const token = readCookie(request, SESSION_COOKIE);
  if (!token) return null;
  try {
    const [payload, signature] = token.split('.');
    const expected = await hmac(payload, env.SESSION_SECRET);
    if (!constantTimeEqual(signature || '', expected)) return null;
    const data = JSON.parse(base64urlDecode(payload));
    if (!/^\d{17}$/.test(data.steamid) || data.exp < Math.floor(Date.now() / 1000)) return null;
    return data;
  } catch { return null; }
}

async function signSession(data, secret) {
  const payload = base64urlEncode(JSON.stringify(data));
  return `${payload}.${await hmac(payload, secret)}`;
}

async function hmac(value, secret) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const signature = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(value));
  return base64urlEncode(signature);
}

function constantTimeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let result = 0;
  for (let i = 0; i < a.length; i++) result |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return result === 0;
}

async function loadSteamProfile(steamid) {
  try {
    const response = await fetch(`https://steamcommunity.com/profiles/${steamid}?xml=1`, { headers: { Accept: 'application/xml' } });
    const xml = await response.text();
    return {
      nickname: xml.match(/<steamID><!\[CDATA\[(.*?)\]\]><\/steamID>/i)?.[1]?.slice(0, 128) || '',
      avatar_url: xml.match(/<avatarFull><!\[CDATA\[(.*?)\]\]><\/avatarFull>/i)?.[1] || ''
    };
  } catch { return { nickname: '', avatar_url: '' }; }
}

function safeReturnTo(value, env) {
  const fallback = env.FRONTEND_ORIGIN || DEFAULT_FRONTEND;
  try {
    const candidate = new URL(value);
    if (candidate.protocol !== 'https:') return fallback;
    if (new URL(fallback).origin !== candidate.origin) return fallback;
    return candidate.toString();
  } catch { return fallback; }
}

export function extractSteamId(claimedId) {
  return claimedId.match(/^https?:\/\/steamcommunity\.com\/openid\/id\/(\d{17})\/?$/i)?.[1] || '';
}

function readCookie(request, name) {
  const header = request.headers.get('Cookie') || '';
  const match = header.split(';').map(part => part.trim()).find(part => part.startsWith(`${name}=`));
  return match ? decodeURIComponent(match.slice(name.length + 1)) : '';
}

export function cookie(name, value, options) {
  return `${name}=${encodeURIComponent(value)}; Max-Age=${options.maxAge}; Path=/; HttpOnly; Secure; SameSite=${options.sameSite || 'Lax'}`;
}

function base64urlEncode(value) {
  const bytes = value instanceof ArrayBuffer ? new Uint8Array(value) : new TextEncoder().encode(String(value));
  let binary = ''; for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
}

function base64urlDecode(value) {
  const normalized = value.replaceAll('-', '+').replaceAll('_', '/') + '='.repeat((4 - value.length % 4) % 4);
  const binary = atob(normalized);
  const bytes = Uint8Array.from(binary, char => char.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}
