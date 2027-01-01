# Elobook

Registro personal de libros y mangas. HTML, CSS y JavaScript, sin framework ni compilación.

| Archivo | Qué hace |
|---|---|
| `app/js/biblioteca.js` | Reglas: estados, fechas, totales, rangos y respaldo |
| `app/js/almacen.js` | Único lugar donde se guarda la biblioteca. Hoy usa el navegador; después, Firebase |
| `app/js/catalogo.js` | 30 títulos ficticios de ejemplo |
| `app/js/portadas.js` | Portadas dibujadas y color de fondo de las fichas |
| `app/js/app.js` | Pantallas y navegación |

## Probar

- Reglas y totales: `node --test pruebas/app/*.test.mjs`
- Celular y computador: `python3 pruebas/app/navegador.py` (requiere Playwright)
- Ver la app en el equipo: `python3 -m http.server -d app`

## Publicar

Cada cambio en `app/` corre las pruebas y, si pasan, se publica en GitHub Pages. El repositorio debe ser público y en Settings > Pages la fuente debe ser "GitHub Actions".

Tipografía: Schibsted Grotesk, licencia en `app/fuentes/LICENSE.txt`.
