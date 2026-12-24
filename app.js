import {
  UserError, buildTree, buildIndex, indexEntry, walk, findNode, writeFile, createFile, createDir, deleteEntry,
  duplicateFile, moveEntry, mediaKind, resolveFile,
} from './modules/fileSystem.js';
import { dirname, basename, join, isInside, isMarkdown, isValidName, displayName, makeResolver } from './modules/paths.js';
import { decode, encode, eolOf } from './modules/text.js';
import { renderTree, setActiveFile } from './modules/tree.js';
import { renderTabs } from './modules/tabs.js';
import { searchFull, renderResults } from './modules/search.js';
import { renderMarkdown, findBacklinks, findHeading } from './modules/links.js';
import { chooseMode, defaultMode, getContent, getMode, jumpToLine, setContent, setMode, syncScroll, toggleMode } from './modules/editor.js';
import { isModalOpen, showAlert, showChoice, showConfirm, showPrompt, showSelect } from './modules/modal.js';
import { showContextMenu } from './modules/contextmenu.js';
import { dbGet, dbSet, getJson, getPref, setPref } from './modules/persist.js';
import { actionOf, initSettings } from './modules/settings.js';
import { applyLang, t } from './modules/i18n.js';

// Todo se identifica por su ruta desde la carpeta abierta: puede haber dos archivos con el mismo nombre.
// Pestaña: { path, name, handle, type: 'text'|'media', dirty, content, saved, meta, lastModified, size, conflict, url }
const state = {
  dirHandle: null,
  tree: null,
  index: [],
  resolve: () => null,
  tabs: [],
  active: null,
  expanded: new Set(),
  focusPath: null,
};

const $ = (id) => document.getElementById(id);
const treeEl      = $('tree');
const tabBarEl    = $('tab-bar');
const noteContent = $('note-content');
const previewEl   = $('preview');
const statusEl    = $('backlinks');
const searchEl    = $('search');
const saveBtn     = $('save-btn');
const sidebarEl   = $('sidebar');
const openFolderBtn = $('open-folder');

// --- Errores y orden de las operaciones ---

function describe(e) {
  if (e instanceof UserError) return t(e.key, e.vars);
  if (e.name === 'NotAllowedError' || e.name === 'NoModificationAllowedError') return t('errPermission');
  if (e.name === 'NotFoundError') return t('errNotFound');
  return t('errGeneric', { msg: e.message });
}

// Lo que toca el disco va en fila: guardar y mover a la vez puede perder uno de los dos
let _queue = Promise.resolve();
function enqueue(fn) {
  const result = _queue.then(fn);
  _queue = result.catch(() => {});
  return result;
}

async function attempt(fn) {
  try {
    return await fn();
  } catch (e) {
    if (e.name !== 'AbortError') await showAlert(describe(e));
    return undefined;
  }
}

let _toastTimer = null;
function notify(text) {
  const el = $('toast');
  el.textContent = text;
  el.classList.add('visible');
  clearTimeout(_toastTimer);
  _toastTimer = setTimeout(() => el.classList.remove('visible'), 6000);
}

// --- Barra lateral ---

const isNarrow = window.matchMedia('(max-width: 768px)');
let _sidebarVisible = getPref('sidebar-visible') !== 'false';

function setSidebar(visible) {
  _sidebarVisible = visible;
  sidebarEl.hidden = $('sidebar-resize').hidden = !visible;
  $('sidebar-toggle').setAttribute('aria-expanded', String(visible));
  setPref('sidebar-visible', visible);
}
$('sidebar-toggle').onclick = () => setSidebar(!_sidebarVisible);

const resizer = $('sidebar-resize');
function setSidebarWidth(px) {
  const width = Math.round(Math.max(150, Math.min(500, px)));
  sidebarEl.style.width = width + 'px';
  resizer.setAttribute('aria-valuenow', String(width));
  setPref('sidebar-width', width);
}
resizer.onpointerdown = (e) => {
  resizer.setPointerCapture(e.pointerId);
  resizer.classList.add('active');
  const left = sidebarEl.getBoundingClientRect().left;
  resizer.onpointermove = (ev) => setSidebarWidth(ev.clientX - left);
};
resizer.onpointerup = resizer.onpointercancel = () => {
  resizer.onpointermove = null;
  resizer.classList.remove('active');
};
resizer.onkeydown = (e) => {
  const step = { ArrowLeft: -20, ArrowRight: 20 }[e.key];
  if (step) { e.preventDefault(); setSidebarWidth(sidebarEl.offsetWidth + step); }
};

const label = (name) => getPref('show-extensions') === 'true' ? name : name.replace(/(?<=.)\.\w+$/, '');

function renderSidebar() {
  if (!state.tree) return;
  const activePath = state.active?.path ?? null;
  const query = searchEl.value.trim();
  if (query) {
    renderResults(searchFull(query, state.index), treeEl, { label, activePath, onOpen: (path) => openPath(path) });
    return;
  }
  renderTree(state.tree, treeEl, { label, activePath, expanded: state.expanded, focus: state.focusPath }, {
    onOpen:   (node) => openPath(node.path),
    onToggle: (path) => {
      if (!state.expanded.delete(path)) state.expanded.add(path);
      renderSidebar();
    },
    onMenu:   nodeMenu,
    onRename: renameNode,
    onDelete: deleteNode,
    onDrop:   (path, target) => {
      const node = findNode(state.tree, path);
      if (node) moveNode(node, target);
    },
  });
}

searchEl.oninput = renderSidebar;
searchEl.onkeydown = (e) => {
  if (e.key === 'Escape' && searchEl.value) { searchEl.value = ''; renderSidebar(); }
  if (e.key === 'ArrowDown') { e.preventDefault(); treeEl.querySelector('.row')?.focus(); }
};

// --- Carpeta ---

const dirtyTabs = () => state.tabs.filter(tab => tab.dirty);

openFolderBtn.onclick = async () => {
  if (state.tabs.length) {
    const n = dirtyTabs().length;
    if (!await showConfirm(n ? t('ctxOpenDirty', { n }) : t('ctxOpenOther'), { danger: n > 0 })) return;
  }
  await attempt(async () => {
    const handle = await window.showDirectoryPicker({ mode: 'readwrite' });
    openFolderBtn.disabled = true;
    openFolderBtn.textContent = t('loading');
    try {
      await enqueue(async () => {
        const tree = await buildTree(handle);   // antes de cerrar nada: si falla, todo sigue como estaba
        closeTabs(state.tabs);
        state.dirHandle = handle;
        state.expanded.clear();
        state.index = [];
        searchEl.value = '';
        await loadTree(tree);
      });
      await dbSet('dirHandle', handle);
      saveSession();
    } finally {
      openFolderBtn.disabled = false;
      openFolderBtn.textContent = t('openFolder');
    }
  });
};

async function loadTree(tree) {
  const { index, failed } = await buildIndex(tree, state.index);
  state.tree = tree;
  state.index = index;
  state.resolve = makeResolver([...walk(tree)].filter(n => n.kind === 'file').map(n => n.path));
  mediaUrls.clear();
  $('reconnect-bar').hidden = true;
  $('new-file-btn').disabled = false;
  $('welcome').hidden = true;
  renderSidebar();
  if (failed) notify(t('skipped', { n: failed }));
}

const refreshTree = async () => loadTree(await buildTree(state.dirHandle));

// --- Sesión ---

function saveSession() {
  setPref('persist-tabs', JSON.stringify(state.tabs.map(tab => tab.path)));
  setPref('persist-active-tab', state.tabs.indexOf(state.active));
}

async function restoreSession() {
  const handle = await dbGet('dirHandle').catch(() => null);
  if (!handle) return;
  const load = () => attempt(async () => {
    const saved = getJson('persist-tabs', []);
    const active = parseInt(getPref('persist-active-tab', '0'), 10);
    state.dirHandle = handle;
    await enqueue(refreshTree);
    let current = null;
    for (const [i, name] of (Array.isArray(saved) ? saved : []).entries()) {
      const path = state.resolve(String(name));   // las sesiones antiguas guardaban el nombre, no la ruta
      const tab = path && await loadTab(path).catch(() => null);
      if (tab && (i === active || !current)) current = tab;
    }
    if (current) switchTab(current);
  });
  if (await handle.queryPermission({ mode: 'readwrite' }) === 'granted') { await load(); return; }
  $('reconnect-name').textContent = handle.name;
  $('reconnect-bar').hidden = false;
  $('reconnect-btn').onclick = async () => {
    if (await handle.requestPermission({ mode: 'readwrite' }) === 'granted') await load();
  };
}

// --- Abrir archivos ---

const updateDirty = (tab) => { tab.dirty = tab.type === 'text' && tab.content !== tab.saved; };

async function readInto(tab, file) {
  const { text, ...meta } = decode(await file.arrayBuffer());
  Object.assign(tab, {
    content: text, saved: text, meta, lastModified: file.lastModified, size: file.size, conflict: false, dirty: false,
  });
}

const _loading = new Map();   // dos clics seguidos no abren dos pestañas
function loadTab(path) {
  const open = state.tabs.find(tab => tab.path === path);
  if (open) return Promise.resolve(open);
  if (!_loading.has(path)) {
    _loading.set(path, (async () => {
      const node = findNode(state.tree, path);
      if (!node) throw new UserError('noteMissing', { name: path });
      if (node.type === 'binary') throw new UserError('cannotOpen', { name: node.name });
      const file = await node.handle.getFile();
      const tab = { path, name: displayName(node.name), handle: node.handle, dirty: false };
      if (node.type === 'media') Object.assign(tab, { type: 'media', url: URL.createObjectURL(file) });
      else { tab.type = 'text'; await readInto(tab, file); }
      state.tabs.push(tab);
      return tab;
    })().finally(() => _loading.delete(path)));
  }
  return _loading.get(path);
}

const openPath = (path, heading = '') => attempt(async () => {
  switchTab(await loadTab(path));
  if (isNarrow.matches) setSidebar(false);
  goToHeading(heading);
});

async function openTarget(target, heading) {
  const path = state.resolve(target, state.active.path);
  if (!path) await showAlert(t('noteMissing', { name: target }));
  else if (path === state.active.path) goToHeading(heading);
  else await openPath(path, heading);
}

function goToHeading(heading) {
  if (!heading || heading.startsWith('^')) return;   // «#^bloque» no se busca
  if (getMode() === 'edit') setMode('preview');
  const el = findHeading(previewEl, heading);
  if (el) el.scrollIntoView({ block: 'start' });
  else notify(t('noHeading', { name: heading }));
}

// --- Pestañas ---

function switchTab(tab) {
  clearTimeout(_renderTimer);
  state.active = tab;
  state.focusPath = tab?.path ?? null;
  mediaUrls.clear();
  if (!tab) setMode('empty');
  else if (tab.type === 'media') setMode('media');
  else setMode(defaultMode());
  setContent(tab?.type === 'text' ? tab.content : '');
  let hiddenInTree = false;
  if (tab) {
    for (let dir = dirname(tab.path); dir; dir = dirname(dir)) {
      if (!state.expanded.has(dir)) hiddenInTree = true;
      state.expanded.add(dir);
    }
  }
  renderNote();
  renderTabBar();
  if (hiddenInTree) renderSidebar();
  setActiveFile(treeEl, tab?.path);
}

function renderTabBar() {
  renderTabs(tabBarEl, state.tabs, state.active, { onSwitch: switchTab, onClose: requestClose, onMenu: tabMenu });
  const tab = state.active;
  saveBtn.disabled = !tab?.dirty;
  saveBtn.classList.toggle('dirty', !!tab?.dirty);
  document.title = (tab ? (tab.dirty ? '• ' : '') + tab.name + ' · ' : '') + 'Memoria';
  if (state.dirHandle) saveSession();
}

function closeTabs(list) {
  const gone = new Set(list);
  if (!gone.size) return;
  for (const tab of gone) if (tab.url) URL.revokeObjectURL(tab.url);
  const at = Math.max(0, state.tabs.indexOf(state.active));
  const next = state.tabs.slice(at).find(tab => !gone.has(tab)) || state.tabs.slice(0, at).findLast(tab => !gone.has(tab));
  state.tabs = state.tabs.filter(tab => !gone.has(tab));
  if (gone.has(state.active)) switchTab(next || null);
  else renderTabBar();
}

async function requestClose(...list) {
  const dirty = list.filter(tab => tab.dirty);
  const msg = list.length === 1 ? t('closeDirty', { name: list[0].name }) : t('closeManyDirty', { n: dirty.length });
  if (dirty.length && !await showConfirm(msg, { ok: t('close'), danger: true })) return;
  closeTabs(list);
}

async function tabMenu(tab, x, y) {
  const i = state.tabs.indexOf(tab);
  const lists = {
    close: [tab], others: state.tabs.filter(other => other !== tab), left: state.tabs.slice(0, i), right: state.tabs.slice(i + 1),
  };
  const items = [['close', 'closeThis'], ['others', 'closeOthers'], ['left', 'closeLeft'], ['right', 'closeRight']]
    .filter(([value]) => lists[value].length).map(([value, key]) => ({ value, label: t(key) }));
  const choice = await showContextMenu(x, y, items);
  if (choice) await requestClose(...lists[choice]);
}

// --- Dibujar la nota ---

const EXT_LANG = {
  js: 'javascript', mjs: 'javascript', cjs: 'javascript', jsx: 'javascript', ts: 'typescript', tsx: 'typescript',
  py: 'python', sh: 'bash', bash: 'bash', ps1: 'powershell', bat: 'dos', rb: 'ruby', php: 'php', java: 'java',
  c: 'c', h: 'c', cpp: 'cpp', cc: 'cpp', go: 'go', rs: 'rust', swift: 'swift', kt: 'kotlin', sql: 'sql',
  json: 'json', yaml: 'yaml', yml: 'yaml', toml: 'ini', ini: 'ini', xml: 'xml', css: 'css', scss: 'scss', html: 'xml', htm: 'xml',
};
const MAX_HIGHLIGHT = 300_000;

function renderCode(content, name) {
  const lang = EXT_LANG[name.split('.').pop().toLowerCase()];
  const pre = document.createElement('pre');
  const code = document.createElement('code');
  if (lang && content.length < MAX_HIGHLIGHT) code.innerHTML = hljs.highlight(content, { language: lang }).value;
  else code.textContent = content;
  pre.appendChild(code);
  previewEl.replaceChildren(pre);
}

// Imágenes de la carpeta que usa la nota a la vista
const mediaUrls = {
  map: new Map(),
  clear() {
    for (const p of this.map.values()) p.then(url => url && URL.revokeObjectURL(url));
    this.map.clear();
  },
  get(path) {
    if (!this.map.has(path)) {
      const node = findNode(state.tree, path);
      this.map.set(path, node ? node.handle.getFile().then(f => URL.createObjectURL(f)).catch(() => null) : Promise.resolve(null));
    }
    return this.map.get(path);
  },
};

function renderMedia(tab) {
  const kind = mediaKind(tab.path);
  const el = document.createElement({ image: 'img', audio: 'audio', video: 'video', pdf: 'iframe' }[kind]);
  if (kind === 'audio' || kind === 'video') el.controls = true;
  if (kind === 'image') el.alt = tab.name;
  else el.title = tab.name;
  el.src = tab.url;
  el.className = 'media-el media-' + kind;
  const wrap = document.createElement('div');
  wrap.className = 'media-view';
  wrap.appendChild(el);
  previewEl.replaceChildren(wrap);
}

function renderNote() {
  const tab = state.active;
  if (!tab) previewEl.replaceChildren();
  else if (tab.type === 'media') renderMedia(tab);
  else if (isMarkdown(tab.path)) {
    renderMarkdown(tab.content, previewEl, {
      resolve: (target) => state.resolve(target, tab.path),
      onMedia: (path) => mediaUrls.get(path),
    });
  } else renderCode(tab.content, basename(tab.path));
  syncScroll();
  renderStatus();
}

previewEl.onclick = (e) => {
  const a = e.target.closest('a');
  if (!a || a.target === '_blank') return;
  e.preventDefault();   // un enlace de la nota nunca saca de la app
  if (a.dataset.target !== undefined) openTarget(a.dataset.target, a.dataset.heading);
};
previewEl.ondblclick = (e) => {
  if (state.active?.type === 'text' && !e.target.closest('a')) jumpToLine(e.target.innerText || '');
};

// --- Barra de estado: a la izquierda quién enlaza con la nota, a la derecha datos del archivo ---

function caret() {
  const upto = noteContent.value.slice(0, noteContent.selectionStart || 0);
  return upto.split('\n').length + ':' + (upto.length - upto.lastIndexOf('\n'));
}

const span = (className, textContent = '') => Object.assign(document.createElement('span'), { className, textContent });

function renderStatus() {
  const tab = state.active;
  if (tab?.type !== 'text') { statusEl.replaceChildren(); return; }
  const md = isMarkdown(tab.path);
  const left = span('status-links');
  const refs = md ? findBacklinks(tab.path, state.index, state.resolve) : [];
  if (refs.length) {
    left.append(span('status-badge', t('backlinks')), ...refs.map(path => {
      const btn = Object.assign(document.createElement('button'), { textContent: displayName(basename(path)), title: path });
      btn.onclick = () => openPath(path);
      return btn;
    }));
  }
  const name = basename(tab.path);
  const eol = { '\r\n': 'crlf', '\n': 'lf', '\r': 'cr' }[eolOf(tab.meta.raw)];
  const right = span('status-info');
  right.append(
    span('status-seg', md ? 'markdown' : name.includes('.') ? name.split('.').pop().toLowerCase() : t('text')),
    span('status-seg', tab.meta.encoding), span('status-seg', eol), span('status-seg status-pos', caret()));
  statusEl.replaceChildren(left, right);
}

function updateCaret() {
  const seg = statusEl.querySelector('.status-pos');
  if (seg) seg.textContent = caret();
}
for (const ev of ['keyup', 'click', 'select']) noteContent.addEventListener(ev, updateCaret);

// --- Escribir ---

let _renderTimer = null;
noteContent.oninput = () => {
  const tab = state.active;
  if (tab?.type !== 'text') return;
  const before = tab.dirty;
  tab.content = getContent();
  updateDirty(tab);
  if (tab.dirty !== before) renderTabBar();
  updateCaret();
  clearTimeout(_renderTimer);
  if (getMode() === 'split') _renderTimer = setTimeout(renderNote, 120);
};

function changeMode(action) {
  if (state.active?.type !== 'text') return;
  clearTimeout(_renderTimer);
  renderNote();
  action();
}
for (const b of document.querySelectorAll('#view-mode button')) {
  b.onclick = () => changeMode(() => chooseMode(b.dataset.mode));
}

// --- Guardar ---

// Devuelve si se ha escrito. Con `auto` nunca pregunta: deja la pestaña en espera y avisa una vez
async function saveTab(tab, auto) {
  if (!tab.dirty || !state.tabs.includes(tab) || (auto && tab.conflict)) return false;
  const hold = () => {
    tab.conflict = true;
    notify(t('autosaveHeld', { name: tab.name }));
    return false;
  };

  let file = null;
  try {
    file = await tab.handle.getFile();
  } catch (e) {
    if (e.name !== 'NotFoundError') throw e;
  }
  if (!file) {
    if (auto) return hold();
    if (!await showConfirm(t('saveGone', { name: tab.name }), { ok: t('save') })) return false;
    let dir = state.dirHandle;
    for (const part of dirname(tab.path).split('/').filter(Boolean)) dir = await dir.getDirectoryHandle(part, { create: true });
    tab.handle = await dir.getFileHandle(basename(tab.path), { create: true });
  } else if (file.lastModified !== tab.lastModified || file.size !== tab.size) {
    const disk = decode(await file.arrayBuffer());
    if (disk.raw !== tab.meta.raw) {
      if (auto) return hold();
      const choice = await showChoice(t('saveConflict', { name: tab.name }), { ok: t('overwrite'), alt: t('reload'), danger: true });
      if (choice === 'alt') { await readInto(tab, file); refreshTab(tab); }
      if (choice !== 'ok') return false;
    }
  }

  const text = tab.content;
  let data = encode(text, tab.meta);
  if (!data) {
    if (auto) return hold();
    if (!await showConfirm(t('saveUtf8', { name: tab.name, enc: tab.meta.encoding }), { ok: t('save') })) return false;
    tab.meta.encoding = 'utf-8';
    data = encode(text, tab.meta);
  }
  await writeFile(tab.handle, data);
  const written = await tab.handle.getFile();
  tab.meta.raw = decode(data).raw;
  tab.saved = text;   // lo que se haya escrito mientras tanto sigue pendiente
  tab.lastModified = written.lastModified;
  tab.size = written.size;
  tab.conflict = false;
  updateDirty(tab);
  const entry = indexEntry(tab.path, basename(tab.path), text, written);
  const i = state.index.findIndex(e => e.path === tab.path);
  if (i >= 0) state.index[i] = entry; else state.index.push(entry);
  return true;
}

function refreshTab(tab) {
  if (tab === state.active) {
    setContent(tab.content);
    renderNote();
  }
  renderTabBar();
}

const save = () => attempt(async () => {
  const tab = state.active;
  if (tab?.type !== 'text') return;
  if (await enqueue(() => saveTab(tab, false))) $('announce').textContent = t('saved', { name: tab.name });
  renderTabBar();
  renderStatus();
});
saveBtn.onclick = save;

async function autosave() {
  if (isModalOpen()) return;
  for (const tab of dirtyTabs()) {
    try {
      if (await enqueue(() => saveTab(tab, true))) renderTabBar();
    } catch (e) {
      notify(tab.name + ': ' + describe(e));
    }
  }
}

window.addEventListener('beforeunload', (e) => { if (dirtyTabs().length) e.preventDefault(); });

// --- Cambios hechos por otros programas ---

async function checkOutside() {
  for (const tab of [...state.tabs]) {
    if (tab.type !== 'text') continue;
    let file;
    try { file = await tab.handle.getFile(); } catch { continue; }
    if (file.lastModified === tab.lastModified && file.size === tab.size) continue;
    const disk = decode(await file.arrayBuffer());
    if (disk.raw === tab.meta.raw) { tab.lastModified = file.lastModified; tab.size = file.size; continue; }
    if (tab.dirty) {
      if (tab.asked === file.lastModified) continue;   // ya ha dicho que no a este cambio
      tab.asked = file.lastModified;
      if (!await showConfirm(t('changedOutside', { name: tab.name }), { ok: t('reload'), danger: true })) continue;
    }
    if (!state.tabs.includes(tab)) continue;
    await readInto(tab, file);
    const entry = state.index.find(e => e.path === tab.path);
    if (entry) Object.assign(entry, indexEntry(tab.path, basename(tab.path), tab.content, file));
    refreshTab(tab);
  }
}
let _checking = false;
window.addEventListener('focus', () => {
  if (_checking || isModalOpen()) return;
  _checking = true;
  attempt(() => enqueue(checkOutside)).finally(() => { _checking = false; });
});

// --- Operaciones con archivos y carpetas ---

const countFiles = (node) => [...walk(node)].filter(n => n.kind === 'file').length;
const tabsUnder = (path) => state.tabs.filter(tab => isInside(tab.path, path));

async function askName(msg, value = '') {
  const name = (await showPrompt(msg, value))?.trim().normalize('NFC');
  if (!name || name === value) return null;
  if (!isValidName(name)) throw new UserError('errName');
  return name;
}

const newFile = (dir) => attempt(async () => {
  const name = await askName(t('askFile'));
  if (!name) return;
  const path = await enqueue(async () => {
    const created = await createFile(dir.handle, name);
    state.expanded.add(dir.path);
    await refreshTree();
    return join(dir.path, created);
  });
  await openPath(path);
  if (state.active?.path === path && state.active.type === 'text') chooseMode(getMode() === 'split' ? 'split' : 'edit');
});

const newDir = (dir) => attempt(async () => {
  const name = await askName(t('askDir'));
  if (!name) return;
  await enqueue(async () => {
    await createDir(dir.handle, name);
    state.expanded.add(dir.path);
    state.focusPath = join(dir.path, name);
    await refreshTree();
  });
});

const duplicateNode = (node) => attempt(() => enqueue(async () => {
  const name = await duplicateFile(node, t('copySuffix'));
  state.focusPath = join(dirname(node.path), name);
  await refreshTree();
}));

const deleteNode = (node) => attempt(async () => {
  const dirty = tabsUnder(node.path).some(tab => tab.dirty);
  const msg = node.kind === 'dir' ? t('askDeleteDir', { name: node.name, n: countFiles(node) })
    : t(dirty ? 'askDeleteDirty' : 'askDelete', { name: node.name });
  if (!await showConfirm(msg, { ok: t('del'), danger: true })) return;
  await enqueue(async () => {
    try {
      await deleteEntry(node.parent, node.name);
      closeTabs(tabsUnder(node.path));
    } finally {
      await refreshTree();
    }
  });
});

// Enlaces que llegan a algo dentro de `path`: [nota que enlaza, destino]
function linksInto(path) {
  const pairs = [];
  for (const { path: ref, links } of state.index) {
    for (const link of links) {
      const target = state.resolve(link, ref);
      if (target && isInside(target, path)) pairs.push([ref, link, target]);
    }
  }
  return pairs;
}

// Mover y renombrar son lo mismo. Las pestañas abiertas siguen a su archivo, con sus cambios sin guardar.
// Devuelve los nombres de las notas cuyos enlaces han dejado de llegar
async function relocate(node, dir, name) {
  const from = node.path;
  const to = join(dir.path, name);
  const moved = (path) => isInside(path, from) ? to + path.slice(from.length) : path;
  const links = linksInto(from);
  try {
    await moveEntry(node, dir.handle, name);
  } catch (e) {
    await refreshTree();
    throw e;
  }
  state.expanded = new Set([...state.expanded, dir.path].map(moved));
  for (const tab of tabsUnder(from)) {
    tab.path = moved(tab.path);
    tab.name = displayName(basename(tab.path));
    tab.handle = (await resolveFile(state.dirHandle, tab.path)).handle;
    tab.lastModified = 0;   // al guardar se compara el contenido, por si el disco ya había cambiado antes
    if (tab.type === 'media') {
      URL.revokeObjectURL(tab.url);
      tab.url = URL.createObjectURL(await tab.handle.getFile());
    }
  }
  state.focusPath = to;
  await refreshTree();
  renderNote();
  renderTabBar();
  return new Set(links
    .filter(([ref, link, target]) => state.resolve(link, moved(ref)) !== moved(target))
    .map(([ref]) => displayName(basename(moved(ref)))));
}

async function relocateAndReport(node, dir, name) {
  const broken = await enqueue(() => relocate(node, dir, name));
  if (!broken.size) return;
  const list = [...broken].slice(0, 8).join(', ') + (broken.size > 8 ? '…' : '');
  await showAlert(t('brokenLinks', { n: broken.size, list }));
}

const renameNode = (node) => attempt(async () => {
  let name = await askName(t('askRename', { name: node.name }), node.name);
  if (!name) return;
  if (node.kind === 'file' && isMarkdown(node.name) && !name.includes('.')) name += '.md';
  if (name !== node.name) await relocateAndReport(node, findNode(state.tree, dirname(node.path)), name);
});

const moveNode = (node, dir, ask = true) => attempt(async () => {
  if (dirname(node.path) === dir.path) return;
  if (isInside(dir.path, node.path)) throw new UserError('errInside');
  if (ask && !await showConfirm(t('askMove', { name: node.name, dir: dir.path || t('root') }), { ok: t('move') })) return;
  await relocateAndReport(node, dir, node.name);
});

async function chooseTarget(node) {
  const dirs = [...walk(state.tree)].filter(n => n.kind === 'dir' && n.path !== dirname(node.path) && !isInside(n.path, node.path));
  if (!dirs.length) { notify(t('noTarget')); return; }
  const path = await showSelect(t('askMoveTo', { name: node.name }), dirs.map(d => ({ value: d.path, label: d.path || t('root') })), t('move'));
  if (path !== null) await moveNode(node, findNode(state.tree, path), false);
}

async function nodeMenu(node, x, y) {
  const isRoot = node === state.tree;
  const actions = {
    ...(node.kind === 'dir' && { addFile: newFile, addDir: newDir }),
    ...(!isRoot && { rename: renameNode, moveTo: chooseTarget }),
    ...(node.kind === 'file' && { duplicate: duplicateNode }),
    ...(!isRoot && { del: deleteNode }),
  };
  const choice = await showContextMenu(x, y, Object.keys(actions).map(key => ({ value: key, label: t(key) })));
  if (choice) await actions[choice](node);
}

$('new-file-btn').onclick = () => { if (state.tree) newFile(state.tree); };

// --- Atajos ---

const ACTIONS = {
  save,
  search: () => { setSidebar(true); searchEl.focus(); searchEl.select(); },
  closeTab: () => { if (state.active) requestClose(state.active); },
  toggleSidebar: () => setSidebar(!_sidebarVisible),
  newFile: () => $('new-file-btn').click(),
  toggleEditor: () => changeMode(toggleMode),
};
document.addEventListener('keydown', (e) => {
  if (isModalOpen()) return;
  const action = actionOf(e);
  if (!action) return;
  e.preventDefault();
  if (!e.repeat) ACTIONS[action]();
});

// --- Inicio ---

const supported = 'showDirectoryPicker' in window;
const showWelcome = () => {
  $('welcome').textContent = t(supported ? 'welcome' : isSecureContext ? 'unsupported' : 'insecure');
};

applyLang();
showWelcome();
openFolderBtn.disabled = !supported;
setMode('empty');
setSidebarWidth(parseInt(getPref('sidebar-width'), 10) || 252);
setSidebar(_sidebarVisible);
initSettings({
  onChange: () => { showWelcome(); renderSidebar(); renderTabBar(); renderStatus(); },
  onAutosave: autosave,
});
if (supported) attempt(restoreSession).then(() => { if (!state.tree) setSidebar(true); });   // el botón de abrir está ahí
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
