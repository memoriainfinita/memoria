// Textos de la interfaz. Los de index.html se rellenan desde data-i18n, data-i18n-title,
// data-i18n-placeholder y data-i18n-label.
import { getPref, setPref } from './persist.js';

const STRINGS = {
  es: {
    menu: 'Mostrar u ocultar el árbol', save: 'Guardar', settings: 'Ajustes', close: 'Cerrar',
    openFolder: 'Abrir carpeta', loading: 'Cargando…', reconnect: 'Reconectar',
    search: 'Buscar', searchHint: 'Buscar por nombre y contenido', noResults: 'Sin resultados',
    newFile: '+ archivo', newFileHint: 'Nuevo archivo en la carpeta raíz',
    edit: 'Editar', split: 'Dividir', preview: 'Ver', viewMode: 'Vista',
    editor: 'Texto de la nota', write: 'Escribe en Markdown…', files: 'Archivos', tabs: 'Pestañas abiertas',
    resize: 'Ancho del árbol',
    appearance: 'Apariencia', language: 'Idioma', background: 'Fondo', accent: 'Acento', textSize: 'Tamaño del texto',
    font: 'Fuente', fontSystem: 'Sistema (sans)', fontCustom: 'Personalizada…',
    fontName: 'Nombre de la fuente', fontCustomHint: 'Usa la fuente instalada; si no está, la descarga de Google Fonts',
    showExt: 'Mostrar extensiones', autosave: 'Guardado automático', enabled: 'Activado', interval: 'Intervalo (s)',
    shortcuts: 'Atajos de teclado', kbSave: 'Guardar', kbSearch: 'Buscar', kbClose: 'Cerrar pestaña',
    kbSidebar: 'Mostrar el árbol', kbNew: 'Nuevo archivo', kbToggle: 'Editar o ver',
    pressKey: 'Pulsa…', kbReserved: 'El navegador se queda con {combo} y no llega a la app. Elige otra combinación.',
    kbTaken: '{combo} ya se usa para «{action}».',
    accept: 'Aceptar', cancel: 'Cancelar', overwrite: 'Sobrescribir', reload: 'Recargar', del: 'Eliminar', move: 'Mover',
    unsupported: 'Este navegador no deja abrir carpetas del disco. memoria funciona en Chrome, Edge y otros navegadores basados en Chromium, en un ordenador.',
    insecure: 'El navegador solo deja abrir carpetas en páginas seguras: usa https o localhost.',
    welcome: 'Abre una carpeta para ver y editar sus notas.',
    root: 'raíz', ctxOpenOther: 'Se cerrarán las pestañas abiertas. ¿Abrir otra carpeta?',
    ctxOpenDirty: (v) => `Hay ${v.n} ${v.n === 1 ? 'pestaña' : 'pestañas'} con cambios sin guardar que se perderán. ¿Abrir otra carpeta?`,
    closeDirty: '«{name}» tiene cambios sin guardar. ¿Cerrar sin guardarlos?',
    closeManyDirty: (v) => `Hay ${v.n} ${v.n === 1 ? 'pestaña' : 'pestañas'} con cambios sin guardar. ¿Cerrar sin guardarlos?`,
    closeThis: 'Cerrar', closeOthers: 'Cerrar otras', closeLeft: 'Cerrar a la izquierda', closeRight: 'Cerrar a la derecha',
    unsaved: 'sin guardar',
    noteMissing: 'No se encuentra «{name}» en la carpeta.', cannotOpen: 'memoria no puede abrir este tipo de archivo: {name}',
    noHeading: 'La nota no tiene el título «{name}».',
    addFile: '+ archivo', addDir: '+ carpeta', rename: 'Renombrar', moveTo: 'Mover a…', duplicate: 'Duplicar', copySuffix: '-copia',
    askFile: 'Nombre del archivo. Sin extensión, se crea como .md:', askDir: 'Nombre de la carpeta:', askRename: 'Nombre nuevo de «{name}»:',
    askMoveTo: 'Mover «{name}» a:', askMove: '¿Mover «{name}» a «{dir}»?',
    askDelete: '¿Eliminar «{name}»? No va a la papelera.',
    askDeleteDirty: '¿Eliminar «{name}»? Tiene cambios sin guardar y no va a la papelera.',
    askDeleteDir: (v) => `¿Eliminar la carpeta «${v.name}» con todo su contenido (${v.n} ${v.n === 1 ? 'archivo' : 'archivos'} a la vista)? No va a la papelera.`,
    brokenLinks: (v) => `${v.n} ${v.n === 1 ? 'nota enlaza' : 'notas enlazan'} con el nombre o la ruta anterior, y sus enlaces ya no llegan: ${v.list}`,
    errName: 'Ese nombre no sirve para un archivo. No puede llevar \\ / : * ? " < > | ni terminar en punto o espacio.',
    errExists: 'Ya existe «{name}» en esa carpeta. No se ha tocado.',
    errCopy: 'La copia de «{name}» no coincide con el original, que sigue en su sitio.',
    errInside: 'Una carpeta no se puede mover dentro de sí misma.',
    errPermission: 'El navegador no tiene permiso para escribir en la carpeta.',
    errNotFound: 'El archivo o la carpeta ya no está en el disco.',
    errGeneric: 'No se ha podido completar: {msg}',
    changedOutside: '«{name}» ha cambiado fuera de memoria y tienes cambios sin guardar. ¿Recargarlo y perder los tuyos?',
    saveConflict: '«{name}» ha cambiado fuera de memoria desde que lo abriste.',
    saveGone: '«{name}» ya no está en el disco. ¿Crearlo de nuevo con lo que tienes en pantalla?',
    saveUtf8: '«{name}» usa una codificación antigua ({enc}) que no puede guardar algún carácter nuevo. ¿Guardarlo como UTF-8?',
    autosaveHeld: 'Sin guardado automático en «{name}»: guárdalo a mano para decidir qué hacer.',
    saved: '«{name}» guardado', skipped: (v) => `${v.n} ${v.n === 1 ? 'archivo no se ha podido' : 'archivos no se han podido'} leer y no ${v.n === 1 ? 'aparece' : 'aparecen'} en la búsqueda.`,
    backlinks: '↩ enlaces', text: 'texto', noTarget: 'No hay otra carpeta a la que moverlo.',
  },
  en: {
    menu: 'Show or hide the tree', save: 'Save', settings: 'Settings', close: 'Close',
    openFolder: 'Open folder', loading: 'Loading…', reconnect: 'Reconnect',
    search: 'Search', searchHint: 'Search by name and content', noResults: 'No results',
    newFile: '+ file', newFileHint: 'New file in the root folder',
    edit: 'Edit', split: 'Split', preview: 'View', viewMode: 'View mode',
    editor: 'Note text', write: 'Write in Markdown…', files: 'Files', tabs: 'Open tabs',
    resize: 'Tree width',
    appearance: 'Appearance', language: 'Language', background: 'Background', accent: 'Accent', textSize: 'Text size',
    font: 'Font', fontSystem: 'System (sans)', fontCustom: 'Custom…',
    fontName: 'Font name', fontCustomHint: 'Uses the installed font, or downloads it from Google Fonts',
    showExt: 'Show extensions', autosave: 'Autosave', enabled: 'On', interval: 'Interval (s)',
    shortcuts: 'Keyboard shortcuts', kbSave: 'Save', kbSearch: 'Search', kbClose: 'Close tab',
    kbSidebar: 'Show the tree', kbNew: 'New file', kbToggle: 'Edit or view',
    pressKey: 'Press…', kbReserved: 'The browser keeps {combo} and the app never receives it. Choose another combination.',
    kbTaken: '{combo} is already used for “{action}”.',
    accept: 'OK', cancel: 'Cancel', overwrite: 'Overwrite', reload: 'Reload', del: 'Delete', move: 'Move',
    unsupported: 'This browser cannot open folders on your disk. memoria works in Chrome, Edge and other Chromium-based browsers, on a computer.',
    insecure: 'The browser only opens folders on secure pages: use https or localhost.',
    welcome: 'Open a folder to read and edit its notes.',
    root: 'root', ctxOpenOther: 'The open tabs will be closed. Open another folder?',
    ctxOpenDirty: (v) => `${v.n} ${v.n === 1 ? 'tab has' : 'tabs have'} unsaved changes that will be lost. Open another folder?`,
    closeDirty: '“{name}” has unsaved changes. Close without saving them?',
    closeManyDirty: (v) => `${v.n} ${v.n === 1 ? 'tab has' : 'tabs have'} unsaved changes. Close without saving them?`,
    closeThis: 'Close', closeOthers: 'Close others', closeLeft: 'Close to the left', closeRight: 'Close to the right',
    unsaved: 'unsaved',
    noteMissing: '“{name}” is not in the folder.', cannotOpen: 'memoria cannot open this kind of file: {name}',
    noHeading: 'The note has no heading “{name}”.',
    addFile: '+ file', addDir: '+ folder', rename: 'Rename', moveTo: 'Move to…', duplicate: 'Duplicate', copySuffix: '-copy',
    askFile: 'File name. Without an extension it is created as .md:', askDir: 'Folder name:', askRename: 'New name for “{name}”:',
    askMoveTo: 'Move “{name}” to:', askMove: 'Move “{name}” to “{dir}”?',
    askDelete: 'Delete “{name}”? It does not go to the recycle bin.',
    askDeleteDirty: 'Delete “{name}”? It has unsaved changes and does not go to the recycle bin.',
    askDeleteDir: (v) => `Delete the folder “${v.name}” and everything in it (${v.n} visible ${v.n === 1 ? 'file' : 'files'})? It does not go to the recycle bin.`,
    brokenLinks: (v) => `${v.n} ${v.n === 1 ? 'note links' : 'notes link'} to the old name or path, and those links no longer work: ${v.list}`,
    errName: 'That name does not work for a file. It cannot contain \\ / : * ? " < > | or end with a dot or a space.',
    errExists: '“{name}” already exists in that folder. It has not been touched.',
    errCopy: 'The copy of “{name}” does not match the original, which is still in place.',
    errInside: 'A folder cannot be moved inside itself.',
    errPermission: 'The browser has no permission to write to the folder.',
    errNotFound: 'The file or folder is no longer on the disk.',
    errGeneric: 'It could not be completed: {msg}',
    changedOutside: '“{name}” changed outside memoria and you have unsaved changes. Reload it and lose yours?',
    saveConflict: '“{name}” has changed outside memoria since you opened it.',
    saveGone: '“{name}” is no longer on the disk. Create it again with what is on screen?',
    saveUtf8: '“{name}” uses an old encoding ({enc}) that cannot store a new character. Save it as UTF-8?',
    autosaveHeld: 'Autosave is on hold for “{name}”: save it yourself to decide what to do.',
    saved: '“{name}” saved', skipped: (v) => `${v.n} ${v.n === 1 ? 'file' : 'files'} could not be read and will not appear in searches.`,
    backlinks: '↩ links', text: 'text', noTarget: 'There is no other folder to move it to.',
  },
};

const detect = () => (navigator.languages || [navigator.language]).map(l => l.slice(0, 2)).find(l => STRINGS[l]) || 'en';
let lang = STRINGS[getPref('lang')] ? getPref('lang') : detect();

export const getLang = () => lang;
export function setLang(value) { lang = value; setPref('lang', value); applyLang(); }

export function t(key, vars = {}) {
  const s = STRINGS[lang][key];
  if (typeof s === 'function') return s(vars);
  return s.replace(/\{(\w+)\}/g, (_, k) => vars[k]);
}

export function applyLang(root = document) {
  document.documentElement.lang = lang;
  for (const el of root.querySelectorAll('[data-i18n]')) el.textContent = t(el.dataset.i18n);
  for (const el of root.querySelectorAll('[data-i18n-title]')) el.title = t(el.dataset.i18nTitle);
  for (const el of root.querySelectorAll('[data-i18n-placeholder]')) el.placeholder = t(el.dataset.i18nPlaceholder);
  for (const el of root.querySelectorAll('[data-i18n-label]')) el.setAttribute('aria-label', t(el.dataset.i18nLabel));
}
