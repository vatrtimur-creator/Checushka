/* Тема применяется до отрисовки; ошибки хранилища покажет основной модуль. */
try {
  const settings = JSON.parse(localStorage.getItem('rust-util:settings:v1') || '{}');
  document.documentElement.dataset.theme = settings.theme === 'light' ? 'light' : 'dark';
  document.documentElement.dataset.font = ['small', 'medium', 'large'].includes(settings.font) ? settings.font : 'medium';
} catch { /* Браузер может запретить localStorage. */ }
try {
  const palette = new URLSearchParams(location.search).get('palette');
  document.documentElement.dataset.palette = palette === 'coast' ? 'coast' : 'slate';
} catch { document.documentElement.dataset.palette = 'slate'; }
try {
  const palette = new URLSearchParams(location.search).get('palette');
  document.documentElement.dataset.palette = ['coast', 'wine'].includes(palette) ? palette : 'slate';
} catch { document.documentElement.dataset.palette = 'slate'; }
try {
  const palette = new URLSearchParams(location.search).get('palette');
  document.documentElement.dataset.palette = ['coast', 'wine', 'violet', 'ocean', 'cabernet'].includes(palette) ? palette : 'slate';
} catch { document.documentElement.dataset.palette = 'slate'; }
try {
  const palette = new URLSearchParams(location.search).get('palette');
  document.documentElement.dataset.palette = ['coast', 'wine', 'violet', 'ocean', 'cabernet', 'clay'].includes(palette) ? palette : 'slate';
} catch { document.documentElement.dataset.palette = 'slate'; }
