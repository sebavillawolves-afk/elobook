# Prueba del buscador

2027-01-01T17:24:50.778Z. 18 libros. Cada número indica cuántos casos muestran el libro correcto.

| Situación | Método | En primer lugar | Entre los 5 primeros |
|---|---|---|---|
| Título a medio escribir | Open Library normal | 3 | 3 |
| Título a medio escribir | Wikipedia en español | 14 | 16 |
| Título con errores | Open Library normal | 0 | 0 |
| Título con errores | Wikipedia en español | 10 | 11 |
| Autor y título con errores | Autor corregido con Wikipedia + sus obras en Open Library | 10 | 10 |

Combinados, entre los 5 primeros: a medio escribir 16; con errores 11.

## Tiempo de respuesta (mediana)

- OL búsqueda: 1136 ms (36 consultas)
- Wikipedia: 133 ms (84 consultas)
- OL autores: 793 ms (17 consultas)
- OL obras del autor: 3174 ms (16 consultas)
