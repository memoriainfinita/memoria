const menu = document.createElement('div');
menu.id = 'context-menu';
menu.setAttribute('role', 'menu');
menu.hidden = true;
document.body.appendChild(menu);

let _resolve = null;
let _opener = null;

function _close(value) {
  if (menu.hidden) return;
  menu.hidden = true;
  if (menu.contains(document.activeElement) || document.activeElement === document.body) _opener?.focus();
  const resolve = _resolve;
  _resolve = null;
  resolve?.(value);
}

document.addEventListener('mousedown', (e) => { if (!menu.contains(e.target)) _close(null); });
window.addEventListener('blur', () => _close(null));
menu.addEventListener('keydown', (e) => {
  e.stopPropagation();
  const items = [...menu.children];
  const i = items.indexOf(document.activeElement);
  const go = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: -1 }[e.key];
  if (go !== undefined) { e.preventDefault(); items.at(go % items.length).focus(); }
  else if (e.key === 'Escape' || e.key === 'Tab') { e.preventDefault(); _close(null); }
});

export function showContextMenu(x, y, items) {
  _close(null);
  _opener = document.activeElement;
  menu.replaceChildren(...items.map(({ label, value }) => {
    const btn = document.createElement('button');
    btn.setAttribute('role', 'menuitem');
    btn.textContent = label;
    btn.onclick = () => _close(value);
    return btn;
  }));
  menu.hidden = false;
  menu.style.left = menu.style.top = '0px';
  const { width, height } = menu.getBoundingClientRect();
  menu.style.left = Math.max(4, Math.min(x, innerWidth - width - 4)) + 'px';
  menu.style.top  = Math.max(4, Math.min(y, innerHeight - height - 4)) + 'px';
  menu.firstChild.focus();
  return new Promise(r => { _resolve = r; });
}
