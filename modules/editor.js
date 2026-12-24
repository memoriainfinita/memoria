import { getPref, setPref } from './persist.js';

const area     = document.getElementById('editor-area');
const textarea = document.getElementById('note-content');
const preview  = document.getElementById('preview');
const buttons  = [...document.querySelectorAll('#view-mode button')];
const narrow   = window.matchMedia('(max-width: 768px)');

let _mode = 'preview';

export const getContent = () => textarea.value;
export const getMode = () => _mode;

export function setContent(text) {
  textarea.value = text;
  textarea.setSelectionRange(0, 0);
  textarea.scrollTop = 0;
  preview.scrollTop = 0;
}

// 'edit' | 'split' | 'preview' | 'media' (visor, sin editor) | 'empty'
export function setMode(mode) {
  if (mode === 'split' && narrow.matches) mode = 'edit';
  _mode = mode;
  area.dataset.mode = mode;
  for (const b of buttons) b.setAttribute('aria-pressed', String(b.dataset.mode === mode));
  if (mode === 'split') syncScroll();
}

// Al abrir una nota se ve dibujada, salvo que se esté trabajando con la vista dividida
export const defaultMode = () => getPref('split') === 'true' ? 'split' : 'preview';

export function chooseMode(mode) {
  setPref('split', mode === 'split');
  setMode(mode);
  if (mode !== 'preview') textarea.focus();
}

export const toggleMode = () => chooseMode(_mode === 'edit' ? 'preview' : 'edit');

export function syncScroll() {
  if (_mode !== 'split') return;
  const range = textarea.scrollHeight - textarea.clientHeight;
  const ratio = range > 0 ? textarea.scrollTop / range : 0;
  preview.scrollTop = ratio * (preview.scrollHeight - preview.clientHeight);
}
textarea.addEventListener('scroll', syncScroll);

const plain = (s) => s.replace(/[*_`~[\]#>|\\-]/g, '').replace(/\s+/g, ' ').trim();

export function jumpToLine(target) {
  if (_mode === 'preview') chooseMode('edit');
  else textarea.focus();
  const wanted = plain(target.split('\n')[0]);
  if (!wanted) return;
  const lines = textarea.value.split('\n');
  let idx = lines.findIndex(l => plain(l) === wanted);
  if (idx < 0) idx = lines.findIndex(l => plain(l).includes(wanted));
  if (idx < 0) return;
  const pos = lines.slice(0, idx).reduce((sum, l) => sum + l.length + 1, 0);
  textarea.setSelectionRange(pos, pos);
  textarea.scrollTop = Math.max(0, textarea.scrollHeight * (idx / lines.length) - textarea.clientHeight / 3);
}
