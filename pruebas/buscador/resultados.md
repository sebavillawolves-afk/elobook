# Prueba del buscador

2027-01-01T17:20:50.823Z. 18 libros. Cada número indica cuántos casos muestran el libro correcto.

| Situación | Método | En primer lugar | Entre los 5 primeros |
|---|---|---|---|
| Título a medio escribir | Open Library normal | 3 | 3 |
| Título a medio escribir | Open Library con comodín | 3 | 4 |
| Título a medio escribir | Wikipedia en español | 14 | 15 |
| Título con errores | Open Library normal | 0 | 0 |
| Título con errores | Open Library difusa + parecido | 0 | 0 |
| Título con errores | Wikipedia en español | 10 | 11 |
| Autor y título con errores | Obras del autor + parecido | 7 | 7 |

Combinados, entre los 5 primeros: a medio escribir 17; con errores 11.

## Tiempo de respuesta (mediana)

- OL búsqueda: 1599 ms (40 consultas)
- Wikipedia: 98 ms (36 consultas)
- OL difusa: 1408 ms (18 consultas)
- OL autores: 963 ms (26 consultas)
- OL obras del autor: 3349 ms (10 consultas)
