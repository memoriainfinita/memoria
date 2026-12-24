import { t } from './i18n.js';

export function renderTabs(container, tabs, active, { onSwitch, onClose, onMenu }) {
  const hadFocus = container.contains(document.activeElement);
  const repeated = new Set(tabs.map(x => x.name).filter((n, i, all) => all.indexOf(n) !== i));
  container.replaceChildren(...tabs.map((tab, i) => {
    const el = document.createElement('div');
    el.className = 'tab' + (tab === active ? ' active' : '') + (tab.dirty ? ' dirty' : '');
    el.setAttribute('role', 'tab');
    el.setAttribute('aria-selected', String(tab === active));
    el.tabIndex = tab === active ? 0 : -1;
    el.title = tab.path;
    el.onclick = () => onSwitch(tab);
    el.oncontextmenu = (e) => { e.preventDefault(); onMenu(tab, e.clientX, e.clientY); };
    el.onauxclick = (e) => { if (e.button === 1) onClose(tab); };
    el.onkeydown = (e) => {
      const go = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: -1 }[e.key];
      if (go !== undefined) { e.preventDefault(); onSwitch(tabs.at(go % tabs.length)); }
      else if (e.key === 'Delete') onClose(tab);
      else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSwitch(tab); }
    };

    const name = document.createElement('span');
    name.className = 'tab-name';
    name.textContent = repeated.has(tab.name) ? tab.path : tab.name;
    if (tab.dirty) el.setAttribute('aria-label', name.textContent + ', ' + t('unsaved'));

    const close = document.createElement('span');
    close.className = 'close-btn';
    close.textContent = '×';
    close.title = t('close');
    close.setAttribute('aria-hidden', 'true');   // con teclado, Supr cierra la pestaña
    close.onclick = (e) => { e.stopPropagation(); onClose(tab); };

    el.append(name, close);
    return el;
  }));
  if (hadFocus) container.querySelector('.tab.active')?.focus();
  container.querySelector('.tab.active')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}
