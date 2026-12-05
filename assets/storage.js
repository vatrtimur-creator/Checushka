import { steamIdFromInput } from './engine.js';
export const SETTINGS_KEY = 'rust-util:settings:v1';
export const TRACKER_KEY = 'rust-util:tracker:v1';
export const DEFAULT_API = 'https://rust-steam-api.vatrtimur.workers.dev';
export const DEFAULT_BATTLEMETRICS_API = '';
export function normalizePlayers(value) {
  if (!Array.isArray(value) || value.length > 1000) throw new Error('invalidImport');
  const seen = new Set();
  return value.map(player => {
    if (!player || typeof player !== 'object') throw new Error('invalidImport');
    const steamid = steamIdFromInput(player.steamid);
    if (!steamid || seen.has(steamid)) throw new Error('invalidImport');
    seen.add(steamid);
    let avatar_url = '';
    try {
      const url = new URL(typeof player.avatar_url === 'string' ? player.avatar_url : '');
      if (url.protocol === 'https:') avatar_url = url.href;
    } catch { /* Аватар необязателен. */ }
    return {
      steamid,
      nickname: typeof player.nickname === 'string' ? player.nickname.slice(0, 128) : '',
      avatar_url,
      notes: typeof player.notes === 'string' ? player.notes.slice(0, 2000) : '',
      addedAt: Number.isFinite(player.addedAt) ? player.addedAt : Date.now(),
      status: 'unknown',
      checkedAt: null
    };
  });
}
export function loadPlayers(storage) {
  const raw = storage.getItem(TRACKER_KEY);
  if (!raw) return [];
  // Снимки статуса не достоверны после перезапуска — сбрасываем в unknown.
  return normalizePlayers(JSON.parse(raw));
}
export function savePlayers(storage, players) {
  storage.setItem(TRACKER_KEY, JSON.stringify(players));
}
export function readSettings(storage) {
  const value = JSON.parse(storage.getItem(SETTINGS_KEY) || '{}');
  const legacyApi = typeof value.api === 'string' ? value.api : '';
  const hasSplitApi = typeof value.battlemetricsApi === 'string';
  return {
    theme: value.theme === 'light' ? 'light' : 'dark',
    palette: ['slate', 'coast', 'wine', 'violet', 'ocean', 'cabernet', 'clay', 'liquid', 'rustclassic'].includes(value.palette) ? value.palette : 'slate',
    font: ['small', 'medium', 'large'].includes(value.font) ? value.font : 'medium',
    shape: ['sharp', 'soft', 'round'].includes(value.shape) ? value.shape : 'soft',
    language: value.language === 'en' ? 'en' : 'ru',
    collapsed: value.collapsed === true,
    api: hasSplitApi ? (legacyApi || DEFAULT_API) : DEFAULT_API,
    battlemetricsApi: hasSplitApi ? value.battlemetricsApi : (legacyApi && !legacyApi.includes('rust-steam-api') ? legacyApi : DEFAULT_BATTLEMETRICS_API)
  };
}
export function validateApiUrl(value) {
  if (!value.trim()) return '';
  try {
    const url = new URL(value.trim());
    const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
    if ((url.protocol !== 'https:' && !(local && url.protocol === 'http:')) || url.username || url.password || url.search || url.hash) return null;
    return url.href.replace(/\/$/, '');
  } catch { return null; }
}
