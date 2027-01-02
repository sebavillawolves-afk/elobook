# Elobook

Registro personal de libros y mangas. HTML, CSS y JavaScript, sin framework ni compilación.

| Archivo | Qué hace |
|---|---|
| `app/js/biblioteca.js` | Reglas: estados, fechas, totales, rangos y respaldo |
| `app/js/almacen.js` | Único lugar donde se guarda la biblioteca. Usa el navegador del equipo |
| `app/js/buscador.js` | Sugerencias, búsqueda y "Quizás quisiste decir" |
| `app/js/openlibrary.js` | Libros de Open Library: orden, duplicados, fichas y autores |
| `app/js/espanol.js` | Apple Books: contraportada en español, portada y puntaje. Es la primera opción para los tres |
| `app/js/sagas.js` | Orden de las sagas, con Wikidata |
| `app/js/descargas.js` y `app/sw.js` | Portadas descargadas y app disponible sin conexión. Un archivo nuevo en `app/js/` debe sumarse a la lista de `sw.js` |
| `app/js/traductor.js` | Traducción con MyMemory; guarda cada trozo |
| `app/js/red.js` | Turnos, reintentos y respuestas guardadas (IndexedDB, aparte de la biblioteca) |
| `app/js/texto.js` | Parecido entre textos, limpieza de títulos y sinopsis, idioma y géneros |
| `app/datos/mangas.json` | Series de manga para el buscador. Hoy vacío |
| `app/js/catalogo.js` | 30 títulos ficticios de ejemplo |
| `app/js/portadas.js` | Portadas dibujadas y color de fondo de las fichas |
| `app/js/app.js` | Pantallas y navegación |

## Formato de `app/datos/mangas.json`

La app lo lee al abrir y suma sus series al buscador. Una serie que no cumpla el formato se omite.

```json
{ "version": 1, "actualizado": "2027-02-01", "fuente": "MangaDex", "series": [
  { "id": "md-<id de MangaDex>", "titulo": "…", "otros": ["otros nombres para buscarla"], "autor": "…", "tomos": 6,
    "puntaje": 4.5, "lectores": 1200, "anio": 2019, "generos": ["Misterio"], "sinopsis": "…", "traducida": true,
    "portada": "datos/portadas/archivo.jpg o null" } ] }
```

El puntaje va de 0 a 5 (el de MangaDex, dividido por 2).

## Probar

- Reglas y totales: `node --test pruebas/app/*.test.mjs`
- Celular y computador: `python3 pruebas/app/navegador.py` (requiere Playwright)
- Buscador con las fuentes reales: en GitHub, Actions > "Probar buscador con fuentes reales" > Run workflow
- Ver la app en el equipo: `python3 -m http.server -d app`

## Publicar

Cada cambio en `app/` corre las pruebas y, si pasan, se publica en GitHub Pages. El repositorio debe ser público y en Settings > Pages la fuente debe ser "GitHub Actions".

Tipografía: Schibsted Grotesk, licencia en `app/fuentes/LICENSE.txt`.
