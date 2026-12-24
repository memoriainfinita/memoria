# Guía de memoria

Cómo se usa memoria para trabajar con una carpeta de notas. El [README](../../README.md) lista todo lo que hace; esta página es un recorrido corto.

memoria lee y escribe tus archivos directamente en el disco: no hay base de datos, ni servidor, ni cuenta. Funciona en **Chrome o Edge**, porque usa la File System Access API, que Firefox no tiene. Abre https://memoriainfinita.github.io/memoria/.

![El inicio: el botón «Abrir carpeta», el buscador y el árbol vacío](img/inicio.png)

## Abrir una carpeta

Pulsa **Abrir carpeta** y elige la carpeta de tus notas: puede ser un vault de Obsidian o cualquier carpeta con archivos de texto. El navegador te pide permiso la primera vez. Al recargar la página, la sesión se restaura: la carpeta y las pestañas que tenías abiertas.

![Una carpeta abierta: el árbol a la izquierda y una nota en Markdown, ya dibujada, con la barra de enlaces al pie](img/carpeta.png)

- El **árbol** de la izquierda muestra las carpetas y los archivos; los que memoria no sabe abrir salen atenuados
- Pulsa un archivo para abrirlo en una pestaña. Puedes tener varios abiertos a la vez
- El botón derecho sobre un archivo, una carpeta o una pestaña abre su menú: crear, renombrar, mover, duplicar, eliminar, y en las pestañas cerrar las demás o las de un lado. También se mueven arrastrando
- Eliminar borra del disco: no pasa por la papelera
- Al mover o renombrar una nota, memoria dice qué otras notas enlazaban con ella, pero no cambia esos enlaces

## Leer y escribir

- Las notas Markdown se ven ya dibujadas: títulos, tablas, código resaltado y enlaces. El frontmatter YAML no se muestra
- Arriba a la derecha se elige la vista: **Editar** es el texto sin procesar, **Ver** es la nota dibujada y **Dividir** pone las dos juntas y dibuja mientras escribes. `Ctrl+E` alterna entre editar y ver
- `[[nota]]` enlaza con otra nota, `[[nota#título]]` con uno de sus títulos y `[[nota|texto]]` cambia el texto que se ve. La barra de abajo lista las notas que enlazan con esta
- **Guardar** o `Ctrl+S` escribe el archivo. En Ajustes se puede activar el guardado automático, con su intervalo
- Los archivos de texto y de código se muestran tal cual, con el lenguaje resaltado; las imágenes, el audio, el vídeo y los PDF se previsualizan en modo de solo lectura
- Si otro programa cambia el archivo mientras lo tienes abierto, memoria lo recarga. Si tenías cambios sin guardar, te pregunta antes, y el guardado automático espera a que decidas

## Buscar

El campo de arriba (`Ctrl+F`) busca por nombre y por contenido en toda la carpeta. Escribe, y el árbol se sustituye por los resultados.

![Buscando «ensayo»: el resultado es la nota del diario que lo contiene](img/busqueda.png)

## Ajustes

El botón **Ajustes** abre el panel: el idioma, el color de fondo y el de acento, el tamaño y la fuente del texto, si se muestran las extensiones, el guardado automático y los atajos de teclado, que se pueden cambiar.

![El panel de ajustes: apariencia, guardado automático y atajos](img/ajustes.png)

| Atajo | Acción |
|---|---|
| `Ctrl+S` | Guardar |
| `Ctrl+F` | Buscar |
| `Alt+W` | Cerrar pestaña |
| `Ctrl+B` | Mostrar u ocultar el árbol |
| `Alt+N` | Nuevo archivo |
| `Ctrl+E` | Editar o ver |
