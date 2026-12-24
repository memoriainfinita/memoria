// Permite abrir la app sin conexión. Con red, siempre pide la versión actual.
// Solo guarda archivos de la app: las notas no pasan por aquí.
const CACHE = 'memoria-app';
const FILES = [
  './', 'app.js', 'style.css', 'favicon.svg',
  'modules/contextmenu.js', 'modules/editor.js', 'modules/fileSystem.js', 'modules/i18n.js', 'modules/links.js',
  'modules/modal.js', 'modules/paths.js', 'modules/persist.js', 'modules/search.js', 'modules/settings.js',
  'modules/tabs.js', 'modules/text.js', 'modules/tree.js',
  'vendor/highlight.js', 'vendor/hljs-dark.css', 'vendor/hljs-light.css', 'vendor/marked.esm.js', 'vendor/purify.es.js',
  'vendor/fonts/inter-latin-400-normal.woff2', 'vendor/fonts/inter-latin-700-normal.woff2',
  'vendor/fonts/inter-latin-ext-400-normal.woff2', 'vendor/fonts/inter-latin-ext-700-normal.woff2',
  'vendor/fonts/jetbrains-mono-latin-400-normal.woff2', 'vendor/fonts/jetbrains-mono-latin-700-normal.woff2',
  'vendor/fonts/jetbrains-mono-latin-ext-400-normal.woff2', 'vendor/fonts/jetbrains-mono-latin-ext-700-normal.woff2',
];

self.addEventListener('install', (e) => e.waitUntil((async () => {
  await (await caches.open(CACHE)).addAll(FILES);
  await self.skipWaiting();
})()));
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('fetch', (e) => {
  const { request } = e;
  if (request.method !== 'GET' || !request.url.startsWith(self.registration.scope)) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const response = await fetch(request);
      if (response.status === 200) await cache.put(request, response.clone());
      return response;
    } catch (error) {
      const saved = await cache.match(request, { ignoreSearch: true });
      if (saved) return saved;
      throw error;
    }
  })());
});
