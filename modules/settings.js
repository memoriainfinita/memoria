// Panel de ajustes: apariencia, idioma, guardado automático y atajos.
import { t, getLang, setLang } from './i18n.js';
import { getPref, setPref, getJson } from './persist.js';
import { showAlert } from './modal.js';

const $ = (id) => document.getElementById(id);
const panel = $('settings-panel');
const button = $('settings-btn');

// --- Tema ---
const DEFAULT_BG = '#1e1e1e';
const DEFAULT_ACCENT = '#569cd6';
const isHex = (s) => /^#[0-9a-f]{6}$/i.test(s);

const toRgb = (hex) => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
const toHex = (rgb) => '#' + rgb.map(v => Math.round(v).toString(16).padStart(2, '0')).join('');
function luminance(hex) {
  const [r, g, b] = toRgb(hex).map(v => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export function contrast(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}
const shade = (hex, k) => toHex(toRgb(hex).map(v => v * k));
const inkFor = (bg) => contrast(bg, '#ffffff') >= contrast(bg, '#000000') ? '#ffffff' : '#000000';

// Acerca `color` a `ink` hasta que contrasta con `bg`
function readable(color, bg, ink, min) {
  const c = toRgb(color), i = toRgb(ink);
  for (let k = 0; k <= 1; k += 0.05) {
    const mixed = toHex(c.map((v, n) => v + (i[n] - v) * k));
    if (contrast(mixed, bg) >= min) return mixed;
  }
  return ink;
}

function applyTheme(bg, accent) {
  const ink = inkFor(bg);
  const dark = ink === '#ffffff';
  const mix = (k) => toHex(toRgb(bg).map((v, n) => v * k + toRgb(ink)[n] * (1 - k)));
  const set = (name, value) => document.documentElement.style.setProperty(name, value);
  const hover = mix(0.92);   // el fondo menos favorable sobre el que va texto
  set('--bg', bg);
  set('--ink', ink);
  // Fondo del código: el más parecido al elegido en el que se lee el tono más flojo del tema de highlight.js
  set('--bg-code', dark ? readable(shade(bg, 0.65), '#8b949e', '#000000', 4.5) : readable(shade(bg, 0.96), '#d73a49', '#ffffff', 4.4));
  set('--accent', accent);
  set('--on-accent', inkFor(accent));
  set('--accent-text', readable(accent, hover, ink, 4.5));
  set('--text', readable(mix(0.16), hover, ink, 7));
  set('--text-dim', readable(mix(0.4), hover, ink, 4.5));
  set('--text-mute', readable(mix(0.52), hover, ink, 4.5));
  set('--danger', readable('#e05252', hover, ink, 4.5));
  document.documentElement.style.colorScheme = dark ? 'dark' : 'light';
  $('hljs-dark').disabled = !dark;
  $('hljs-light').disabled = dark;
}

// --- Fuente ---
function applyFont(value, custom) {
  const link = $('font-custom-link');
  if (custom) {
    const name = value.replace(/["'\\;{}]/g, '');
    // La fuente instalada con ese nombre tiene prioridad en el CSS solo si no hay otra igual descargada
    link.href = 'https://fonts.googleapis.com/css2?family=' + encodeURIComponent(name) + ':wght@400;700&display=swap';
    document.body.style.fontFamily = `"${name}", system-ui, sans-serif`;
  } else {
    link.removeAttribute('href');
    document.body.style.fontFamily = value;
  }
}

function initAppearance(onChange) {
  const bgEl = $('setting-bg'), accentEl = $('setting-accent');
  bgEl.value = isHex(getPref('theme-bg', '')) ? getPref('theme-bg') : DEFAULT_BG;
  accentEl.value = isHex(getPref('theme-accent', '')) ? getPref('theme-accent') : DEFAULT_ACCENT;
  applyTheme(bgEl.value, accentEl.value);
  bgEl.oninput = accentEl.oninput = () => {
    applyTheme(bgEl.value, accentEl.value);
    setPref('theme-bg', bgEl.value);
    setPref('theme-accent', accentEl.value);
  };

  const sizeEl = $('setting-fontsize');
  const applySize = (size) => {
    sizeEl.value = size;
    $('setting-fontsize-label').textContent = sizeEl.value + 'px';
    document.documentElement.style.fontSize = sizeEl.value + 'px';
  };
  applySize(parseInt(getPref('font-size'), 10) || 16);
  sizeEl.oninput = () => { applySize(sizeEl.value); setPref('font-size', sizeEl.value); };

  const presetEl = $('setting-font-preset'), customEl = $('setting-font-custom');
  presetEl.value = getPref('font-preset', "'Consolas', 'Menlo', monospace");
  if (presetEl.selectedIndex < 0) presetEl.selectedIndex = 0;
  customEl.value = getPref('font-custom', '');
  customEl.hidden = presetEl.value !== 'custom';
  const refreshFont = () => {
    const custom = presetEl.value === 'custom';
    if (!custom) applyFont(presetEl.value, false);
    else if (customEl.value.trim()) applyFont(customEl.value.trim(), true);
  };
  refreshFont();
  presetEl.onchange = () => {
    customEl.hidden = presetEl.value !== 'custom';
    setPref('font-preset', presetEl.value);
    refreshFont();
    if (!customEl.hidden) customEl.focus();
  };
  customEl.onchange = () => { setPref('font-custom', customEl.value.trim()); refreshFont(); };

  const extEl = $('show-extensions-toggle');
  extEl.checked = getPref('show-extensions') === 'true';
  extEl.onchange = () => { setPref('show-extensions', extEl.checked); onChange(); };

  const langEl = $('setting-lang');
  langEl.value = getLang();
  langEl.onchange = () => { setLang(langEl.value); onChange(); };
}

// --- Guardado automático ---
let _timer = null;
function initAutosave(onTick) {
  const toggle = $('autosave-toggle'), interval = $('autosave-interval');
  const seconds = () => Math.min(300, Math.max(5, parseInt(getPref('autosave-interval'), 10) || 30));
  const refresh = () => {
    clearInterval(_timer);
    toggle.checked = getPref('autosave') === 'true';
    interval.value = seconds();
    if (toggle.checked) _timer = setInterval(onTick, seconds() * 1000);
  };
  toggle.onchange = () => { setPref('autosave', toggle.checked); refresh(); };
  interval.onchange = () => { setPref('autosave-interval', interval.value); refresh(); };
  refresh();
}

// --- Atajos ---
const KB_DEFAULTS = {
  save: 'ctrl+s', search: 'ctrl+f', closeTab: 'alt+w', toggleSidebar: 'ctrl+b', newFile: 'alt+n', toggleEditor: 'ctrl+e',
};
const KB_NAMES = {
  save: 'kbSave', search: 'kbSearch', closeTab: 'kbClose', toggleSidebar: 'kbSidebar', newFile: 'kbNew', toggleEditor: 'kbToggle',
};
// El navegador no los cede a la página
const RESERVED = new Set(['ctrl+w', 'ctrl+n', 'ctrl+t', 'ctrl+shift+w', 'ctrl+shift+n', 'ctrl+shift+t', 'ctrl+tab', 'ctrl+shift+tab', 'alt+f4', 'ctrl+f4']);

const kb = { ...KB_DEFAULTS };
for (const [action, combo] of Object.entries(getJson('keybindings', {}))) {
  if (action in kb && typeof combo === 'string' && !RESERVED.has(combo)) kb[action] = combo;
}

function comboOf(e) {
  // Con Alt, macOS escribe otro carácter («∑» por W): se mira la tecla física
  const key = e.altKey && /^(Key|Digit)/.test(e.code) ? e.code.replace(/^(Key|Digit)/, '') : e.key;
  const parts = [];
  if (e.ctrlKey || e.metaKey) parts.push('ctrl');
  if (e.altKey) parts.push('alt');
  if (e.shiftKey) parts.push('shift');
  if (!['Control', 'Alt', 'Shift', 'Meta', 'AltGraph', 'Dead'].includes(key)) parts.push(key.toLowerCase());
  return parts.join('+');
}

export const actionOf = (e) => {
  const combo = comboOf(e);
  return Object.keys(kb).find(action => kb[action] === combo) || null;
};

const comboLabel = (combo) => combo.split('+').map(p => p.length > 1 ? p[0].toUpperCase() + p.slice(1) : p.toUpperCase()).join('+');

function initShortcuts() {
  for (const input of document.querySelectorAll('.key-input')) {
    const { action } = input.dataset;
    const show = () => { input.value = comboLabel(kb[action]); input.placeholder = ''; };
    show();
    input.onfocus = () => { input.value = ''; input.placeholder = t('pressKey'); };
    input.onblur = show;
    input.onkeydown = (e) => {
      if (e.key === 'Tab') return;
      e.preventDefault();
      e.stopPropagation();
      if (e.key === 'Escape') { input.blur(); return; }
      const combo = comboOf(e);
      if (!/^(ctrl|alt)\+(shift\+)?(?!shift$|alt$).+$/.test(combo)) return;
      const other = Object.keys(kb).find(a => a !== action && kb[a] === combo);
      input.blur();
      if (RESERVED.has(combo)) { showAlert(t('kbReserved', { combo: comboLabel(combo) })); return; }
      if (other) { showAlert(t('kbTaken', { combo: comboLabel(combo), action: t(KB_NAMES[other]) })); return; }
      kb[action] = combo;
      setPref('keybindings', JSON.stringify(kb));
      show();
    };
  }
}

// --- Panel ---
function togglePanel(open) {
  panel.hidden = !open;
  button.setAttribute('aria-expanded', String(open));
  if (open) $('setting-lang').focus();
  else if (panel.contains(document.activeElement) || document.activeElement === document.body) button.focus();
}
button.onclick = () => togglePanel(panel.hidden);
$('close-settings').onclick = () => togglePanel(false);
panel.addEventListener('keydown', (e) => { if (e.key === 'Escape') togglePanel(false); });

export function initSettings({ onChange, onAutosave }) {
  initAppearance(onChange);
  initAutosave(onAutosave);
  initShortcuts();
}
