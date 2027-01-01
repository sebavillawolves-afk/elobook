// 30 títulos de ejemplo, todos ficticios: 22 libros y 8 series.
// En los chats 4 y 6 los reemplazan el buscador y el catálogo mensual.
// color y dibujo solo sirven para la portada dibujada; una portada real irá en "portada".

const L = (id, titulo, autor, color, acento, dibujo, alto, puntaje, lectores, paginas, anio, editorial, generos, sinopsis) =>
  ({ id, tipo: 'libro', titulo, autor, color, acento, dibujo, alto, puntaje, lectores, paginas, anio, editorial, generos, sinopsis });
const M = (id, titulo, autor, color, acento, dibujo, tomos, puntaje, lectores, generos, sinopsis) =>
  ({ id, tipo: 'manga', titulo, autor, color, acento, dibujo, alto: 1.42, tomos, puntaje, lectores, generos, sinopsis });

export const TITULOS = [
  L('ej-casa-mareas', 'La casa de las mareas', 'Inés Arrabal', '#1B5272', '#F2D6A2', 'olas', 1.5, 4.1, 312, 312, 2024, 'Ediciones del Muelle', ['Novela', 'Misterio'], 'Cuando la marea baja, Amparo encuentra la puerta de una casa que nadie en el pueblo recuerda haber construido. Adentro hay una mesa puesta para siete.'),
  L('ej-atlas-pequenas', 'Atlas de las cosas pequeñas', 'Inés Arrabal', '#F6C32C', '#17211E', 'puntos', 1.5, 3.9, 188, 204, 2021, 'Ediciones del Muelle', ['Ensayo'], 'Un botón, una llave sin puerta, un boleto de micro. Cada capítulo sigue la historia de un objeto que alguien no quiso botar.'),
  L('ej-anden', 'Andén diecisiete', 'Tomás Echeñique', '#E4472B', '#FBE9D7', 'rieles', 1.55, 4.3, 540, 268, 2023, 'Línea Sur', ['Policial'], 'Todas las noches un tren se detiene en un andén que no figura en los planos. La inspectora Rojas decide subirse.'),
  L('ej-ceniza', 'Ceniza y azahar', 'Lucía Montalbán', '#8C2F45', '#F4B9A7', 'hojas', 1.5, 3.6, 97, 356, 2022, 'Alba Norte', ['Novela', 'Histórica'], 'Dos hermanas heredan un naranjal quemado y las deudas de quien lo encendió.'),
  L('ej-invierno', 'El invierno de los relojeros', 'Bruno Salvatierra', '#14213D', '#E9C46A', 'luna', 1.6, 4.6, 1204, 488, 2019, 'Alba Norte', ['Fantasía'], 'En una ciudad donde el tiempo se fabrica a mano, el último taller recibe un encargo imposible: una hora que no termine.'),
  L('ej-sal', 'Manual para cruzar la sal', 'Bruno Salvatierra', '#F06543', '#14213D', 'sol', 1.5, 4.2, 655, 420, 2022, 'Alba Norte', ['Fantasía', 'Aventura'], 'Una cartógrafa sin mapas guía a doce desconocidos por un desierto que cambia de forma al amanecer.'),
  L('ej-botanica', 'Botánica del desvelo', 'Renata Quiroga', '#1F4A3D', '#CDE7B0', 'hojas', 1.45, 4.0, 143, 176, 2020, 'Hoja Suelta', ['Poesía'], 'Poemas escritos entre las tres y las cinco de la mañana, ordenados según la planta que florece a esa hora.'),
  L('ej-cordillera', 'Cordillera adentro', 'Matías Fuenzalida', '#2E6F8E', '#FFFFFF', 'montes', 1.55, 4.4, 389, 298, 2024, 'Línea Sur', ['Crónica', 'Viajes'], 'Un profesor rural recorre a pie las escuelas que ya cerraron y busca a quienes aprendieron a leer en ellas.'),
  L('ej-silencio', 'La aritmética del silencio', 'Olga Brandt', '#EDE6D6', '#1B5272', 'arcos', 1.5, 3.8, 276, 232, 2018, 'Hoja Suelta', ['Novela'], 'Una profesora de matemáticas deja de hablar un lunes. Sus alumnos deciden demostrar por qué.'),
  L('ej-faro', 'Faro sin isla', 'Tomás Echeñique', '#0E3B43', '#F6C32C', 'luna', 1.5, 4.1, 421, 302, 2020, 'Línea Sur', ['Policial'], 'El farero desapareció hace diez años. La luz se sigue encendiendo a la misma hora.'),
  L('ej-pan', 'Breve historia del pan ajeno', 'Cayetana Ríos', '#C98B3B', '#3B1F0E', 'arcos', 1.45, 4.5, 812, 250, 2023, 'Mesa Larga', ['Historia', 'Cocina'], 'Diez panes que llegaron en la maleta de alguien y se quedaron a vivir en otro barrio.'),
  L('ej-maquina', 'La máquina de olvidar', 'Dario Vence', '#3D348B', '#F7B801', 'puntos', 1.55, 4.2, 930, 344, 2025, 'Órbita', ['Ciencia ficción'], 'El tratamiento borra un solo recuerdo. Nadie les advirtió que los demás irían detrás.'),
  L('ej-ultima-orbita', 'Última órbita', 'Dario Vence', '#17211E', '#F06543', 'sol', 1.55, 4.0, 488, 376, 2021, 'Órbita', ['Ciencia ficción'], 'Tres astronautas descubren que la voz que los guía desde la Tierra lleva un año muerta.'),
  L('ej-jardinero', 'El jardinero nocturno', 'Lucía Montalbán', '#2E9C86', '#0B2F2A', 'hojas', 1.5, 3.4, 64, 214, 2024, 'Alba Norte', ['Terror'], 'Las plantas del edificio amanecen regadas. Nadie tiene llave de la azotea.'),
  L('ej-cartas', 'Cartas a una casa vacía', 'Renata Quiroga', '#F8D3C6', '#8C2F45', 'rieles', 1.5, null, 0, 148, 2026, 'Hoja Suelta', ['Epistolar'], 'Durante un año, una mujer escribe a la dirección donde creció. En diciembre llega una respuesta.'),
  L('ej-pez', 'El pez que aprendió a esperar', 'Simón Alarcón', '#3A86C8', '#FFD166', 'olas', 1.25, 4.7, 1530, 48, 2022, 'Tren de Papel', ['Infantil'], 'Todos en el estanque tienen prisa, menos Bruno, que quiere ver qué pasa si se queda quieto.'),
  L('ej-deuda', 'La deuda de los gorriones', 'Cayetana Ríos', '#7A5C58', '#F2E2C4', 'montes', 1.5, 3.9, 205, 390, 2017, 'Mesa Larga', ['Histórica'], 'Una panadera lleva la cuenta de lo que le debe cada familia del pueblo, también lo que no es dinero.'),
  L('ej-vidrio', 'Hermanas de vidrio', 'Olga Brandt', '#B8D8D8', '#17404A', 'arcos', 1.55, 4.3, 367, 328, 2025, 'Hoja Suelta', ['Novela', 'Misterio'], 'Una fábrica de cristal, tres hermanas y una copa que no se quiebra.'),
  L('ej-correr', 'Correr despacio', 'Matías Fuenzalida', '#FF8552', '#FFFFFF', 'rieles', 1.5, 3.7, 118, null, 2021, 'Línea Sur', ['Memorias'], 'Lo que aprendió el autor al llegar último en cuarenta y dos maratones.'),
  L('ej-biblioteca', 'La bibliotecaria del puerto', 'Julia Serrat', '#264653', '#E76F51', 'olas', 1.5, 4.4, 702, 410, 2023, 'Ediciones del Muelle', ['Histórica'], 'Los barcos traen libros prohibidos entre los sacos de azúcar. Elvira decide a quién prestárselos.'),
  L('ej-gravedad', 'Gravedad para principiantes', 'Julia Serrat', '#E9C46A', '#3D348B', 'sol', 1.5, 4.1, 259, 286, 2024, 'Ediciones del Muelle', ['Romance'], 'Ella estudia por qué caen las cosas. Él trabaja evitando que se caigan.'),
  L('ej-lobos', 'Los lobos también rezan', 'Simón Alarcón', '#4A4E69', '#F2E9E4', 'montes', 1.6, 3.9, 334, 452, 2018, 'Alba Norte', ['Fantasía', 'Terror'], 'En el monasterio hay una regla que nadie explica: con luna llena, las puertas se cierran por dentro.'),

  M('ej-kuro', 'Kuro y el río', 'Nao Terashima', '#F06543', '#17211E', 'olas', 6, 4.5, 2140, ['Fantasía', 'Drama'], 'Un gato callejero guía cada noche a un pasajero distinto hasta la otra orilla. Nadie le ha preguntado a Kuro qué hay allá, hasta que sube Hana.'),
  M('ej-hoshi', 'Estación Hoshi', 'Rei Kanzaki', '#3D348B', '#F7B801', 'luna', 9, 4.2, 980, ['Ciencia ficción'], 'Una estación de servicio en medio del cinturón de asteroides, dos empleados y clientes que nunca son los mismos.'),
  M('ej-ramen', 'El último ramen de Aoi', 'Mika Oonuki', '#F6C32C', '#8C2F45', 'sol', 4, 4.4, 1310, ['Cocina', 'Vida cotidiana'], 'El local cierra en cien días. Aoi promete inventar un plato nuevo en cada uno.'),
  M('ej-espada', 'La espada que no corta', 'Jun Hatakeyama', '#B23A48', '#FCEFEF', 'rieles', 24, 4.6, 5820, ['Acción', 'Aventura'], 'Sota hereda la espada más famosa del reino y descubre que no tiene filo. Igual sale a buscar a quien se la regaló a su padre.'),
  M('ej-club', 'Club de astronomía diurna', 'Yuzu Fukami', '#3A86C8', '#FFFFFF', 'puntos', 7, 4.0, 640, ['Escolar', 'Comedia'], 'El único horario libre del salón es el mediodía. Cuatro estudiantes insisten en buscar estrellas.'),
  M('ej-niebla', 'Detective de la niebla', 'Shiro Amagai', '#54625D', '#DCE9E4', 'montes', 12, 4.3, 1760, ['Misterio'], 'Nanase resuelve casos que solo existen mientras dura la niebla. Cuando se levanta, nadie los recuerda.'),
  M('ej-jardin', 'Jardín de máquinas', 'Rei Kanzaki', '#1F4A3D', '#F06543', 'hojas', 3, 3.8, 290, ['Ciencia ficción', 'Drama'], 'Un robot de riego sigue cuidando un invernadero que ya no tiene dueños.'),
  M('ej-saque', 'Saque al amanecer', 'Kenta Morioka', '#2E9C86', '#FFFFFF', 'arcos', 15, 4.1, 2035, ['Deporte'], 'El peor equipo de vóleibol de la prefectura entrena a las cinco de la mañana, porque a esa hora la cancha es gratis.'),
];

export const CATALOGO = new Map(TITULOS.map((t) => [t.id, t]));

// Lecturas inventadas para ver la app con contenido. Las fechas parten de "hoy" hacia atrás.
// [título, tomos o null, estado, días desde el término]
export const MUESTRA = [
  ['ej-casa-mareas', null, 'leyendo'], ['ej-anden', null, 'leyendo'], ['ej-kuro', [4], 'leyendo'],
  ['ej-maquina', null, 'porleer'], ['ej-cordillera', null, 'porleer'], ['ej-cartas', null, 'porleer'],
  ['ej-kuro', [5], 'porleer'], ['ej-hoshi', [3, 4], 'porleer'],
  ['ej-kuro', [1, 2, 3], 'leido', 20], ['ej-ceniza', null, 'leido', 34], ['ej-hoshi', [1, 2], 'leido', 51],
  ['ej-invierno', null, 'leido', 90], ['ej-pez', null, 'leido', 140], ['ej-pan', null, 'leido', 410],
  ['ej-lobos', null, 'abandonado'], ['ej-saque', [1], 'abandonado'],
];
