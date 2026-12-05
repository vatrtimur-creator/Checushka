import { init, t, el, setError, flash, settings } from './common.js';

const KEY = 'rust-util:decay-timers:v1';
const $ = id => document.getElementById(id);
let timers = [];
let tick;

function read() {
  try {
    const value = JSON.parse(localStorage.getItem(KEY) || '[]');
    timers = Array.isArray(value) ? value.filter(item => item && typeof item.id === 'string' && typeof item.name === 'string' && Number.isFinite(item.endAt)).slice(0, 100) : [];
  } catch { timers = []; setError('storage-error', t('storageError')); }
}
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(timers)); }
  catch { setError('storage-error', t('storageError')); }
}
function duration(value) {
  const seconds = Math.max(0, Math.ceil((value - Date.now()) / 1000));
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const secs = seconds % 60;
  return [hours ? `${hours}${t('timerHourShort')}` : '', `${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}`].filter(Boolean).join(' ');
}
function render() {
  const list = $('decay-list'); list.replaceChildren();
  $('decay-count').textContent = String(timers.length);
  if (!timers.length) { list.append(el('div', {class:'empty'}, [el('div', {class:'empty-mark', text:'[ — ]'}), el('h3', {text:t('noTimers')}), el('p', {text:t('noTimersHelp')})])); return; }
  for (const timer of [...timers].sort((a,b) => a.endAt - b.endAt)) {
    const expired = timer.endAt <= Date.now();
    const card = el('article', {class:`decay-card${expired ? ' is-expired' : ''}`});
    const head = el('div', {class:'decay-card-head'}, [el('div', {}, [el('h3', {text:timer.name}), el('p', {class:'hint', text:new Date(timer.endAt).toLocaleString(settings.language === 'ru' ? 'ru-RU' : 'en-US')})]), el('span', {class:'decay-countdown mono', text:expired ? t('expired') : duration(timer.endAt)})]);
    const actions = el('div', {class:'toolbar'});
    const add = el('button', {type:'button', text:t('addFifteen')}); add.disabled = expired; add.addEventListener('click', () => { timer.endAt += 15 * 60 * 1000; save(); render(); });
    const remove = el('button', {type:'button', class:'danger', text:t('removeTimer')}); remove.addEventListener('click', () => { timers = timers.filter(item => item.id !== timer.id); save(); render(); });
    actions.append(add, remove); card.append(head, actions); list.append(card);
  }
}
function addTimer(event) {
  event.preventDefault();
  const name = $('decay-name').value.trim();
  const hours = Number($('decay-hours').value);
  const minutes = Number($('decay-minutes').value);
  if (!name || !Number.isInteger(hours) || hours < 0 || hours > 8760 || !Number.isInteger(minutes) || minutes < 0 || minutes > 59 || hours * 60 + minutes < 1) { setError('decay-error', t('invalidTimer')); return; }
  timers.push({id:crypto.randomUUID(), name:name.slice(0, 80), endAt:Date.now() + (hours * 60 + minutes) * 60 * 1000});
  timers = timers.slice(-100); save(); $('decay-form').reset(); $('decay-hours').value = '1'; $('decay-minutes').value = '0'; setError('decay-error',''); render(); flash(t('timerAdded'));
}
init(); read(); render(); $('decay-form').addEventListener('submit', addTimer); tick = setInterval(render, 1000); window.addEventListener('pagehide', () => clearInterval(tick));
