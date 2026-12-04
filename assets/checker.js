import { init, t, el, flash, fmt, copy, settings, setError, showStorageError, fetchPlayer } from './common.js';
import { steamIdFromInput, extractSteamIds } from './engine.js';
import { loadPlayers, savePlayers, normalizePlayers, TRACKER_KEY } from './storage.js';
import { recognizeText } from './ocr.js';
import { emptyTrackerState, emptyAccount, fetchAccount, fetchTrackerState, requestRustPlusDiscovery, fetchRustPlusServers, sessionDuration, trackerApiUrl, setTrackerApiUrl, accountLoginUrl } from './tracker.js';
let players = [];
let filter = 'all';
let trackerState = emptyTrackerState();
let account = emptyAccount();
let trackerPending = false;
let rustplusServers = [];
let currentPlayer = null;
let file = null;
let previewUrl = '';
let ocrController = null;
let recognizing = false;
let ocrRun = 0;
let checkRun = 0;
let storageBroken = false;
const pending = new Set();
const $ = id => document.getElementById(id);
function persist() {
  try {
    // После отказа проверяем доступ и JSON, не заменяя изменения в памяти.
    if (storageBroken) loadPlayers(localStorage);
    savePlayers(localStorage, players); storageBroken = false; return true;
  } catch { storageBroken = true; showStorageError(); flash(t('storageMemory')); return false; }
}
function read() {
  try { players = loadPlayers(localStorage); storageBroken = false; }
  catch { storageBroken = true; showStorageError(); }
}
function addPlayer(steamid, info = {}) {
  if (players.some(player => player.steamid === steamid)) { flash(t('duplicate')); return; }
  if (players.length >= 1000) { flash(t('limitPlayers')); return; }
  players.push({steamid, nickname:'', notes:'', status:'unknown', addedAt:Date.now(), ...info});
  const saved = persist(); renderTracker(); if (saved) flash(t('added'));
}
function renderResult() {
  if (!currentPlayer) return;
  const section = $('player-result'); section.replaceChildren(); section.hidden = false;
  const player = currentPlayer;
  const stamp = player.avatar_url ? el('img', {class:'avatar', src:player.avatar_url, alt:'', referrerpolicy:'no-referrer'}) : el('div', {class:'id-stamp', text:'ID64', 'aria-hidden':'true'});
  if (stamp.tagName === 'IMG') stamp.addEventListener('error', () => stamp.replaceWith(el('div',{class:'id-stamp',text:'ID64'})), {once:true});
  const heading = el('h2', {text:player.nickname || player.steamid});
  const info = el('div', {class:'result-info'}, [el('div',{class:'eyebrow',text:t(player.checkedAt ? 'identified' : 'notVerified')}), heading]);
  if (player.nickname) info.append(el('div', {class:'mono muted',text:player.steamid}));
  const links = el('div', {class:'result-links'}, [
    el('a',{href:`https://steamcommunity.com/profiles/${player.steamid}`,target:'_blank',rel:'noopener noreferrer',text:t('profile')}),
    el('a',{href:`https://steamcommunity.com/profiles/${player.steamid}/inventory/`,target:'_blank',rel:'noopener noreferrer',text:t('inventoryLink')})
  ]);
  info.append(links);
  const toolbar = el('div',{class:'toolbar'});
  const copyButton = el('button',{type:'button',text:t('copyId')}); copyButton.addEventListener('click',() => copy(player.steamid));
  const addButton = el('button',{type:'button',text:t('addTracked')}); addButton.addEventListener('click',() => addPlayer(player.steamid, player));
  toolbar.append(copyButton, addButton); info.append(toolbar);
  const stats = el('dl',{class:'stats'});
  const age = player.timecreated ? `${fmt((Date.now() / 1000 - player.timecreated) / (365.25*86400),1)} ${t('years')}` : '—';
  const banValue = player.bans?.checked === true ? t(player.bans.banned ? 'steamBansFound' : 'noSteamBans') : t('bansNotChecked');
  for (const [label, value] of [['hours',player.steam_hours === null || player.steam_hours === undefined ? '—' : fmt(player.steam_hours,1)],['accountAge',age],['status',t(player.status || 'unknown')],['steamBans',banValue]]) stats.append(el('div',{},[el('dt',{text:t(label)}),el('dd',{text:value})]));
  info.append(stats);
  if (player.bans?.checked === true) {
    const details = [];
    if (player.bans.vac_banned) details.push(`VAC: ${player.bans.vac_bans}`);
    if (player.bans.game_banned) details.push(`Game: ${player.bans.game_bans}`);
    if (player.bans.community_banned) details.push('Community');
    if (player.bans.economy_banned) details.push('Economy');
    if (details.length) info.append(el('p',{class:'hint',text:details.join(' · ')}));
    info.append(el('p',{class:'hint',text:t('serverBanCaveat')}));
  }
  if (player.checkedAt) info.append(el('p',{class:'hint',text:t('checkedAt',{time:new Date(player.checkedAt).toLocaleString(settings.language)})}));
  else info.append(el('p',{class:'hint',text:t('noApi')}));
  section.append(el('div',{class:'result-layout'},[stamp,info]));
}
async function check(value) {
  setError('checker-error','');
  const steamid = steamIdFromInput(value);
  if (!steamid) { setError('checker-error',t('invalidId')); return; }
  const run = ++checkRun;
  currentPlayer = {steamid,status:'unknown',steam_hours:null}; renderResult();
  const button = $('check-form').querySelector('button');
  button.disabled = false; button.textContent = t('check');
  if (settings.api) {
    button.disabled = true; button.textContent = t('checking');
    try { const info = await fetchPlayer(steamid); if (run === checkRun) { currentPlayer = info; renderResult(); } }
    catch (error) { if (run === checkRun) setError('checker-error',t(error.message === 'apiNotConfigured' ? error.message : 'apiFailed')); }
    finally { if (run === checkRun) { button.disabled = false; button.textContent = t('check'); } }
  }
}
function trackerLabel(player) {
  const live = trackerState.players.find(item => item.steamid === player.steamid);
  return live || player;
}
function renderTracker() {
  const livePlayers = trackerState.players;
  const merged = players.map(trackerLabel);
  const counts = {all: merged.length, online: merged.filter(player => player.status === 'online').length, offline: merged.filter(player => player.status === 'offline').length, unknown: merged.filter(player => player.status === 'unknown').length};
  $('tracker-count').textContent = String(merged.length);
  for (const key of ['all','online','offline','unknown']) { const node = document.querySelector(`[data-filter="${key}"] .filter-count`); if (node) node.textContent = String(counts[key]); }
  const connection = $('tracker-connection');
  if (connection) {
    connection.className = `tracker-connection ${trackerState.connected ? 'is-connected' : ''}`;
    connection.textContent = trackerState.connected ? `RUST+ / ${trackerState.source}` : (trackerApiUrl() ? 'RUST+ / pairing required' : 'RUST+ / endpoint не настроен');
  }
  const pairState = $('rustplus-pair-state');
  const pairHelp = $('rustplus-pair-help');
  const pairButton = $('rustplus-pair');
  if (pairState && pairHelp && pairButton) {
    const ready = account.authenticated && trackerState.connected;
    pairState.textContent = ready ? 'Подключён' : (account.authenticated ? 'Нужна привязка' : 'Нужен Steam вход');
    pairState.classList.toggle('status-online', ready);
    pairHelp.textContent = ready ? `Подключённые серверы: ${rustplusServers.length}. Данные приходят из Rust+ connector.` : account.authenticated ? 'Нажми «Найти сервер автоматически», затем в игре открой Esc → Rust+ → «Привязать к серверу». IP, порт и playerToken в браузер вводить не нужно.' : 'Сначала войди через Steam в карточке слева. Rust+ данные доступны только для твоего аккаунта.';
    pairButton.disabled = !account.authenticated || trackerPending;
  }
  const list = $('tracker-list'); list.replaceChildren();
  const matching = merged.filter(player => filter === 'all' || player.status === filter);
  if (!matching.length) {
    list.append(el('div',{class:'empty'},[el('div',{class:'empty-mark','aria-hidden':'true',text:'[ — ]'}),el('h3',{text:t(players.length ? 'emptyFilter' : 'noneTracked')}),...(!players.length ? [el('p',{text:t('emptyTracker')})] : [])]));
    renderActivity(); return;
  }
  for (const player of matching) {
    const live = trackerState.players.find(item => item.steamid === player.steamid) || player;
    const row = el('article',{class:`player-row tracker-player ${live.status === 'online' ? 'is-online' : live.status === 'offline' ? 'is-offline' : 'is-unknown'}`});
    const avatar = live.avatar_url ? el('img',{class:'tracker-avatar',src:live.avatar_url,alt:'',referrerpolicy:'no-referrer'}) : el('div',{class:'tracker-avatar avatar-fallback',text:'ID'});
    if (avatar.tagName === 'IMG') avatar.addEventListener('error', () => avatar.replaceWith(el('div',{class:'tracker-avatar avatar-fallback',text:'ID'})), {once:true});
    const identity = el('div',{class:'tracker-identity'},[el('h3',{},[el('a',{href:`https://steamcommunity.com/profiles/${player.steamid}`,target:'_blank',rel:'noopener noreferrer',text:live.nickname || player.nickname || player.steamid})])]);
    if (live.nickname || player.nickname) identity.append(el('div',{class:'player-id',text:player.steamid}));
    row.append(el('div',{class:'tracker-head'},[avatar,identity,el('span',{class:`tracker-status-dot ${live.status}`,title:t(live.status || 'unknown'),'aria-label':t(live.status || 'unknown')})]));
    const server = live.server ? `На сервере: ${live.server}` : (live.rust_plus_available === false ? 'Rust+ отключён на сервере' : 'Сервер недоступен');
    const activity = live.status === 'online' ? server : (live.last_seen_at ? `Последняя активность: ${new Date(live.last_seen_at).toLocaleString(settings.language)}` : server);
    row.append(el('div',{class:'tracker-activity-line',text:activity}));
    if (live.status === 'online' && live.session_started_at) row.append(el('div',{class:'session-time mono',text:`Сессия ${sessionDuration(live.session_started_at)}`}));
    if (player.nickname) row.append(el('div',{class:'player-id',text:player.steamid}));
    const label = el('label',{for:`note-${player.steamid}`,text:t('note')});
    const note = el('textarea',{id:`note-${player.steamid}`,maxlength:'2000','aria-label':`${t('note')} ${player.steamid}`}); note.value = player.notes;
    const save = () => { player.notes = note.value; return persist(); };
    const saveChanged = () => { if (player.notes !== note.value) save(); };
    note.addEventListener('input',saveChanged); note.addEventListener('blur',saveChanged);
    note.addEventListener('keydown',event => { if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); const saved = save(); note.blur(); if (saved) flash(t('saved')); } });
    row.append(label,note);
    const badge = el('span',{class:`badge ${live.status === 'online' ? 'status-online' : ''}`,text:t(live.status || 'unknown')});
    const actions = el('div',{class:'player-actions'});
    const refresh = el('button',{type:'button',text:t('refresh')}); refresh.disabled = !settings.api || pending.has(player.steamid); refresh.title = settings.api ? t('refresh') : t('apiNotConfigured');
    refresh.addEventListener('click',async () => {
      pending.add(player.steamid); refresh.disabled = true;
      try { Object.assign(player,await fetchPlayer(player.steamid)); persist(); }
      catch { player.status = 'unknown'; player.checkedAt = null; flash(t('apiFailed')); }
      finally { pending.delete(player.steamid); renderTracker(); }
    });
    const remove = el('button',{type:'button',class:'danger',text:t('remove'),'aria-label':`${t('remove')} ${player.steamid}`});
    remove.addEventListener('click',() => { players = players.filter(item => item.steamid !== player.steamid); const saved = persist(); renderTracker(); if (saved) flash(t('deleted')); });
    actions.append(badge,refresh,remove); row.append(actions);
    if (player.checkedAt) row.append(el('p',{class:'hint',text:t('checkedAt',{time:new Date(player.checkedAt).toLocaleTimeString(settings.language)})}));
    list.append(row);
  }
  renderActivity();
}
function renderActivity() {
  const feed = $('tracker-activity'); if (!feed) return;
  feed.replaceChildren();
  if (!trackerState.events.length) { feed.append(el('p',{class:'hint',text:trackerState.connected ? 'Событий пока нет.' : 'Лента появится после подключения Rust+ backend.'})); return; }
  for (const event of trackerState.events.slice(0, 12)) {
    const player = trackerState.players.find(item => item.steamid === event.steamid) || players.find(item => item.steamid === event.steamid);
    const action = event.type === 'joined' ? 'вошёл' : event.type === 'left' ? 'вышел' : 'сменил сервер';
    feed.append(el('div',{class:'activity-item'},[el('span',{class:'activity-mark',text:event.type === 'joined' ? '+' : '−'}),el('div',{},[el('strong',{text:player?.nickname || event.steamid}),el('div',{class:'hint',text:`${action}${event.server ? ` · ${event.server}` : ''}`}),el('time',{class:'mono muted',datetime:event.at,text:new Date(event.at).toLocaleString(settings.language)})])]));
  }
}
async function refreshTrackerState() {
  if (trackerPending) return;
  trackerPending = true;
  const button = $('refresh-tracker'); if (button) button.disabled = true;
  try { trackerState = await fetchTrackerState(); }
  catch { trackerState = {...emptyTrackerState(), reason:'request-failed'}; flash('Rust+ backend недоступен'); }
  finally { trackerPending = false; if (button) button.disabled = false; renderTracker(); }
}
function renderAccount() {
  const name = $('sidebar-account-name');
  const status = $('sidebar-account-status');
  const avatar = $('sidebar-account-avatar');
  const login = $('sidebar-account-login');
  if (!name || !status || !avatar || !login) return;
  name.textContent = account.authenticated ? (account.nickname || account.steamid) : 'Steam не подключён';
  status.textContent = account.authenticated ? 'Steam / Rust+ аккаунт' : 'Личный Rust+';
  login.hidden = account.authenticated;
  avatar.replaceChildren();
  if (account.authenticated && account.avatar_url) {
    const image = el('img', {src: account.avatar_url, alt: '', referrerpolicy: 'no-referrer'});
    image.addEventListener('error', () => { avatar.textContent = 'ID'; }, {once:true});
    avatar.append(image);
  } else {
    avatar.textContent = account.authenticated ? 'ID' : '＋';
  }
}
async function refreshAccount() {
  try { account = await fetchAccount(); }
  catch { account = emptyAccount(); }
  renderAccount();
  if ($('tracker-list')) renderTracker();
}
async function refreshRustPlusServers() {
  try { rustplusServers = (await fetchRustPlusServers()).servers; }
  catch { rustplusServers = []; }
  if ($('tracker-list')) renderTracker();
}
async function requestPairing() {
  const button = $('rustplus-pair');
  if (!button || !account.authenticated) return;
  button.disabled = true;
  try {
    await requestRustPlusDiscovery();
    flash('Ожидаю привязку сервера Rust+. Открой Esc → Rust+ в игре.');
  } catch (error) {
    if (error.status === 501 || error.reason === 'rustplus_pairing_connector_not_deployed') flash('Steam подключён, но server-side Rust+ connector ещё не развёрнут.');
    else if (error.status === 401) flash('Сессия Steam истекла — войди заново.');
    else flash('Не удалось отправить запрос Rust+ pairing.');
  } finally {
    button.disabled = false;
    refreshRustPlusServers();
    refreshTrackerState();
  }
}
async function selectFile(candidate) {
  const selection = ++ocrRun;
  file = null; $('ocr-button').disabled = true;
  if (previewUrl) URL.revokeObjectURL(previewUrl);
  previewUrl = ''; $('preview').hidden = true; $('filename').textContent = t('noFile');
  setError('checker-error',''); $('ocr-candidates').replaceChildren();
  if (!candidate || !['image/png','image/jpeg'].includes(candidate.type) || candidate.size > 16*1024*1024 || candidate.size === 0) { setError('checker-error',t('invalidFile')); return; }
  try {
    const image = await createImageBitmap(candidate);
    const pixels = image.width * image.height; image.close();
    if (selection !== ocrRun) return;
    if (pixels > 20000000) { setError('checker-error',t('largeImage')); return; }
    file = candidate; previewUrl = URL.createObjectURL(candidate);
    $('preview').src = previewUrl; $('preview').hidden = false; $('filename').textContent = candidate.name; $('ocr-button').disabled = false;
  } catch { if (selection === ocrRun) setError('checker-error',t('invalidFile')); }
}
let scriptPromise;
function loadOCR() {
  if (!scriptPromise) scriptPromise = new Promise((resolve,reject) => {
    const script = document.createElement('script');
    script.src = new URL('./vendor/tesseract.min.js',import.meta.url).href;
    const fail = () => { clearTimeout(timer); scriptPromise = null; script.remove(); reject(new Error('ocrFailed')); };
    const timer = setTimeout(fail,30000);
    script.onload = () => { clearTimeout(timer); resolve(); }; script.onerror = fail;
    document.head.append(script);
  });
  return scriptPromise;
}
function ocrUI(busy) {
  recognizing = busy;
  $('ocr-progress').hidden = !busy; $('ocr-button').disabled = busy || !file; $('dropzone').disabled = busy;
  $('file-input').disabled = busy;
}
async function ocrSources(input) {
  const image = typeof createImageBitmap === 'function' ? await createImageBitmap(input) : await new Promise((resolve, reject) => {
    const url = URL.createObjectURL(input); const element = new Image();
    element.onload = () => { URL.revokeObjectURL(url); resolve(element); };
    element.onerror = () => { URL.revokeObjectURL(url); reject(new Error('imageDecode')); };
    element.src = url;
  });
  try {
    const width = image.width || image.naturalWidth; const height = image.height || image.naturalHeight;
    const variants = [];
    const makeVariant = async (sx, sy, sw, sh, scale = 2.4, threshold = 150) => {
      const output = document.createElement('canvas');
      output.width = Math.max(1, Math.min(3000, Math.round(sw * scale))); output.height = Math.max(1, Math.min(1800, Math.round(sh * scale)));
      const context = output.getContext('2d', {willReadFrequently:true});
      context.drawImage(image, sx, sy, sw, sh, 0, 0, output.width, output.height);
      const pixels = context.getImageData(0, 0, output.width, output.height);
      const gray = new Uint8Array(output.width * output.height);
      for (let i = 0; i < gray.length; i++) gray[i] = Math.round(pixels.data[i * 4] * .299 + pixels.data[i * 4 + 1] * .587 + pixels.data[i * 4 + 2] * .114);
      for (let y = 0; y < output.height; y++) for (let x = 0; x < output.width; x++) {
        const index = y * output.width + x; const value = gray[index] > threshold ? 0 : 255;
        pixels.data[index * 4] = value; pixels.data[index * 4 + 1] = value; pixels.data[index * 4 + 2] = value; pixels.data[index * 4 + 3] = 255;
      }
      context.putImageData(pixels, 0, 0);
      return new Promise((resolve, reject) => output.toBlob(blob => blob ? resolve(blob) : reject(new Error('imageEncode')), 'image/png'));
    };
    // Whole-image OCR remains the fallback. The focused variants cover cards where the ID is small, grey, or placed in a right-hand panel.
    variants.push(await makeVariant(0, 0, width, height, Math.min(2, 2200 / Math.max(width, height))));
    variants.push(await makeVariant(Math.round(width * .25), Math.round(height * .18), Math.round(width * .7), Math.round(height * .65), 2.4));
    variants.push(await makeVariant(0, Math.round(height * .25), width, Math.round(height * .55), 2.4));
    // Small profile cards often have a grey SteamID on the bottom line. Keep this crop narrow
    // and run several thresholds so the digits survive both dark and light backgrounds.
    const idX = Math.round(width * .16); const idY = Math.round(height * .43);
    const idW = Math.max(1, Math.round(width * .82)); const idH = Math.max(1, Math.round(height * .5));
    variants.push(await makeVariant(idX, idY, idW, idH, 4, 90));
    variants.push(await makeVariant(idX, idY, idW, idH, 4, 130));
    variants.push(await makeVariant(idX, idY, idW, idH, 4, 175));
    return [input, ...variants];
  } finally { image.close?.(); }
}
async function recognize() {
  if (!file || recognizing) return;
  const run = ++ocrRun; ocrUI(true); setError('checker-error',''); $('ocr-candidates').replaceChildren(); $('ocr-meter').value = 0; $('ocr-status').textContent = t('ocrLoading');
  const controller = new AbortController(); ocrController = controller;
  const isCurrent = () => run === ocrRun;
  try {
    await loadOCR(); if (!isCurrent()) return;
    const text = await recognizeText(globalThis.Tesseract,await ocrSources(file),{
      workerPath:new URL('./vendor/worker.min.js',import.meta.url).href,
      corePath:new URL('./vendor/core/',import.meta.url).href,
      langPath:new URL('./vendor/lang',import.meta.url).href,
      workerBlobURL:false, cacheMethod:'none',
      logger:message => { if (isCurrent()) { $('ocr-status').textContent = `${t(message.status === 'recognizing text' ? 'ocrRunning' : 'ocrLoading')} ${Math.round((message.progress || 0)*100)}%`; $('ocr-meter').value = message.progress || 0; } }
    },controller.signal);
    if (!isCurrent()) return;
    const ids = extractSteamIds(text);
    if (!ids.length) setError('checker-error',t('ocrNoId'));
    else if (ids.length === 1) { $('steamid').value = ids[0]; await check(ids[0]); }
    else {
      $('ocr-candidates').append(el('p',{class:'hint',text:t('chooseId')}));
      for (const steamid of ids) {
        const button = el('button',{type:'button',text:steamid});
        button.addEventListener('click',() => { $('steamid').value = steamid; check(steamid); });
        $('ocr-candidates').append(button);
      }
    }
  } catch { if (isCurrent()) setError('checker-error',t('ocrFailed')); }
  finally {
    if (ocrController === controller) ocrController = null;
    if (isCurrent()) ocrUI(false);
  }
}
init(); read(); renderTracker();
$('tracker-api').value = trackerApiUrl();
$('tracker-api').addEventListener('change', event => { setTrackerApiUrl(event.target.value); trackerState = emptyTrackerState(); renderTracker(); });
$('refresh-tracker').addEventListener('click', refreshTrackerState);
$('rustplus-pair').addEventListener('click', requestPairing);
$('tracker-api-save').addEventListener('click', () => { setTrackerApiUrl($('tracker-api').value); refreshTrackerState(); });
$('sidebar-account-login').addEventListener('click', () => {
  const url = accountLoginUrl();
  if (url) window.location.assign(url);
  else flash('Сначала укажи Rust+ backend endpoint');
});
refreshAccount();
refreshRustPlusServers();
$('check-form').addEventListener('submit',event => { event.preventDefault(); check($('steamid').value); });
$('add-form').addEventListener('submit',event => {
  event.preventDefault(); const id = steamIdFromInput($('add-id').value);
  if (!id) { setError('checker-error',t('invalidId')); return; }
  setError('checker-error',''); addPlayer(id); $('add-id').value = '';
});
$('dropzone').addEventListener('click',() => $('file-input').click());
$('file-input').addEventListener('change',() => selectFile($('file-input').files[0]));
for (const name of ['dragenter','dragover']) $('dropzone').addEventListener(name,event => { event.preventDefault(); if (!recognizing) $('dropzone').classList.add('drag'); });
for (const name of ['dragleave','drop']) $('dropzone').addEventListener(name,event => { event.preventDefault(); $('dropzone').classList.remove('drag'); });
$('dropzone').addEventListener('drop',event => { if (!recognizing) selectFile(event.dataTransfer.files[0]); });
$('ocr-button').addEventListener('click',recognize);
$('ocr-cancel').addEventListener('click',() => { ++ocrRun; ocrController?.abort(); ocrController = null; ocrUI(false); });
$('export-tracker').addEventListener('click',() => {
  const data = {version:1, exportedAt:new Date().toISOString(),players};
  const url = URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
  const link = el('a',{href:url,download:'rust-util-tracker.json'}); link.click(); setTimeout(() => URL.revokeObjectURL(url),1000);
});
$('import-tracker').addEventListener('click',() => $('import-file').click());
$('import-file').addEventListener('change',async () => {
  try {
    // 1000 игроков: 2000 символов заметки + 128 символов ника, включая JSON-экранирование.
    const uploaded = $('import-file').files[0]; if (!uploaded || uploaded.size > 16*1024*1024) throw new Error('invalidImport');
    const data = JSON.parse(await uploaded.text()); if (data.version !== 1) throw new Error('invalidImport');
    const imported = normalizePlayers(data.players); const newPlayers = imported.filter(player => !players.some(existing => existing.steamid === player.steamid));
    if (players.length + newPlayers.length > 1000) throw new Error('invalidImport');
    players.push(...newPlayers); const saved = persist(); if (!saved) players = players.filter(player => !newPlayers.includes(player)); renderTracker(); if (saved) flash(t('importSuccess',{n:newPlayers.length}));
  } catch { flash(t('invalidImport')); }
  finally { $('import-file').value = ''; }
});
document.querySelectorAll('[data-filter]').forEach(button => button.addEventListener('click',() => {
  filter = button.dataset.filter;
  document.querySelectorAll('[data-filter]').forEach(item => item.setAttribute('aria-pressed',String(item === button)));
  renderTracker();
}));
document.addEventListener('settingschange',() => { renderResult(); renderTracker(); });
window.addEventListener('storage',event => { if (event.key === TRACKER_KEY || event.key === null) { read(); renderTracker(); } });
window.addEventListener('pagehide',() => { if (previewUrl) URL.revokeObjectURL(previewUrl); ocrController?.abort(); });
