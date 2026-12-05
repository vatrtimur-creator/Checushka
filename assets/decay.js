import { init, t, settings, fmt } from './common.js';
import { DECAY_MATERIALS, calculateDecay } from './decay-data.js';

const $ = id => document.getElementById(id);
const materialSelect = $('decay-material');
const hpInput = $('decay-hp');
const scaleInput = $('decay-scale');

function selectedMaterial() { return DECAY_MATERIALS.find(item => item.id === materialSelect.value) || DECAY_MATERIALS[2]; }
function formatDuration(hours) {
  if (hours <= 0) return t('destroyedNow');
  const total = Math.ceil(hours * 3600);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const parts = [];
  if (h) parts.push(`${h} ${t('hoursShort')}`);
  if (m || h) parts.push(`${String(m).padStart(2, '0')} ${t('minutesShort')}`);
  parts.push(`${String(s).padStart(2, '0')} ${t('secondsShort')}`);
  return parts.join(' ');
}
function formatFull(hours) { return hours % 1 === 0 ? `${hours} ${t('hoursShort')}` : formatDuration(hours); }
function renderOptions() {
  const lang = settings.language === 'en' ? 1 : 0;
  const current = materialSelect.value || 'stone';
  materialSelect.replaceChildren(...DECAY_MATERIALS.map(item => new Option(`${item.label[lang]} — ${item.maxHp} HP`, item.id)));
  materialSelect.value = DECAY_MATERIALS.some(item => item.id === current) ? current : 'stone';
}
function render() {
  const material = selectedMaterial();
  const hp = Number(hpInput.value);
  const scale = Number(scaleInput.value);
  $('decay-max-hp').textContent = `${fmt(material.maxHp, 0)} HP`;
  $('decay-full-time').textContent = Number.isFinite(scale) && scale > 0 ? formatFull(material.fullHours / scale) : '—';
  if (!Number.isFinite(hp) || hp < 0 || hp > material.maxHp || !Number.isFinite(scale) || scale <= 0) {
    $('decay-time').textContent = '—'; $('decay-rate').textContent = '—'; $('decay-destroyed-at').textContent = '—';
    hpInput.setCustomValidity(hp > material.maxHp ? t('hpTooHigh', {max: material.maxHp}) : '');
    scaleInput.setCustomValidity(scale <= 0 || !Number.isFinite(scale) ? t('scaleInvalid') : '');
    return;
  }
  hpInput.setCustomValidity(''); scaleInput.setCustomValidity('');
  const result = calculateDecay(material, hp, scale);
  $('decay-time').textContent = formatDuration(result.hours);
  $('decay-rate').textContent = `${fmt(result.damagePerHour)} HP/${t('hoursShort')}`;
  $('decay-destroyed-at').textContent = result.hours <= 0 ? t('destroyedNow') : new Date(Date.now() + result.hours * 3600000).toLocaleString(settings.language === 'ru' ? 'ru-RU' : 'en-US');
}
function remember() { try { localStorage.setItem('rust-util:decay-calculator:v1', JSON.stringify({material:materialSelect.value, hp:hpInput.value, scale:scaleInput.value})); } catch {} }
function restore() { try { const saved = JSON.parse(localStorage.getItem('rust-util:decay-calculator:v1') || '{}'); if (saved.material) materialSelect.value = saved.material; if (saved.hp !== undefined) hpInput.value = saved.hp; if (saved.scale !== undefined) scaleInput.value = saved.scale; } catch {} }
function onChange() { render(); remember(); }

init();
renderOptions();
restore();
materialSelect.addEventListener('change', onChange);
hpInput.addEventListener('input', onChange);
scaleInput.addEventListener('input', onChange);
document.addEventListener('settingschange', () => { renderOptions(); render(); });
render();
