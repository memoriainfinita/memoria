import { basename, join, sameKey, splitExt, extractLinks, isMarkdown } from './paths.js';
import { decode } from './text.js';

// Error con un mensaje para el usuario: `key` es una clave de i18n.js
export class UserError extends Error {
  constructor(key, vars) { super(key); this.key = key; this.vars = vars; }
}

const TEXT_EXT = /\.(md|txt|text|rst|org|html|htm|js|mjs|cjs|ts|jsx|tsx|css|scss|json|yaml|yml|toml|ini|xml|csv|log|py|sh|bash|bat|ps1|rb|php|java|c|cc|cpp|h|go|rs|swift|kt|sql)$/i;

function isTextFile(name) {
  return TEXT_EXT.test(name)
    || /^\.[^.]+$/.test(name)   // .gitignore, .env, .bashrc
    || /^(dockerfile|makefile|license|readme|changelog|authors|notice)$/i.test(name);
}

const MEDIA_EXT = {
  png: 'image', jpg: 'image', jpeg: 'image', gif: 'image', webp: 'image',
  svg: 'image', bmp: 'image', ico: 'image', avif: 'image',
  mp3: 'audio', wav: 'audio', ogg: 'audio', oga: 'audio', flac: 'audio',
  m4a: 'audio', aac: 'audio',
  mp4: 'video', webm: 'video', mov: 'video', mkv: 'video', m4v: 'video',
  pdf: 'pdf',
};

export const mediaKind = (name) => MEDIA_EXT[name.split('.').pop().toLowerCase()] || null;

export function fileType(name) {
  if (isTextFile(name)) return 'text';
  return mediaKind(name) ? 'media' : 'binary';
}

// --- Árbol ---

// Miles de archivos que no son notas. No se muestran ni se buscan, pero sí se mueven con su carpeta
const SKIP_DIRS = new Set(['.git', 'node_modules']);

export async function buildTree(handle, path = '', parent = null) {
  const node = { name: handle.name, kind: 'dir', path, handle, parent, children: [], unreadable: false };
  try {
    for await (const [name, child] of handle.entries()) {
      const childPath = join(path, name);
      if (child.kind === 'directory') {
        if (!SKIP_DIRS.has(name)) node.children.push(await buildTree(child, childPath, handle));
      } else {
        node.children.push({ name, kind: 'file', path: childPath, handle: child, parent: handle, type: fileType(name) });
      }
    }
  } catch (e) {
    if (!path) throw e;   // la raíz sí tiene que poder leerse
    node.unreadable = true;
  }
  node.children.sort((a, b) =>
    a.kind !== b.kind ? (a.kind === 'dir' ? -1 : 1) : a.name.localeCompare(b.name));
  return node;
}

export function* walk(node) {
  yield node;
  for (const child of node.children || []) yield* walk(child);
}

export function findNode(root, path) {
  for (const node of walk(root)) if (node.path === path) return node;
  return null;
}

// --- Índice de búsqueda ---

const MAX_INDEXED = 5 * 1024 * 1024;

// Solo vuelve a leer lo que ha cambiado desde el índice anterior. Un archivo ilegible se salta y se cuenta
export async function buildIndex(root, previous = []) {
  const known = new Map(previous.map(e => [e.path, e]));
  const nodes = [...walk(root)].filter(n => n.kind === 'file' && n.type === 'text');
  const index = new Array(nodes.length).fill(null);
  let failed = 0;
  let next = 0;
  const worker = async () => {
    while (next < nodes.length) {
      const i = next++;
      const { path, name, handle } = nodes[i];
      try {
        const file = await handle.getFile();
        const old = known.get(path);
        if (old && old.lastModified === file.lastModified && old.size === file.size) { index[i] = old; continue; }
        const content = file.size > MAX_INDEXED ? '' : decode(await file.arrayBuffer()).text;
        index[i] = indexEntry(path, name, content, file);
      } catch { failed++; }
    }
  };
  await Promise.all(Array.from({ length: 12 }, worker));
  return { index: index.filter(Boolean), failed };
}

export const indexEntry = (path, name, content, file) => ({
  path, name, content,
  links: isMarkdown(name) ? extractLinks(content) : [],
  lastModified: file.lastModified, size: file.size,
});

// --- Escritura ---

export async function writeFile(handle, data) {
  const w = await handle.createWritable();   // escribe en un temporal: el archivo no cambia hasta close()
  try {
    await w.write(data);
    await w.close();
  } catch (e) {
    await w.abort().catch(() => {});
    throw e;
  }
}

async function namesIn(dir) {
  const names = new Set();
  for await (const name of dir.keys()) names.add(sameKey(name));
  return names;
}

export async function assertFree(dir, name) {
  if ((await namesIn(dir)).has(sameKey(name))) throw new UserError('errExists', { name });
}

async function freeName(dir, name) {
  const taken = await namesIn(dir);
  if (!taken.has(sameKey(name))) return name;
  const [base, ext] = splitExt(name);
  for (let i = 2; ; i++) {
    const candidate = `${base}-${i}${ext}`;
    if (!taken.has(sameKey(candidate))) return candidate;
  }
}

export async function createFile(dir, name) {
  // «notas v1.2» no trae extensión, y «lista.txt» sí
  const fname = /^\.[a-z][a-z\d]{0,9}$/i.test(splitExt(name)[1]) || name.startsWith('.') ? name : name + '.md';
  await assertFree(dir, fname);
  await dir.getFileHandle(fname, { create: true });
  return fname;
}

export async function createDir(dir, name) {
  await assertFree(dir, name);
  await dir.getDirectoryHandle(name, { create: true });
}

export const deleteEntry = (dir, name) => dir.removeEntry(name, { recursive: true });

async function copyInto(handle, dir, name) {
  if (handle.kind === 'file') {
    const file = await handle.getFile();
    const target = await dir.getFileHandle(name, { create: true });
    await writeFile(target, file);
    if ((await target.getFile()).size !== file.size) throw new UserError('errCopy', { name });
    return;
  }
  const target = await dir.getDirectoryHandle(name, { create: true });
  for await (const [childName, child] of handle.entries()) await copyInto(child, target, childName);
}

// Copia a un nombre que no existe; si falla a medias, retira solo lo que ha creado
async function copyEntry(handle, dir, name) {
  await assertFree(dir, name);
  try {
    await copyInto(handle, dir, name);
  } catch (e) {
    await deleteEntry(dir, name).catch(() => {});
    throw e;
  }
}

export async function duplicateFile(node, suffix) {
  const [base, ext] = splitExt(node.name);
  const name = await freeName(node.parent, base + suffix + ext);
  await copyEntry(node.handle, node.parent, name);
  return name;
}

// La API no sabe mover carpetas del disco: se copia, se comprueba y entonces se borra el original
export async function moveEntry(node, dir, name) {
  const sameDir = await node.parent.isSameEntry(dir);
  if (sameDir && name === node.name) return;
  if (sameDir && sameKey(name) === sameKey(node.name)) {
    // Solo cambian las mayúsculas: en Windows es el mismo archivo, así que pasa por un nombre intermedio
    const temp = await freeName(dir, name + '.renombrando');
    await copyEntry(node.handle, dir, temp);
    await deleteEntry(node.parent, node.name);
    const kind = node.kind === 'dir' ? 'getDirectoryHandle' : 'getFileHandle';
    await copyEntry(await dir[kind](temp), dir, name);
    await deleteEntry(dir, temp);
    return;
  }
  await copyEntry(node.handle, dir, name);
  await deleteEntry(node.parent, node.name);
}

export async function resolveFile(root, path) {
  let dir = root;
  const parts = path.split('/');
  for (const part of parts.slice(0, -1)) dir = await dir.getDirectoryHandle(part);
  return { dir, handle: await dir.getFileHandle(basename(path)) };
}
