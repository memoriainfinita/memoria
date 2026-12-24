// node --test tests/unit.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { decode, encode, restoreEol } from '../modules/text.js';
import { extractLinks, isValidName, makeResolver, normalizePath, parseWiki, slug, stripFrontmatter } from '../modules/paths.js';

const bytes = (...parts) => Uint8Array.from(parts.flatMap(p => typeof p === 'string' ? [...new TextEncoder().encode(p)] : p));
const roundTrip = (b) => { const { text, ...meta } = decode(b); return [...encode(text, meta)]; };

test('guardar sin cambios devuelve los mismos bytes en cualquier codificación', () => {
  const samples = [
    bytes('hola\nñandú\n'), bytes('a\r\nb\r\nc'), bytes('a\r\nb\nc\rd\r\n'), bytes([0xef, 0xbb, 0xbf], 'con BOM\r\n'),
    bytes([0x61, 0xf1, 0x6f, 0x81, 0x9d]), bytes([0xff, 0xfe, 0x61, 0, 0xf1, 0, 0x0d, 0, 0x0a, 0]),
    bytes([0xfe, 0xff, 0, 0x61, 0, 0x0a]), bytes([0xff, 0xfe, 0x61]), bytes([0xef, 0xbb, 0xbf, 0xff]), bytes(''),
    Uint8Array.from({ length: 256 }, (_, i) => i),
  ];
  for (const s of samples) assert.deepEqual(roundTrip(s), [...s]);
});

test('editar un archivo antiguo conserva su codificación, y avisa si no cabe el carácter', () => {
  const { text, ...meta } = decode(bytes([0x61, 0xf1, 0x6f]));
  assert.equal(text, 'año');
  assert.deepEqual([...encode('año é', meta)], [0x61, 0xf1, 0x6f, 0x20, 0xe9]);
  assert.equal(encode('año 日', meta), null);
});

test('las líneas que no se tocan conservan su salto', () => {
  assert.equal(restoreEol('a\nX\nc', 'a\r\nb\r\nc'), 'a\r\nX\r\nc');
  assert.equal(restoreEol('a\nnueva\nb\nc\nd', 'a\r\nb\nc\r\nd'), 'a\r\nnueva\r\nb\nc\r\nd');
  assert.equal(restoreEol('b\nc', 'a\r\nb\nc'), 'b\nc');
  assert.equal(restoreEol('uno\ndos', 'uno'), 'uno\ndos');
});

test('resolver un enlace: junto a la nota, desde la raíz y la menos profunda', () => {
  const resolve = makeResolver(['Ideas.md', 'a/Ideas.md', 'a/b/Solo.md', 'c/b/Solo.md', 'img/foto.png', 'README', 'README.md']);
  assert.equal(resolve('Ideas', 'x.md'), 'Ideas.md');
  assert.equal(resolve('Ideas', 'a/x.md'), 'a/Ideas.md');
  assert.equal(resolve('ideas', 'x.md'), 'Ideas.md');
  assert.equal(resolve('Solo', 'x.md'), 'a/b/Solo.md');
  assert.equal(resolve('c/b/Solo', 'x.md'), 'c/b/Solo.md');
  assert.equal(resolve('../Ideas.md', 'a/x.md'), 'Ideas.md');
  assert.equal(resolve('foto.png', 'a/x.md'), 'img/foto.png');
  assert.equal(resolve('README', 'x.md'), 'README.md');
  assert.equal(resolve('', 'x.md'), 'x.md');
  assert.equal(resolve('nada', 'x.md'), null);
  assert.equal(normalizePath('../fuera'), null);
});

test('sintaxis de enlaces de Obsidian', () => {
  assert.deepEqual(parseWiki('nota|alias'), { target: 'nota', heading: '', alias: 'alias' });
  assert.deepEqual(parseWiki('nota#Un título|alias'), { target: 'nota', heading: 'Un título', alias: 'alias' });
  assert.deepEqual(parseWiki('nota\\|alias'), { target: 'nota', heading: '', alias: 'alias' });
  assert.deepEqual(extractLinks('[[A|x]] [b](B%20c.md#t) [w](https://x.y) `[[no]]`\n```\n[[tampoco]]\n```\n[[D#z]] [e](<E f.md>)'),
    ['A', 'D', 'B c.md', 'E f.md']);
  assert.equal(slug('¿Qué es Esto?'), 'qué-es-esto');
});

test('frontmatter y nombres', () => {
  assert.equal(stripFrontmatter('---\ntags: x\n---\n# Hola'), '# Hola');
  assert.equal(stripFrontmatter('---\n---\nHola'), 'Hola');
  assert.equal(stripFrontmatter('texto\n---\nx\n---\n'), 'texto\n---\nx\n---\n');
  for (const ok of ['nota', '.env', 'Sr. Pérez', 'v1.2']) assert.equal(isValidName(ok), true, ok);
  for (const bad of ['', 'a/b', 'a:b', 'fin.', 'fin ', 'CON', 'nul.md', '..']) assert.equal(isValidName(bad), false, bad);
});

test('la lista del service worker es la de los archivos que hay', () => {
  const root = new URL('../', import.meta.url);
  const listed = [...readFileSync(new URL('sw.js', root), 'utf8').matchAll(/'([\w./-]+\.\w+)'/g)].map(m => m[1]);
  for (const f of listed) assert.ok(existsSync(new URL(f, root)), f);
  const used = ['modules', 'vendor', 'vendor/fonts'].flatMap(d => readdirSync(new URL(d + '/', root)).filter(f => /\.(js|css|woff2)$/.test(f)).map(f => d + '/' + f));
  assert.deepEqual(used.filter(f => !listed.includes(f)), []);
});

test('los dos idiomas tienen los mismos textos y index.html solo usa claves que existen', () => {
  const src = readFileSync(new URL('../modules/i18n.js', import.meta.url), 'utf8');
  const { STRINGS } = Function(src.slice(src.indexOf('const STRINGS'), src.indexOf('const detect')) + 'return { STRINGS }')();
  assert.deepEqual(Object.keys(STRINGS.es).sort(), Object.keys(STRINGS.en).sort());
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const code = ['app.js', ...readdirSync(new URL('../modules/', import.meta.url)).map(f => 'modules/' + f)]
    .map(f => readFileSync(new URL('../' + f, import.meta.url), 'utf8')).join('\n');
  const keys = [...html.matchAll(/data-i18n[\w-]*="(\w+)"/g), ...code.matchAll(/\bt\('(\w+)'/g), ...code.matchAll(/UserError\('(\w+)'/g)].map(m => m[1]);
  assert.ok(keys.length > 60);
  assert.deepEqual(keys.filter(k => !(k in STRINGS.es)), []);
});
