// Rutas y enlaces entre notas. Sin DOM ni disco: se prueba con node.
// Una ruta es relativa a la carpeta abierta y usa «/»: «diario/lunes.md».

export const dirname  = (p) => p.includes('/') ? p.slice(0, p.lastIndexOf('/')) : '';
export const basename = (p) => p.slice(p.lastIndexOf('/') + 1);
export const join     = (dir, name) => dir ? dir + '/' + name : name;
export const isMarkdown  = (name) => /\.md$/i.test(name);
export const displayName = (name) => name.replace(/\.md$/i, '');
export const isInside = (path, dir) => path === dir || path.startsWith(dir + '/');

// Windows y macOS no distinguen mayúsculas en los nombres
export const sameKey = (s) => s.normalize('NFC').toLowerCase();

export function splitExt(name) {
  const dot = name.lastIndexOf('.');
  return dot > 0 ? [name.slice(0, dot), name.slice(dot)] : [name, ''];
}

export function isValidName(name) {
  return !!name && name.length <= 255
    && !/[\\/:*?"<>|\u0000-\u001f]/.test(name)
    && !/[. ]$/.test(name)
    && !/^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(name);
}

// Resuelve «.» y «..». null si la ruta sale de la carpeta abierta
export function normalizePath(path) {
  const out = [];
  for (const part of path.split('/')) {
    if (!part || part === '.') continue;
    if (part === '..') { if (!out.length) return null; out.pop(); }
    else out.push(part);
  }
  return out.join('/');
}

// Devuelve resolve(destino, desde) -> ruta existente o null.
// Orden: junto a la nota, desde la raíz, y si no, la menos profunda que termine igual (como Obsidian)
export function makeResolver(paths) {
  const exact = new Set(paths);
  const byPath = new Map();
  const byBase = new Map();
  for (const p of paths) {
    byPath.set(sameKey(p), p);
    const base = sameKey(basename(p));
    if (!byBase.has(base)) byBase.set(base, []);
    byBase.get(base).push(p);
  }
  for (const list of byBase.values()) {
    list.sort((a, b) => a.split('/').length - b.split('/').length || a.localeCompare(b));
  }
  const find = (p) => p === null ? null : exact.has(p) ? p : byPath.get(sameKey(p)) || null;

  return (target, from = '') => {
    const clean = target.trim().replace(/\\/g, '/').replace(/^\/+/, '');
    if (!clean) return from || null;
    const names = [clean + '.md', clean];
    for (const name of names) {
      const hit = find(normalizePath(join(dirname(from), name))) || find(normalizePath(name));
      if (hit) return hit;
    }
    for (const name of names) {
      const tail = '/' + sameKey(normalizePath(name) || name);
      const hit = (byBase.get(sameKey(basename(name))) || []).find(p => ('/' + sameKey(p)).endsWith(tail));
      if (hit) return hit;
    }
    return null;
  };
}

// «nota#título|alias», también con la barra escapada de las tablas («nota\|alias»)
export function parseWiki(inner) {
  const bar = inner.search(/\\?\|/);
  const link  = bar >= 0 ? inner.slice(0, bar) : inner;
  const alias = bar >= 0 ? inner.slice(bar).replace(/^\\?\|/, '').trim() : '';
  const hash = link.indexOf('#');
  const target  = (hash >= 0 ? link.slice(0, hash) : link).trim();
  const heading = hash >= 0 ? link.slice(hash + 1).split('#').pop().trim() : '';
  return { target, heading, alias };
}

export const hasScheme = (href) => /^([a-z][a-z\d+.-]*:|\/\/)/i.test(href);

export function parseHref(href) {
  const hash = href.indexOf('#');
  const decode = (s) => { try { return decodeURIComponent(s); } catch { return s; } };
  return {
    target:  decode((hash >= 0 ? href.slice(0, hash) : href).split('?')[0]),
    heading: hash >= 0 ? decode(href.slice(hash + 1)) : '',
  };
}

// Destinos a los que enlaza una nota, sin los que solo aparecen dentro de código
export function extractLinks(text) {
  const prose = text
    .replace(/^ {0,3}(```+|~~~+)[^\n]*\n[\s\S]*?(?:\n {0,3}\1[^\n]*|$(?![\s\S]))/gm, '')
    .replace(/(`+)[^`\n][^\n]*?\1/g, '');
  const out = new Set();
  for (const m of prose.matchAll(/\[\[([^[\]\n]+)\]\]/g)) {
    const { target } = parseWiki(m[1]);
    if (target) out.add(target);
  }
  for (const m of prose.matchAll(/\]\(\s*(?:<([^>\n]+)>|([^)\s]+))/g)) {
    const href = m[1] || m[2];
    if (hasScheme(href)) continue;
    const { target } = parseHref(href);
    if (target) out.add(target);
  }
  return [...out];
}

export const slug = (s) => s.normalize('NFC').toLowerCase().trim()
  .replace(/[^\p{L}\p{N}\s_-]/gu, '').replace(/\s+/g, '-');

export const stripFrontmatter = (text) =>
  text.replace(/^---[ \t]*\n(?:[\s\S]*?\n)?---[ \t]*(?:\n|$)/, '');
