# memoria

[![Demo en vivo](https://img.shields.io/badge/demo-en_vivo-569cd6?style=flat-square&logo=googlechrome&logoColor=white)](https://memoriainfinita.github.io/memoria/)
[![License: GPL v3](https://img.shields.io/badge/license-GPL_v3-blue?style=flat-square)](LICENSE)
[![Vanilla JS](https://img.shields.io/badge/vanilla-JS-f7df1e?style=flat-square&logo=javascript&logoColor=black)](https://developer.mozilla.org/docs/Web/JavaScript)

Editor de notas y archivos de texto local-first. Sin base de datos, sin servidor, sin instalación. Trabaja directamente con tus archivos.

Compatible con vaults de Obsidian y cualquier carpeta con archivos de texto. **[Guía de uso](docs/guide/README.md)**.

![Memoria con una carpeta de notas abierta: el árbol a la izquierda y la nota en vista dividida, con el texto y su dibujo](docs/memoria-demo.png)

## Características

- Abre cualquier carpeta de tu disco y lee y escribe los archivos directamente
- Árbol con subcarpetas. `.git` y `node_modules` no se muestran
- Tres vistas: editar, dividida (se dibuja mientras escribes) y ver
- Markdown con enlaces `[[nota]]`, `[[nota#título]]` y `[[nota|alias]]`, imágenes de la carpeta, tablas, código resaltado, enlaces entrantes y frontmatter YAML oculto
- Texto plano y código con la sintaxis resaltada
- Imágenes, audio, vídeo y PDF en modo de solo lectura
- Búsqueda por nombre y contenido
- Crear, renombrar, mover y borrar archivos y carpetas, y duplicar archivos, con el menú contextual, arrastrando o con el teclado
- Nunca sobrescribe otro archivo al crear, mover o duplicar
- Conserva la codificación y los saltos de línea de cada archivo
- Avisa si otro programa ha cambiado el archivo que estás editando, y no lo pisa
- Restaura la carpeta y las pestañas al recargar
- Fondo, acento, fuente, tamaño y atajos configurables. Guardado automático opcional
- En español e inglés, manejable con teclado y sin conexión tras la primera visita

## Formatos soportados

Markdown: `.md`

Texto plano: `.txt` `.text` `.rst` `.org` `.log` `.csv`

Código: `.js` `.ts` `.jsx` `.tsx` `.html` `.htm` `.css` `.scss` `.json` `.yaml` `.yml` `.toml` `.ini` `.xml` `.py` `.sh` `.bat` `.ps1` `.rb` `.php` `.java` `.c` `.cpp` `.h` `.go` `.rs` `.swift` `.kt` `.sql`

Sin extensión: dotfiles (`.gitignore`, `.env`, `.bashrc`…) y nombres conocidos (`Dockerfile`, `Makefile`, `LICENSE`, `README`, `CHANGELOG`, `AUTHORS`, `NOTICE`)

Multimedia (previsualización solo lectura): `.png` `.jpg` `.jpeg` `.gif` `.webp` `.svg` `.bmp` `.ico` `.avif` `.mp3` `.wav` `.ogg` `.oga` `.flac` `.m4a` `.aac` `.mp4` `.webm` `.mov` `.mkv` `.m4v` `.pdf`

## Uso

Requiere un servidor local por la restricción de ES6 modules en Chrome con `file://`.

**Python:**
```bash
cd <carpeta-del-proyecto>
python -m http.server 8080
```
Luego abre `http://localhost:8080` en Chrome o Edge.

**Node:**
```bash
npx serve .
```

1. Haz clic en **Abrir carpeta** y selecciona tu carpeta de notas
2. Navega el árbol, abre archivos, edita y guarda
3. Al recargar, la sesión se restaura automáticamente

## Atajos de teclado

| Atajo | Acción |
|-------|--------|
| Ctrl+S | Guardar |
| Ctrl+F | Buscar |
| Alt+W | Cerrar pestaña |
| Ctrl+B | Mostrar u ocultar el árbol |
| Alt+N | Nuevo archivo |
| Ctrl+E | Editar o ver |

Se cambian en Ajustes. `Ctrl+W`, `Ctrl+N` y `Ctrl+T` no se pueden usar: el navegador se los queda.

En el árbol: flechas para moverse, `Intro` para abrir, `F2` para renombrar, `Supr` para borrar y `Mayús+F10` para el menú.

## Requisitos

- Chrome o Edge — usa [File System Access API](https://developer.mozilla.org/en-US/docs/Web/API/File_System_Access_API) (no disponible en Firefox)
- Sin npm ni compilación: las librerías van en `vendor/`

## Arquitectura

```
index.html          estructura y política de seguridad (CSP)
app.js              estado, pestañas, guardado y operaciones con archivos
style.css           tema, derivado del fondo y el acento elegidos
sw.js               copia de la app para abrirla sin conexión
modules/
  fileSystem.js     árbol, índice de búsqueda, copiar, mover y borrar
  paths.js          rutas y resolución de enlaces entre notas
  text.js           codificación y saltos de línea
  links.js          Markdown a HTML saneado, enlaces y enlaces entrantes
  editor.js         vistas del editor
  tree.js           árbol con teclado y arrastre
  tabs.js  search.js  modal.js  contextmenu.js
  settings.js       ajustes, tema y atajos
  i18n.js           textos en los dos idiomas
  persist.js        IndexedDB y preferencias
vendor/             librerías y fuentes, con sus licencias
tests/
```

En `vendor/`: marked 18.4.4, DOMPurify 3.5.2, highlight.js 11.13.0 (con PowerShell y DOS), JetBrains Mono e Inter. La app solo contacta con otro servidor si eliges una fuente personalizada (Google Fonts) o si una nota contiene imágenes de internet.

## Pruebas

```bash
node --test tests/unit.test.mjs
PLAYWRIGHT=file:///ruta/a/playwright/index.mjs node --test tests/app.test.mjs   # Chrome
```

## Licencia

GPL-3.0. Ver `LICENSE`.

## Credits

Desarrollado por [@memoriainfinita](https://github.com/memoriainfinita) con la asistencia de Claude (Anthropic): Opus 4.8 y Sonnet 4.6.
