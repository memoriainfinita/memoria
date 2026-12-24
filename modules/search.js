import { t } from './i18n.js';
import { dirname } from './paths.js';

export function searchFull(query, index) {
  const q = query.toLowerCase();
  const inName = [], inContent = [];
  for (const e of index) {
    if (e.name.toLowerCase().includes(q)) inName.push(e);
    else if (e.content.toLowerCase().includes(q)) inContent.push(e);
  }
  return [...inName, ...inContent];
}

export function renderResults(results, container, { label, activePath, onOpen }) {
  container.removeAttribute('role');
  if (!results.length) {
    const li = document.createElement('li');
    li.className = 'no-results';
    li.textContent = t('noResults');
    container.replaceChildren(li);
    return;
  }
  container.replaceChildren(...results.map(({ path, name }) => {
    const li = document.createElement('li');
    const btn = document.createElement('button');
    btn.className = 'row file-item' + (path === activePath ? ' active' : '');
    btn.dataset.path = path;
    btn.title = path;
    const nameEl = document.createElement('span');
    nameEl.className = 'file-name';
    nameEl.textContent = label(name);
    const dirEl = document.createElement('span');
    dirEl.className = 'file-dir';
    dirEl.textContent = dirname(path);
    btn.append(nameEl, dirEl);
    btn.onclick = () => onOpen(path);
    li.appendChild(btn);
    return li;
  }));
}
