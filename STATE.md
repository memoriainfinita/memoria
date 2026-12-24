---
created: 2026-06-04
last_updated: 2026-12-24
---

# Memoria

Editor de notas y texto sobre una carpeta del disco. JavaScript sin framework ni compilación. Solo navegadores Chromium, por la File System Access API.

## Status

- **Fase:** publicado en https://memoriainfinita.github.io/memoria/ (Pages sirve la rama `main`: un push publica)
- Lo que hace y cómo está organizado: `README.md`. Lo que ya pasó: `state-history.md`
- Probado en Chrome con una carpeta simulada (OPFS). Sin probar: una carpeta real del disco con esta versión, Edge, macOS y lectores de pantalla

## Patterns

- [archivos] Todo se identifica por su ruta desde la carpeta abierta, nunca por el nombre. Confirmed 2026-12.
- [archivos] Lo que escribe en disco va por `enqueue()` y comprueba antes que el destino no existe, sin distinguir mayúsculas. Confirmed 2026-12.
- [archivos] `text.js` devuelve los bytes que leyó si no hay cambios. Cualquier lectura de texto pasa por `decode`. Confirmed 2026-12.
- [seguridad] El HTML de una nota pasa siempre por `renderMarkdown`. Confirmed 2026-12.
- [textos] En `i18n.js`, en los dos idiomas; una prueba compara las claves. Confirmed 2026-12.
- [sin conexión] Un archivo nuevo de la app se añade a la lista de `sw.js`; una prueba lo comprueba. Confirmed 2026-12.

## Preferences

- **Interfaz:** estética de terminal, tema oscuro de partida, el árbol como navegación principal
- **Datos:** solo locales, sin nube

## Aparcado

- Números de línea en el editor o en los archivos de código. Falta decidir en cuál
- Actualizar los enlaces de las demás notas al mover o renombrar una. Hoy solo se avisa
