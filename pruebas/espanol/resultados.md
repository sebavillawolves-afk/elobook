# Sinopsis en español sin traducir

Prueba del 1 de enero de 2027 con 20 libros, desde la app publicada (`probar.py`).

| Fuente | Resultado |
|---|---|
| Apple Books, tienda de Chile | Sin clave y permite consultas desde la app. Entre 0,2 y 0,5 s. Primeros resultados con texto en español: 19 de 20; Sapiens se encontró al ampliar a 25 resultados |
| Wikipedia en español | Rápida, pero describe la obra y suele contar el final |
| Google Books sin clave | Rechaza las consultas (error 429) |

Recorrido completo de la app con las fuentes reales: `app.py`.

# Cantidad de votos

17 libros, `puntajes.py`. Ejemplos de votos:

| Libro | Open Library | Apple, mejor tienda en español | Apple Estados Unidos |
|---|---|---|---|
| Alas de sangre | 132 | 797 | 24.736 |
| La paciente silenciosa | 233 | 1.319 | 27.646 |
| La asistenta | 1 | 1.142 | No está |
| El infinito en un junco | 9 | 275 | 14 |

Apple entrega el promedio redondeado a medias estrellas; por eso muchos libros quedan cerca de 4,5.
