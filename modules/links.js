// Markdown -> DOM. El HTML de una nota puede venir de cualquiera: pasa siempre por DOMPurify.
import { Marked } from '../vendor/marked.esm.js';
import DOMPurify from '../vendor/purify.es.js';
import { hasScheme, parseHref, parseWiki, slug, stripFrontmatter } from './paths.js';
import { mediaKind } from './fileSystem.js';

const escapeHtml = (s) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

const marked = new Marked({
  gfm: true,
  extensions: [{
    name: 'wiki',
    level: 'inline',
    start: (src) => { const i = src.search(/!?\[\[/); return i < 0 ? undefined : i; },
    tokenizer(src) {
      const m = /^(!?)\[\[([^[\]\n]+)\]\]/.exec(src);
      return m ? { type: 'wiki', raw: m[0], embed: !!m[1], inner: m[2] } : undefined;
    },
    renderer: (token) => `<a data-wiki="${escapeHtml(token.inner)}"${token.embed ? ' data-embed="1"' : ''}></a>`,
  }],
});

const REMOTE = /^(https?:|data:|blob:|\/\/)/i;

// Una ruta local no se pide a la red: se aparta en data-local y la app la lee de la carpeta
DOMPurify.addHook('afterSanitizeAttributes', (node) => {
  for (const attr of ['src', 'poster']) {
    const value = node.getAttribute?.(attr);
    if (value && !REMOTE.test(value)) {
      node.removeAttribute(attr);
      if (attr === 'src') node.setAttribute('data-local', value);
    }
  }
  node.removeAttribute?.('srcset');
});

const PURIFY = {
  USE_PROFILES: { html: true },
  FORBID_TAGS: ['style', 'form', 'button', 'select', 'textarea', 'dialog'],
  SANITIZE_NAMED_PROPS: true,   // que un id de la nota no tape uno de la app
  RETURN_DOM_FRAGMENT: true,
};

export function renderMarkdown(md, container, { resolve, onMedia }) {
  const frag = DOMPurify.sanitize(marked.parse(stripFrontmatter(md)), PURIFY);

  for (const a of frag.querySelectorAll('a[data-wiki]')) {
    const { target, heading, alias } = parseWiki(a.dataset.wiki);
    const path = resolve(target);
    if (a.dataset.embed && path && mediaKind(path)) {
      const el = document.createElement({ image: 'img', audio: 'audio', video: 'video' }[mediaKind(path)] || 'a');
      if (el.tagName !== 'A') {
        if (el.tagName !== 'IMG') el.controls = true;
        else {
          el.alt = target;
          if (/^\d+$/.test(alias)) el.width = Number(alias);
        }
        el.dataset.local = encodeURIComponent(target);
        a.replaceWith(el);
        continue;
      }
    }
    a.className = 'wiki-link' + (path ? '' : ' broken');
    a.textContent = alias || target + (heading ? (target ? ' › ' : '') + heading : '');
    a.dataset.target = target;
    a.dataset.heading = heading;
    a.href = '#';
  }

  for (const a of frag.querySelectorAll('a[href]:not([data-wiki])')) {
    const href = a.getAttribute('href');
    if (hasScheme(href)) { a.target = '_blank'; a.rel = 'noopener noreferrer'; continue; }
    const { target, heading } = parseHref(href);
    a.dataset.target = target;
    a.dataset.heading = heading;
    if (!resolve(target)) a.classList.add('broken');
  }

  for (const el of frag.querySelectorAll('[data-local]')) {
    const path = resolve(parseHref(el.dataset.local).target);
    if (path) onMedia(path).then(url => { if (url) el.src = url; });
  }

  for (const code of frag.querySelectorAll('pre > code[class*="language-"]')) {
    const lang = /language-(\S+)/.exec(code.className)[1];
    if (hljs.getLanguage(lang)) code.innerHTML = hljs.highlight(code.textContent, { language: lang }).value;
  }

  container.replaceChildren(frag);
}

export function findHeading(container, text) {
  const wanted = slug(text);
  return [...container.querySelectorAll('h1,h2,h3,h4,h5,h6')].find(h => slug(h.textContent) === wanted) || null;
}

export const findBacklinks = (path, index, resolve) =>
  index.filter(e => e.path !== path && e.links.some(l => resolve(l, e.path) === path)).map(e => e.path);
