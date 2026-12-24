// La app entera en Chrome (Firefox no puede abrir carpetas). Playwright no es dependencia del proyecto:
//   PLAYWRIGHT=file:///ruta/a/playwright/index.mjs node --test tests/app.test.mjs
// El selector de carpetas se sustituye por una carpeta del almacenamiento privado de la página (OPFS).
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { existsSync, readFileSync } from 'node:fs';
import { extname } from 'node:path';
import { fileURLToPath } from 'node:url';

const pw = await import(process.env.PLAYWRIGHT ?? '@playwright/test');
const root = fileURLToPath(new URL('..', import.meta.url));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
let server, browser, url;

before(async () => {
  server = createServer((req, res) => {
    const file = root + (req.url === '/' ? 'index.html' : decodeURIComponent(req.url.slice(1).split('?')[0]));
    if (!existsSync(file)) { res.writeHead(404).end(); return; }
    res.writeHead(200, { 'content-type': TYPES[extname(file)] || 'text/plain' }).end(readFileSync(file));
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  url = `http://127.0.0.1:${server.address().port}/`;
  browser = await pw.chromium.launch({ channel: 'chrome', args: ['--mute-audio'] });
});
after(async () => { await browser.close(); server.closeAllConnections(); server.close(); });

function fakeDisk() {
  const vault = async () => (await navigator.storage.getDirectory()).getDirectoryHandle('v', { create: true });
  const locate = async (path, create) => {
    let dir = await vault();
    const parts = path.split('/');
    for (const p of parts.slice(0, -1)) dir = await dir.getDirectoryHandle(p, { create });
    return [dir, parts.at(-1)];
  };
  window.disk = {
    async write(path, data) {
      const [dir, name] = await locate(path, true);
      const w = await (await dir.getFileHandle(name, { create: true })).createWritable();
      await w.write(Array.isArray(data) ? new Uint8Array(data) : data);
      await w.close();
    },
    async read(path) {
      try { const [dir, name] = await locate(path, false); return await (await (await dir.getFileHandle(name)).getFile()).text(); }
      catch (e) { return null; }
    },
    async bytes(path) { const [dir, name] = await locate(path, false); return [...new Uint8Array(await (await (await dir.getFileHandle(name)).getFile()).arrayBuffer())]; },
    async remove(path) { const [dir, name] = await locate(path, false); await dir.removeEntry(name, { recursive: true }); },
    async list() {
      const out = [];
      const go = async (d, p) => { for await (const [n, h] of d.entries()) h.kind === 'file' ? out.push(p + n) : await go(h, p + n + '/'); };
      await go(await vault(), '');
      return out.sort();
    },
  };
  window.showDirectoryPicker = vault;
}

async function open(t, files, { prefs = {}, init, locale = 'es-ES', viewport = { width: 1300, height: 800 } } = {}) {
  const context = await browser.newContext({ viewport, locale, reducedMotion: 'reduce' });
  t.after(() => context.close());
  const page = await context.newPage();
  page.problems = [];
  page.on('pageerror', e => page.problems.push(e.message));
  page.on('console', m => { if (m.type() === 'error') page.problems.push(m.text()); });
  await page.addInitScript(fakeDisk);
  if (init) await page.addInitScript(init);
  await page.goto(url);
  await page.evaluate(async ([f, p]) => {
    for (const [path, data] of Object.entries(f)) await disk.write(path, data);
    for (const [k, v] of Object.entries(p)) localStorage.setItem('memoria:' + k, v);
  }, [files, prefs]);
  if (Object.keys(prefs).length) await page.reload();
  if (Object.keys(files).length) {
    await page.click('#open-folder');
    await page.locator('#welcome').waitFor({ state: 'hidden' });
  }
  return page;
}

const row = (page, path) => page.locator(`#tree [data-path="${path}"]`);
const read = (page, path) => page.evaluate(p => disk.read(p), path);
const list = (page) => page.evaluate(() => disk.list());
const message = (page) => page.locator('#modal-message').textContent();
const ok = (page) => page.click('#modal-ok');
async function openNote(page, path) { await row(page, path).click(); await page.locator('.tab.active').waitFor(); }
async function edit(page, text) { await page.click('#view-mode [data-mode=edit]'); await page.fill('#note-content', text); }
async function menu(page, path, label) {
  await row(page, path).click({ button: 'right' });
  await page.locator('#context-menu').getByText(label, { exact: true }).click();
}
async function answer(page, text) { await page.fill('#modal-input', text); await ok(page); }
async function until(fn, expected, ms = 4000) {
  const end = Date.now() + ms;
  let value;
  do { value = await fn(); try { assert.deepEqual(value, expected); return; } catch { await new Promise(r => setTimeout(r, 50)); } } while (Date.now() < end);
  assert.deepEqual(value, expected);
}
const saved = (page) => page.waitForFunction(() => !document.querySelector('.tab.active.dirty'));

test('crear una nota con un nombre que ya existe no la toca', async (t) => {
  const page = await open(t, { 'Ideas.md': 'contenido valioso' });
  for (const name of ['Ideas', 'IDEAS.md']) {
    await page.click('#new-file-btn');
    await answer(page, name);
    await until(() => message(page), `Ya existe «${name.replace('.md', '')}.md» en esa carpeta. No se ha tocado.`);
    await ok(page);
  }
  assert.equal(await read(page, 'Ideas.md'), 'contenido valioso');
});

test('mover sobre un nombre que ya existe no pisa ninguno de los dos', async (t) => {
  const page = await open(t, { 'README.md': 'raíz', 'sub/README.md': 'de sub' });
  await menu(page, 'README.md', 'Mover a…');
  await page.selectOption('#modal-select', 'sub');
  await ok(page);
  await until(() => message(page), 'Ya existe «README.md» en esa carpeta. No se ha tocado.');
  assert.deepEqual([await read(page, 'README.md'), await read(page, 'sub/README.md')], ['raíz', 'de sub']);
});

test('con dos archivos del mismo nombre se mueve el que se arrastra', async (t) => {
  const page = await open(t, { 'a/N.md': 'A', 'b/N.md': 'B', 'c/x.md': 'x' });
  for (const d of ['a', 'b']) await row(page, d).click();
  await row(page, 'b/N.md').dragTo(row(page, 'c'));
  await until(() => message(page), '¿Mover «N.md» a «c»?');
  await ok(page);
  await until(() => list(page), ['a/N.md', 'c/N.md', 'c/x.md']);
  assert.deepEqual([await read(page, 'a/N.md'), await read(page, 'c/N.md')], ['A', 'B']);
});

test('duplicar varias veces crea nombres nuevos', async (t) => {
  const page = await open(t, { 'N.md': 'uno' });
  await menu(page, 'N.md', 'Duplicar');
  await row(page, 'N-copia.md').waitFor();
  await page.evaluate(() => disk.write('N-copia.md', 'editada'));
  await menu(page, 'N.md', 'Duplicar');
  await until(() => list(page), ['N-copia-2.md', 'N-copia.md', 'N.md']);
  assert.equal(await read(page, 'N-copia.md'), 'editada');
});

test('el guardado automático no escribe si no hay cambios y no pisa lo que haya escrito otro programa', async (t) => {
  const page = await open(t, { 'N.md': 'viejo', 'M.md': 'm' }, {
    init: () => { const real = window.setInterval; window.setInterval = (fn, ms) => { if (ms === 7000) window.tick = fn; return real(fn, ms); }; },
    prefs: { autosave: 'true', 'autosave-interval': '7' },
  });
  await openNote(page, 'N.md');
  await page.evaluate(() => disk.write('N.md', 'de otro programa'));
  await page.evaluate(() => tick());
  assert.equal(await read(page, 'N.md'), 'de otro programa');

  await edit(page, 'mío');
  await page.evaluate(() => tick());
  assert.equal(await read(page, 'N.md'), 'de otro programa');
  assert.match(await page.locator('#toast').textContent(), /Sin guardado automático en «N»/);

  // Una pestaña que no está a la vista también se guarda
  await openNote(page, 'M.md');
  await edit(page, 'm nueva');
  await openNote(page, 'N.md');
  await page.evaluate(() => tick());
  assert.equal(await read(page, 'M.md'), 'm nueva');

  await page.keyboard.press('Control+s');
  await until(() => message(page), '«N» ha cambiado fuera de memoria desde que lo abriste.');
  await page.click('#modal-cancel');
  assert.equal(await read(page, 'N.md'), 'de otro programa');
  await page.keyboard.press('Control+s');
  await ok(page);
  await until(() => read(page, 'N.md'), 'mío');
});

test('cerrar la página con cambios avisa, y sin cambios no', async (t) => {
  const page = await open(t, { 'N.md': 'uno' });
  const dialogs = [];
  page.on('dialog', d => { dialogs.push(d.type()); d.accept(); });
  await openNote(page, 'N.md');
  await page.click('#view-mode [data-mode=edit]');
  await page.keyboard.type('x');
  await page.keyboard.press('Backspace');
  assert.equal(await page.locator('.tab.dirty').count(), 0);
  await page.keyboard.type('zz');
  await page.reload();
  assert.deepEqual(dialogs, ['beforeunload']);
});

test('mover y renombrar una nota abierta conserva sus cambios sin guardar', async (t) => {
  const page = await open(t, { 'N.md': 'uno', 's/x.md': 'x' });
  await openNote(page, 'N.md');
  await edit(page, 'mis cambios');
  await menu(page, 'N.md', 'Mover a…');
  await page.selectOption('#modal-select', 's');
  await ok(page);
  await until(() => list(page), ['s/N.md', 's/x.md']);
  await row(page, 's/N.md').waitFor();
  assert.equal(await page.inputValue('#note-content'), 'mis cambios');
  assert.equal(await page.locator('.tab.dirty').count(), 1);
  await menu(page, 's/N.md', 'Renombrar');
  assert.equal(await page.inputValue('#modal-input'), 'N.md');
  await answer(page, 'n');
  await until(() => list(page), ['s/n.md', 's/x.md']);
  await row(page, 's/n.md').waitFor();
  await page.keyboard.press('Control+s');
  await until(() => read(page, 's/n.md'), 'mis cambios');
  assert.deepEqual(page.problems, []);
});

test('guardar conserva saltos de línea y codificación', async (t) => {
  const page = await open(t, { 'N.md': '---\r\ntags: x\r\n---\r\n# Hola\r\nfin', 'a.txt': [0x61, 0xf1, 0x6f] });
  await openNote(page, 'N.md');
  assert.equal((await page.locator('#preview').innerText()).trim().replace(/\n+/g, '|'), 'Hola|fin');
  await edit(page, '---\ntags: x\n---\n# Hola\nfin y más');
  await page.keyboard.press('Control+s');
  await saved(page);
  assert.equal(await read(page, 'N.md'), '---\r\ntags: x\r\n---\r\n# Hola\r\nfin y más');
  await openNote(page, 'a.txt');
  await edit(page, 'año €');
  await page.keyboard.press('Control+s');
  await saved(page);
  assert.deepEqual(await page.evaluate(() => disk.bytes('a.txt')), [0x61, 0xf1, 0x6f, 0x20, 0x80]);
});

test('el HTML de una nota no se ejecuta ni tapa la app', async (t) => {
  const page = await open(t, {
    'N.md': '<img src=x onerror="window.pwn=1"><script>window.pwn=2</script><svg onload="window.pwn=3"></svg>\n\n[a](javascript:window.pwn=4)\n\n<b id="tree" style="position:fixed;inset:0">tapa</b>\n\n<iframe srcdoc="<script>parent.pwn=5</script>"></iframe>',
  });
  await openNote(page, 'N.md');
  await page.waitForTimeout(400);
  assert.equal(await page.evaluate(() => window.pwn), undefined);
  assert.equal(await page.locator('#preview iframe, #preview script, #preview [onerror], #preview #tree').count(), 0);
  assert.equal(await page.evaluate(() => document.elementFromPoint(100, 20).closest('#preview')), null);
});

test('tras guardar no avisa de un cambio externo, y si lo hay lo recarga', async (t) => {
  const page = await open(t, { 'N.md': 'uno' });
  const focus = () => page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await openNote(page, 'N.md');
  await edit(page, 'dos');
  await page.keyboard.press('Control+s');
  await saved(page);
  await page.fill('#note-content', 'tres');
  await focus();
  await page.waitForTimeout(300);
  assert.equal(await page.locator('#modal').isVisible(), false);
  await page.evaluate(() => disk.write('N.md', 'externo'));
  await focus();
  await until(() => message(page), '«N» ha cambiado fuera de memoria y tienes cambios sin guardar. ¿Recargarlo y perder los tuyos?');
  await ok(page);
  await until(() => page.inputValue('#note-content'), 'externo');
});

test('la búsqueda abre cualquier archivo, y distingue los que se llaman igual', async (t) => {
  const page = await open(t, { 'app.js': 'let zorro=1', 'a/N.md': 'zorro', 'b/N.md': 'zorro' });
  await page.keyboard.press('Control+f');
  await page.keyboard.type('zorro');
  assert.deepEqual(await page.locator('#tree .file-dir').allTextContents(), ['a', 'b', '']);
  await page.locator('#tree .file-item').nth(2).click();
  await until(() => page.locator('.tab').getAttribute('title'), 'app.js');
  await page.locator('#tree .file-item').nth(1).click();
  await until(() => page.locator('.tab.active').getAttribute('title'), 'b/N.md');
});

test('enlaces de Obsidian y de Markdown', async (t) => {
  const png = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  const page = await open(t, {
    'N.md': '[[M|alias]] [[M#Segundo]] `[[M]]` [[nada]]\n\n[otra](d/O%20p.md)\n\n| a |\n|---|\n| [[M\\|celda]] |\n\n![[foto.png]] ![x](img/foto.png)\n\n[web](https://example.com)',
    'M.md': '# M\n\n' + 'relleno\n\n'.repeat(80) + '## Segundo\n\nx [[N|z]]\n\n' + 'relleno\n\n'.repeat(80), 'd/O p.md': '[vuelve](../N.md)', 'img/foto.png': png,
  });
  await openNote(page, 'N.md');
  const p = page.locator('#preview');
  assert.deepEqual(await p.locator('a.wiki-link').allTextContents(), ['alias', 'M › Segundo', 'nada', 'celda']);
  assert.deepEqual(await p.locator('a.broken').allTextContents(), ['nada']);
  assert.equal(await p.locator('code').textContent(), '[[M]]');
  await until(() => p.locator('img[src^="blob:"]').count(), 2);
  assert.equal(await p.locator('a[href^="https"]').getAttribute('target'), '_blank');
  assert.deepEqual((await page.locator('.status-links button').allTextContents()).sort(), ['M', 'O p']);

  await p.getByText('M › Segundo').click();
  await until(() => page.locator('.tab.active').getAttribute('title'), 'M.md');
  assert.ok(await p.evaluate(el => el.scrollTop) > 500);
  await openNote(page, 'N.md');
  await p.getByText('otra', { exact: true }).click();
  await until(() => page.locator('.tab.active').getAttribute('title'), 'd/O p.md');
  assert.equal(page.url(), url);
});

test('una nota se abre en una sola pestaña y la sesión vuelve entera', async (t) => {
  const page = await open(t, { 'N.md': 'u', 'a.txt': 't', 's/N.md': 's', 'f.svg': '<svg xmlns="http://www.w3.org/2000/svg"/>' });
  await row(page, 'N.md').dblclick();
  await openNote(page, 'a.txt');
  await menu(page, 'a.txt', 'Duplicar');
  await row(page, 'a-copia.txt').waitFor();
  await openNote(page, 'N.md');
  await openNote(page, 'f.svg');
  await row(page, 's').click();
  await openNote(page, 's/N.md');
  await openNote(page, 'a.txt');
  const titles = () => page.locator('.tab').evaluateAll(els => els.map(e => e.title));
  assert.deepEqual(await titles(), ['N.md', 'a.txt', 'f.svg', 's/N.md']);
  await page.reload();
  await until(titles, ['N.md', 'a.txt', 'f.svg', 's/N.md']);
  assert.equal(await page.locator('.tab.active').getAttribute('title'), 'a.txt');
});

test('el árbol sigue desplegado tras cada operación y los errores se muestran', async (t) => {
  const page = await open(t, { 's/x.md': 'u' });
  await row(page, 's').click();
  await menu(page, 's/x.md', 'Duplicar');
  await row(page, 's/x-copia.md').waitFor();
  assert.equal(await row(page, 's').getAttribute('aria-expanded'), 'true');
  await menu(page, 's', '+ archivo');
  await answer(page, 'a/b');
  await until(async () => (await message(page)).startsWith('Ese nombre no sirve'), true);
  await ok(page);
  await openNote(page, 's/x.md');
  await edit(page, 'nuevo');
  await page.evaluate(() => { FileSystemFileHandle.prototype.createWritable = () => Promise.reject(new DOMException('no', 'NotAllowedError')); });
  await page.keyboard.press('Control+s');
  await until(() => message(page), 'El navegador no tiene permiso para escribir en la carpeta.');
  assert.equal(await page.locator('.tab.dirty').count(), 1);
});

test('renombrar, mover y borrar carpetas', async (t) => {
  const page = await open(t, { 'a/uno.md': '1', 'a/b/dos.md': '2 [[tres]]', 'c/tres.md': '3 [d](../a/b/dos.md)' });
  await row(page, 'a').click();
  await row(page, 'a/b').click();
  await openNote(page, 'a/b/dos.md');
  await edit(page, 'sin guardar');
  await menu(page, 'a', 'Renombrar');
  await answer(page, 'A');
  await until(() => list(page), ['A/b/dos.md', 'A/uno.md', 'c/tres.md']);
  await row(page, 'A/b').waitFor();
  await menu(page, 'A/b', 'Mover a…');
  assert.deepEqual(await page.locator('#modal-select option').allTextContents(), ['raíz', 'c']);
  await page.selectOption('#modal-select', 'c');
  await ok(page);
  await until(() => list(page), ['A/uno.md', 'c/b/dos.md', 'c/tres.md']);
  await until(() => message(page), '1 nota enlaza con el nombre o la ruta anterior, y sus enlaces ya no llegan: tres');
  await ok(page);
  assert.equal(await page.locator('.tab.active').getAttribute('title'), 'c/b/dos.md');
  assert.equal(await page.inputValue('#note-content'), 'sin guardar');
  await menu(page, 'c', 'Eliminar');
  assert.match(await message(page), /carpeta «c» con todo su contenido \(2 archivos a la vista\)/);
  await ok(page);
  await until(() => list(page), ['A/uno.md']);
  await until(() => page.locator('.tab').count(), 0);
  assert.deepEqual(page.problems, []);
});

test('si la copia falla a medias, el original sigue y no queda nada a medio copiar', async (t) => {
  const page = await open(t, { 'a/1.md': '1', 'a/2.md': '2', 'c/x.md': 'x' });
  await page.evaluate(() => {
    const real = FileSystemFileHandle.prototype.createWritable;
    let n = 0;
    FileSystemFileHandle.prototype.createWritable = function () { return ++n === 2 ? Promise.reject(new Error('disco lleno')) : real.call(this); };
  });
  await menu(page, 'a', 'Mover a…');
  await page.selectOption('#modal-select', 'c');
  await ok(page);
  await until(() => message(page), 'No se ha podido completar: disco lleno');
  assert.deepEqual(await list(page), ['a/1.md', 'a/2.md', 'c/x.md']);
});

test('la vista dividida se actualiza al escribir', async (t) => {
  const page = await open(t, { 'N.md': '# Uno' });
  await openNote(page, 'N.md');
  await page.click('#view-mode [data-mode=split]');
  await page.fill('#note-content', '# Dos');
  await until(() => page.locator('#preview h1').textContent(), 'Dos');
  assert.ok(await page.locator('#note-content').isVisible());
  await page.keyboard.press('Control+e');
  assert.equal(await page.locator('#editor-area').getAttribute('data-mode'), 'edit');
  await page.keyboard.press('Control+e');
  assert.equal(await page.locator('#editor-area').getAttribute('data-mode'), 'preview');
});

test('con cualquier fondo los textos se leen', async (t) => {
  for (const bg of ['#ffffff', '#1e1e1e', '#fdf6e3', '#7a7a7a', '#003355']) {
    const page = await open(t, { 'N.md': '# Hola\n\ntexto `code` **neg** [[M]] [[N]]\n\n```js\nlet a = 1 // nota\n```\n\n> cita', 's/x.md': '[[N]]' }, { prefs: { 'theme-bg': bg } });
    await openNote(page, 'N.md');
    const low = await page.evaluate(() => {
      const ctx = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true });
      const paint = (colors) => { ctx.clearRect(0, 0, 1, 1); for (const c of colors) { ctx.fillStyle = c; ctx.fillRect(0, 0, 1, 1); } return [...ctx.getImageData(0, 0, 1, 1).data]; };
      const lum = ([r, g, b]) => [r, g, b].map(v => (v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
      const out = [];
      for (const el of document.querySelectorAll('body *')) {
        if (!el.checkVisibility() || el.disabled || ![...el.childNodes].some(n => n.nodeType === 3 && n.data.trim())) continue;
        const backs = [];
        for (let e = el; e; e = e.parentElement) backs.unshift(getComputedStyle(e).backgroundColor);
        const [a, b] = [lum(paint([...backs, getComputedStyle(el).color])), lum(paint(backs))].sort((x, y) => y - x);
        const ratio = (a + 0.05) / (b + 0.05);
        if (ratio < 3.9) out.push([el.className || el.tagName, el.textContent.trim().slice(0, 20), ratio.toFixed(2)]);
      }
      return out;
    });
    assert.deepEqual(low, [], bg);
  }
});

test('el árbol, las pestañas y los menús se manejan con teclado', async (t) => {
  const page = await open(t, { 'a/uno.md': '1', 'b.md': '2' });
  const focused = () => page.evaluate(() => document.activeElement.dataset.path ?? document.activeElement.textContent);
  await page.focus('#new-file-btn');
  await page.keyboard.press('Tab');
  assert.equal(await focused(), 'a');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  assert.equal(await focused(), 'a/uno.md');
  await page.keyboard.press('Enter');
  await until(() => page.locator('.tab.active').getAttribute('title'), 'a/uno.md');
  assert.equal(await focused(), 'a/uno.md');
  await page.keyboard.press('b');
  assert.equal(await focused(), 'b.md');
  await page.keyboard.press('F2');
  await page.keyboard.type('nueva');
  await page.keyboard.press('Enter');
  await until(() => list(page), ['a/uno.md', 'nueva.md']);
  await until(focused, 'nueva.md');
  await page.keyboard.press('Shift+F10');
  await until(focused, 'Renombrar');
  await page.keyboard.press('ArrowUp');
  assert.equal(await focused(), 'Eliminar');
  await page.keyboard.press('Escape');
  assert.equal(await focused(), 'nueva.md');
  await page.keyboard.press('Delete');
  assert.equal(await message(page), '¿Eliminar «nueva.md»? No va a la papelera.');
  await page.keyboard.press('Enter');   // el foco empieza en Cancelar
  assert.deepEqual(await list(page), ['a/uno.md', 'nueva.md']);
  await page.keyboard.press('Alt+w');
  await until(() => page.locator('.tab').count(), 0);
});

test('los atajos que el navegador no cede se rechazan, y los guardados de antes se descartan', async (t) => {
  const page = await open(t, {}, { prefs: { keybindings: '{"closeTab":"ctrl+w","save":"ctrl+shift+s"}' } });
  await page.click('#settings-btn');
  const value = (a) => page.inputValue(`[data-action=${a}]`);
  assert.deepEqual([await value('closeTab'), await value('save')], ['Alt+W', 'Ctrl+Shift+S']);
  await page.focus('[data-action=newFile]');
  await page.locator('[data-action=newFile]').dispatchEvent('keydown', { key: 'n', code: 'KeyN', ctrlKey: true });
  assert.match(await message(page), /^El navegador se queda con Ctrl\+N/);
  await ok(page);
  assert.equal(await value('newFile'), 'Alt+N');
});

test('cambia de idioma, y arranca en el del navegador', async (t) => {
  const page = await open(t, {}, { locale: 'en-GB' });
  assert.equal(await page.locator('#open-folder').textContent(), 'Open folder');
  await page.click('#settings-btn');
  await page.selectOption('#setting-lang', 'es');
  assert.equal(await page.locator('#open-folder').textContent(), 'Abrir carpeta');
  assert.equal(await page.evaluate(() => document.documentElement.lang), 'es');
});

test('un navegador sin acceso a carpetas lo explica', async (t) => {
  const page = await open(t, {}, { init: () => { delete window.showDirectoryPicker; delete Window.prototype.showDirectoryPicker; } });
  assert.match(await page.locator('#welcome').textContent(), /^Este navegador no deja abrir carpetas/);
  assert.equal(await page.locator('#open-folder').isDisabled(), true);
});

test('no pide nada a otros servidores y vuelve a abrir sin conexión', async (t) => {
  const page = await open(t, { 'N.md': '# Hola\n\n```js\nlet a\n```' });
  const requests = [];
  page.on('request', r => { if (!r.url().startsWith(url) && !/^(blob|data):/.test(r.url())) requests.push(r.url()); });
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await row(page, 'N.md').waitFor();
  await page.context().setOffline(true);
  await page.reload();
  await openNote(page, 'N.md');
  assert.equal(await page.locator('#preview h1').textContent(), 'Hola');
  assert.equal(await page.locator('#preview .hljs-keyword').textContent(), 'let');
  assert.deepEqual(requests, []);
});

test('un archivo ilegible no impide abrir la carpeta', async (t) => {
  const page = await open(t, { 'bien.md': 'b', 'mal.md': 'm' }, {
    init: () => {
      const real = FileSystemFileHandle.prototype.getFile;
      FileSystemFileHandle.prototype.getFile = function () { return this.name === 'mal.md' ? Promise.reject(new DOMException('x', 'NotReadableError')) : real.call(this); };
    },
  });
  assert.equal(await page.locator('.file-item').count(), 2);
  assert.match(await page.locator('#toast').textContent(), /^1 archivo no se ha podido leer/);
});

test('un PDF se ve y en pantalla estrecha no se desborda', async (t) => {
  const page = await open(t, { 'N.md': '# Hola\n\n' + 'x'.repeat(300), 'd.pdf': '%PDF-1.4\n%%EOF' }, { viewport: { width: 375, height: 700 } });
  await openNote(page, 'N.md');
  assert.equal(await page.locator('#sidebar').isVisible(), false);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth) <= 375);
  await page.click('#sidebar-toggle');
  await openNote(page, 'd.pdf');
  await until(() => page.locator('iframe.media-pdf').count(), 1);
  assert.deepEqual(page.problems, []);
});
