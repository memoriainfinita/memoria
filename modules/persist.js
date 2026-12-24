const DB_NAME = 'memoria-state';
const STORE   = 'data';

function _open() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess  = () => resolve(req.result);
    req.onerror    = () => reject(req.error);
  });
}

export async function dbGet(key) {
  const db = await _open();
  return new Promise((resolve, reject) => {
    const req = db.transaction(STORE).objectStore(STORE).get(key);
    req.onsuccess = () => resolve(req.result);
    req.onerror   = () => reject(req.error);
  });
}

export async function dbSet(key, value) {
  const db = await _open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).put(value, key);
    tx.oncomplete = resolve;
    tx.onerror    = () => reject(tx.error);
  });
}

// --- Preferencias ---
// Todas las páginas de github.io del mismo usuario comparten localStorage: las claves llevan prefijo.
// Las versiones anteriores no lo ponían; se copian una vez y no se borran, porque pueden ser de otra app.

const PREFIX = 'memoria:';
const LEGACY = ['sidebar-visible', 'sidebar-width', 'persist-tabs', 'persist-active-tab', 'keybindings', 'autosave',
  'autosave-interval', 'theme-bg', 'theme-accent', 'font-preset', 'font-custom', 'font-size', 'show-extensions'];

if (localStorage.getItem(PREFIX + 'migrated') === null) {
  for (const key of LEGACY) {
    const value = localStorage.getItem(key);
    if (value !== null) localStorage.setItem(PREFIX + key, value);
  }
  localStorage.setItem(PREFIX + 'migrated', '1');
}

export const getPref = (key, fallback = null) => localStorage.getItem(PREFIX + key) ?? fallback;
export const setPref = (key, value) => localStorage.setItem(PREFIX + key, String(value));

export function getJson(key, fallback) {
  try { return JSON.parse(getPref(key)) ?? fallback; } catch { return fallback; }
}
