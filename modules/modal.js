import { t } from './i18n.js';

const dialog   = document.getElementById('modal');
const msgEl    = document.getElementById('modal-message');
const inputEl  = document.getElementById('modal-input');
const selectEl = document.getElementById('modal-select');
const okEl     = document.getElementById('modal-ok');
const altEl    = document.getElementById('modal-alt');
const cancelEl = document.getElementById('modal-cancel');

let _resolve = null;
let _last = Promise.resolve();

// Uno cada vez: el siguiente espera a que se cierre el anterior
function _open(options) {
  const result = _last.then(() => _show(options));
  _last = result.catch(() => {});
  return result;
}

function _show({ msg, input = null, options = null, ok = t('accept'), alt = null, cancel = true, danger = false }) {
  msgEl.textContent = msg;
  inputEl.hidden = input === null;
  inputEl.value = input ?? '';
  selectEl.hidden = !options;
  selectEl.replaceChildren(...(options || []).map(o => new Option(o.label, o.value)));
  okEl.textContent = ok;
  okEl.classList.toggle('danger', danger);
  altEl.textContent = alt || '';
  altEl.hidden = !alt;
  cancelEl.textContent = t('cancel');
  cancelEl.hidden = !cancel;
  dialog.showModal();
  if (input !== null) {
    inputEl.focus();
    const dot = input.lastIndexOf('.');   // al renombrar, la extensión queda sin seleccionar
    inputEl.setSelectionRange(0, dot > 0 ? dot : input.length);
  } else if (options) selectEl.focus();
  else (danger ? cancelEl : okEl).focus();
  return new Promise(r => { _resolve = r; });
}

function _close(value) {
  const resolve = _resolve;
  _resolve = null;
  dialog.close();
  resolve?.(value);
}

const accept = () => _close(!inputEl.hidden ? inputEl.value : !selectEl.hidden ? selectEl.value : 'ok');
okEl.onclick = accept;
altEl.onclick = () => _close('alt');
cancelEl.onclick = () => _close(null);
dialog.addEventListener('cancel', (e) => { e.preventDefault(); _close(null); });
dialog.addEventListener('mousedown', (e) => { if (e.target === dialog) _close(null); });
for (const el of [inputEl, selectEl]) {
  el.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); accept(); }
  });
}

export const isModalOpen = () => dialog.open;
export const showAlert   = (msg) => _open({ msg, cancel: false });
export const showConfirm = async (msg, options = {}) => (await _open({ msg, ...options })) === 'ok';
export const showPrompt  = (msg, value = '') => _open({ msg, input: value });
export const showSelect  = (msg, options, ok) => _open({ msg, options, ok });
export const showChoice  = (msg, options) => _open({ msg, ...options });   // 'ok', 'alt' o null
