// Pruebas del buscador, la traducción y las fichas reales, sin conexión.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../../app/js/texto.js';
import * as B from '../../app/js/biblioteca.js';
import { pedirJSON } from '../../app/js/red.js';
import { traducir } from '../../app/js/traductor.js';
import { sinDuplicados, ordenar, elegirEdicion } from '../../app/js/openlibrary.js';
import { buscarPropios, clasificar, divisiones } from '../../app/js/buscador.js';
import { CATALOGO } from '../../app/js/catalogo.js';
import { crearAlmacen } from '../../app/js/almacen.js';

const libro = (x) => ({ id: 'ol-OL1W', tipo: 'libro', titulo: 'Dune', original: null, autor: 'Frank Herbert', autorId: 'OL79034A', portada: 'https://covers.openlibrary.org/b/id/1-M.jpg', puntaje: 4.3, lectores: 480, paginas: 600, anio: 1965, editorial: 'X', generos: ['Novela'], fuente: 'Open Library', ediciones: 1, _autores: ['Frank Herbert'], _claves: ['OL79034A'], _otros: [], ...x });

test('limpia títulos y sinopsis', () => {
  assert.equal(T.limpiarTitulo('Dune / Dune'), 'Dune');
  assert.equal(T.limpiarTitulo('Alas de sangre (Empíreo 1)'), 'Alas de sangre');
  assert.equal(T.limpiarTitulo('LA BODA DE LA ASISTENTA'), 'La boda de la asistenta');
  assert.equal(T.limpiarTitulo('1984'), '1984');
  assert.equal(T.limpiarTitulo('The Wise Man’s Fear [1/2]'), 'The Wise Man’s Fear');
  const s = T.limpiarSinopsis('***The Name of the Wind*** is by [Tad][1].\r\n\r\nSecond &amp; last.<br>\r\n\r\n([Source: publisher][5])\r\n\r\n  [1]: https://x.org/a\r\n----------\r\nAlso contained in: [X](/y)');
  assert.equal(s, 'The Name of the Wind is by Tad.\n\nSecond & last.');
  assert.equal(T.limpiarSinopsis({ type: '/type/text', value: 'Hola' }), 'Hola');
  assert.equal(T.limpiarSinopsis(undefined), '');
  assert.equal(T.limpiarSinopsis('Una novela \\(1866\\).\\[2\\] Fin.'), 'Una novela (1866). Fin.');
});

test('reconoce el idioma sin confiar en la ficha', () => {
  assert.equal(T.idiomaDe('En una posada en tierra de nadie, un hombre se dispone a relatar la historia de su vida.'), 'es');
  assert.equal(T.idiomaDe('Every day I clean the beautiful house top to bottom and collect her daughter from the school.'), 'en');
  assert.equal(T.idiomaDe('村上春樹の小説'), null);
});

test('los trozos respetan el máximo en bytes y no pierden texto', () => {
  const frase = 'El niño abrió la puerta, y añoró el jardín que nadie recordaba. ';
  for (const t of [frase.repeat(30).trim(), 'ñandú '.repeat(300).trim(), '村'.repeat(900)]) {
    const r = T.enTrozos(t);
    for (const x of r) assert.ok(new TextEncoder().encode(x).length <= 480);
    assert.equal(r.join('').replace(/\s/g, ''), t.replace(/\s/g, ''));
  }
});

test('un parecido bajo no alcanza para sugerir', () => {
  assert.ok(T.cobertura('garcia marques', 'Federico García Lorca') < 0.72);
  assert.ok(T.cobertura('garcia marques cien años soledat', 'Cien años de soledad novela de Gabriel García Márquez') > 0.85);
  assert.ok(T.parecido('cein años de soleda', 'Cien años de soledad') > 0.8);
});

test('distingue un resultado de algo solo parecido, y prueba faltas frecuentes', () => {
  assert.ok(T.contiene('poeta chileno', 'Poetas chilenos contemporáneos'));
  assert.ok(T.contiene('tokio blues murakami', 'Tokio Blues 村上春樹 Haruki Murakami'));
  assert.ok(!T.contiene('sapines', 'Sapins de Noël'));
  assert.ok(!T.contiene('la caza de los espiritus', 'La casa de los espíritus Isabel Allende'));
  assert.ok(T.variantes('alejandro sambra').includes('alejandro zambra'));
  assert.ok(T.variantes('abitos atomicos').includes('habitos atomicos'));
});

test('une fichas repetidas, conserva la más editada y rescata la portada', () => {
  const r = sinDuplicados([libro({ id: 'ol-OL2W', ediciones: 1, lectores: 0 }), libro({ ediciones: 156, portada: null }), libro({ id: 'ol-OL3W', titulo: 'Dune', autor: 'Otro Autor', _autores: ['Otro Autor'], _claves: ['OL9A'] }), libro({ id: 'ol-OL4W', titulo: 'Hijos de Dune' })]);
  assert.deepEqual(r.map((l) => l.id).sort(), ['ol-OL1W', 'ol-OL3W', 'ol-OL4W']);
  assert.ok(r.find((l) => l.id === 'ol-OL1W').portada);
  assert.equal(ordenar(r, 'dune')[0].id, 'ol-OL1W');
  const d = (x) => libro({ autor: 'Fiódor Dostoyevski', _autores: ['F'], _claves: ['OL22242A'], ...x });
  const c = sinDuplicados([libro({ id: 'ol-OL5W', titulo: 'Crimen y castigo', autor: 'José Cabrera', _autores: ['José Cabrera'], _claves: ['OL8A'], lectores: 0 }), d({ id: 'ol-OL6W', titulo: 'Crimen y Castigo', lectores: 2 }), d({ id: 'ol-OL7W', titulo: 'El crimen y el castigo', lectores: 171, ediciones: 900 })]);
  assert.deepEqual(ordenar(c, 'crimen y castigo').map((l) => l.id), ['ol-OL7W', 'ol-OL5W']);
});

test('elige título, datos y contraportada de las ediciones en español', () => {
  const spa = [{ key: '/languages/spa' }];
  const texto = 'En una posada en tierra de nadie, un hombre se dispone a relatar la historia de su vida, que solo él conoce.';
  const r = elegirEdicion([
    { title: 'The Name of the Wind', languages: [{ key: '/languages/eng' }], description: texto },
    { title: 'El Nombre del Viento', languages: spa, description: 'The story of a man who tells the tale of his life in an inn, and the world that shaped him over the years.' },
    { title: 'El nombre del viento (Crónica 1)', languages: spa, number_of_pages: 880, publishers: ['Plaza & Janés'], covers: [7], description: { value: texto } },
  ], 'The Name of the Wind');
  assert.deepEqual(r, { titulo: 'El nombre del viento', sinopsis: texto, paginas: 880, editorial: 'Plaza & Janés', portada: 'https://covers.openlibrary.org/b/id/7-M.jpg' });
  assert.equal(elegirEdicion([], 'X').titulo, null);
  assert.equal(elegirEdicion(['Habitos atomicos', 'Hábitos Atómicos', 'Hábitos atómicos'].map((title) => ({ title, languages: spa })), 'Atomic Habits').titulo, 'Hábitos atómicos');
});

test('las sugerencias separan libros y autores, y dejan fuera películas', () => {
  const r = clasificar([['Dune (novela)', 'novela de Frank Herbert'], ['Dune (película)', 'película basada en la novela'], ['Frank Herbert', 'escritor estadounidense'], ['Duna', undefined], ['Berserk', 'serie de manga de Kentaro Miura']].map(([title, description]) => ({ title, description })));
  assert.deepEqual(r.map((x) => [x.tipo, x.titulo]), [['obra', 'Dune'], ['autor', 'Frank Herbert'], ['obra', 'Berserk']]);
});

test('lo propio aparece mientras se escribe, también los mangas del catálogo', () => {
  const serie = { id: 'md-1', tipo: 'manga', titulo: 'Kuro y el río', otros: ['Kuro to Kawa'], autor: 'Nao Terashima', tomos: 6 };
  const lista = [libro({}), serie];
  assert.deepEqual(buscarPropios(lista, 'kur'), [serie]);
  assert.deepEqual(buscarPropios(lista, 'herb du').map((t) => t.id), ['ol-OL1W']);
  assert.deepEqual(buscarPropios(lista, 'kuro to ka'), [serie]);
  assert.deepEqual(buscarPropios(lista, 'kuru y el rio', { completo: true }), [serie]);
  assert.deepEqual(buscarPropios(lista, 'zzz'), []);
});

test('separa autor y título en cualquier orden', () => {
  const d = divisiones('jane austin orgullo y perjuicio').map((x) => x.join('|'));
  assert.ok(d.includes('jane austin|orgullo y perjuicio'));
  assert.ok(divisiones('orgullo y perjuicio jane austin').map((x) => x.join('|')).includes('jane austin|orgullo y perjuicio'));
});

test('cada traducción se pide una sola vez; con la cuota agotada hay error y no se insiste', async (t) => {
  let pedidos = 0;
  let cuota = true;
  t.mock.method(globalThis, 'fetch', async (url) => {
    pedidos++;
    const q = new URL(url).searchParams.get('q');
    return Response.json(cuota ? { responseData: { translatedText: `ES ${q} &#39;` }, responseStatus: 200, quotaFinished: false }
      : { responseData: { translatedText: 'MYMEMORY WARNING: YOU USED ALL AVAILABLE FREE TRANSLATIONS FOR TODAY' }, responseStatus: 200 });
  });
  assert.equal(await traducir('One.\n\nTwo.', 'en'), "ES One. '\n\nES Two. '");
  assert.equal(pedidos, 2);
  await traducir('One.\n\nTwo.', 'en');
  assert.equal(pedidos, 2);
  cuota = false;
  await assert.rejects(traducir('Three.', 'en'), /cuota/);
  await assert.rejects(traducir('Four.', 'en'), /cuota/);
  assert.equal(pedidos, 3);
  assert.equal(await traducir('Two.', 'en'), "ES Two. '"); // lo ya traducido sigue disponible
});

test('una fuente caída se reintenta y luego avisa', async (t) => {
  let n = 0;
  t.mock.method(globalThis, 'fetch', async () => { n++; return new Response('', { status: 503 }); });
  await assert.rejects(pedirJSON('https://ejemplo.test/x'), /503/);
  assert.equal(n, 2);
});

const ficha = () => B.revisarFicha({ ...libro({}), sinopsis: 'Un texto.', traducida: true, huella: 'abc', color: '#112233' });
test('guardar un título real guarda su ficha; quitarlo la saca y deshacer la devuelve', () => {
  const f = ficha();
  const a = B.aplicarCambios(B.bibliotecaVacia(), { [f.id]: B.crearLectura('leido') }, { [f.id]: f });
  assert.deepEqual(a.biblioteca.fichas, { [f.id]: f });
  const b = B.aplicarCambios(a.biblioteca, { [f.id]: null });
  assert.deepEqual(b.biblioteca.fichas, {});
  assert.deepEqual(B.aplicarCambios(b.biblioteca, b.inverso, b.fichas).biblioteca, a.biblioteca);
  assert.deepEqual(B.aplicarCambios(B.bibliotecaVacia(), {}, { [f.id]: f }).biblioteca.fichas, {});
});

test('el respaldo lleva las fichas, y uno antiguo sin ellas sigue sirviendo', async () => {
  const f = ficha();
  const manga = B.revisarFicha({ id: 'md-a1', titulo: 'Kuro', autor: 'N', tomos: 3, puntaje: 4 });
  const { biblioteca } = B.aplicarCambios(B.bibliotecaVacia(), { [f.id]: B.crearLectura('leido'), 'md-a1#3': B.crearLectura('leyendo'), 'ej-pan': B.crearLectura('porleer') }, { [f.id]: f, 'md-a1': manga });
  assert.deepEqual(B.leerRespaldo(B.crearRespaldo(biblioteca), CATALOGO), { biblioteca, omitidas: 0 });
  const antiguo = B.leerRespaldo(JSON.stringify({ app: 'elobook', version: 1, lecturas: { 'ej-pan': B.crearLectura('porleer'), 'ol-OL5W': B.crearLectura('leido') } }), CATALOGO);
  assert.deepEqual(Object.keys(antiguo.biblioteca.lecturas), ['ej-pan']);
  assert.equal(antiguo.omitidas, 1);
  const m = new Map();
  const d = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) };
  await crearAlmacen(CATALOGO, d).reemplazar(biblioteca);
  assert.deepEqual((await crearAlmacen(CATALOGO, d).leer()).biblioteca, biblioteca);
});

test('una ficha ajena no puede traer direcciones ni estilos extraños', () => {
  const f = B.revisarFicha({ ...libro({}), portada: 'https://malo.test/x.jpg', color: 'red;background:url(x)', puntaje: 99, generos: [1, 'Novela'], extra: 1 });
  assert.equal(f.portada, null);
  assert.equal(f.color, null);
  assert.equal(f.puntaje, null);
  assert.deepEqual(f.generos, ['Novela']);
  assert.ok(!('extra' in f));
  assert.equal(B.revisarFicha({ ...libro({}), portada: 'datos/../../x' }).portada, null);
  for (const malo of [null, {}, { id: 'x', titulo: 'a' }, { id: 'ol-OL1W', titulo: '' }, { id: 'md-1', titulo: 'a', tomos: 0 }]) assert.equal(B.revisarFicha(malo), null);
});
