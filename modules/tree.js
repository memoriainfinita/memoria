// Árbol de archivos, con el patrón de teclado «tree» de ARIA: flechas, Inicio, Fin, Intro, F2 y Supr.
import { sameKey } from './paths.js';

const DRAG_TYPE = 'application/x-memoria-path';
let _typed = '';
let _typedTimer = null;

export function renderTree(root, container, view, cb) {
  const focused = container.contains(document.activeElement) ? document.activeElement.dataset.path : null;
  container.setAttribute('role', 'tree');

  const rootRow = document.createElement('div');
  rootRow.className = 'root-drop-zone';
  const slash = Object.assign(document.createElement('span'), { className: 'root-slash', textContent: '/ ' });
  const name  = Object.assign(document.createElement('span'), { className: 'root-name', textContent: root.name });
  rootRow.append(slash, name);
  rootRow.oncontextmenu = (e) => { e.preventDefault(); cb.onMenu(root, e.clientX, e.clientY); };
  _dropTarget(rootRow, root, cb);

  const rootItem = document.createElement('li');
  rootItem.setAttribute('role', 'none');
  rootItem.appendChild(rootRow);
  container.replaceChildren(rootItem, ...root.children.map(n => _item(n, view, cb)));

  const rows = _rows(container);
  const at = (path) => path && rows.find(r => r.dataset.path === path);
  const target = at(focused) || at(view.focus) || rows.find(r => r.classList.contains('active')) || rows[0];
  if (target) target.tabIndex = 0;
  if (target && focused) target.focus();
  container.onkeydown = (e) => _onKey(e, container, cb);
  container.onfocusin = (e) => { if (e.target.dataset.path !== undefined) _setCurrent(container, e.target); };
}

function _item(node, view, cb) {
  const li = document.createElement('li');
  li.setAttribute('role', 'none');
  const row = document.createElement('div');
  row.setAttribute('role', 'treeitem');
  row.tabIndex = -1;
  row.dataset.path = node.path;
  row.title = node.name;
  row._node = node;
  row.draggable = true;
  row.ondragstart = (e) => { e.stopPropagation(); e.dataTransfer.setData(DRAG_TYPE, node.path); e.dataTransfer.effectAllowed = 'move'; };
  row.oncontextmenu = (e) => { e.preventDefault(); row.focus(); cb.onMenu(node, e.clientX, e.clientY); };
  const label = document.createElement('span');
  label.className = 'file-name';
  label.textContent = node.kind === 'dir' ? node.name : view.label(node.name);
  row.appendChild(label);
  li.appendChild(row);

  if (node.kind === 'dir') {
    const open = view.expanded.has(node.path);
    row.className = 'row dir-item' + (node.unreadable ? ' file-unsupported' : '');
    row.setAttribute('aria-expanded', String(open));
    row.onclick = () => cb.onToggle(node.path);
    _dropTarget(row, node, cb);
    if (open) {
      const ul = document.createElement('ul');
      ul.setAttribute('role', 'group');
      ul.append(...node.children.map(n => _item(n, view, cb)));
      li.appendChild(ul);
    }
  } else {
    row.className = 'row file-item' + (node.type === 'binary' ? ' file-unsupported' : '');
    row.onclick = () => cb.onOpen(node);
    _markActive(row, view.activePath);
  }
  return li;
}

function _dropTarget(el, node, cb) {
  const accepts = (e) => e.dataTransfer.types.includes(DRAG_TYPE);
  el.addEventListener('dragover', (e) => {
    if (!accepts(e)) return;
    e.preventDefault();
    el.classList.add('drag-over');
  });
  el.addEventListener('dragleave', () => el.classList.remove('drag-over'));
  el.addEventListener('drop', (e) => {
    el.classList.remove('drag-over');
    if (!accepts(e)) return;
    e.preventDefault();
    cb.onDrop(e.dataTransfer.getData(DRAG_TYPE), node);
  });
}

const _rows = (container) => [...container.querySelectorAll('[role="treeitem"]')];

function _setCurrent(container, row) {
  for (const r of _rows(container)) r.tabIndex = r === row ? 0 : -1;
}

function _onKey(e, container, cb) {
  const row = e.target;
  const node = row._node;
  if (!node || e.ctrlKey || e.metaKey || e.altKey) return;
  const rows = _rows(container);
  const i = rows.indexOf(row);
  const isDir = node.kind === 'dir';
  const open = row.getAttribute('aria-expanded') === 'true';
  const focus = (r) => r?.focus();
  const actions = {
    ArrowDown: () => focus(rows[i + 1]),
    ArrowUp:   () => focus(rows[i - 1]),
    Home:      () => focus(rows[0]),
    End:       () => focus(rows.at(-1)),
    ArrowRight: () => { if (isDir) open ? focus(rows[i + 1]) : cb.onToggle(node.path); },
    ArrowLeft:  () => {
      if (isDir && open) cb.onToggle(node.path);
      else focus(rows.find(r => node.path.startsWith(r.dataset.path + '/')
        && !node.path.slice(r.dataset.path.length + 1).includes('/')));
    },
    Enter:  () => row.click(),
    ' ':    () => row.click(),
    F2:     () => cb.onRename(node),
    Delete: () => cb.onDelete(node),
  };
  if (actions[e.key]) { e.preventDefault(); actions[e.key](); return; }
  if (e.key.length === 1) {   // escribir el principio del nombre salta a él
    clearTimeout(_typedTimer);
    _typedTimer = setTimeout(() => { _typed = ''; }, 600);
    _typed += sameKey(e.key);
    const from = _typed.length === 1 ? i + 1 : i;
    focus([...rows.slice(from), ...rows.slice(0, from)].find(r => sameKey(r._node.name).startsWith(_typed)));
  }
}

function _markActive(row, path) {
  const active = row.dataset.path === path;
  const md = /\.md$/i.test(row.dataset.path);
  row.classList.toggle('active', active && md);
  row.classList.toggle('active-other', active && !md);
  row.setAttribute('aria-selected', String(active));
}

export function setActiveFile(container, path) {
  for (const row of container.querySelectorAll('.file-item')) _markActive(row, path);
}
