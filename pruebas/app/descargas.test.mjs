import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { adelanto, elegirEdicion, mejorar, puntajeDe, sumarVotos } from '../../app/js/espanol.js';
import { revisarFicha } from '../../app/js/biblioteca.js';
import { enIdioma } from '../../app/js/openlibrary.js';

test('La app completa queda disponible sin conexión', () => {
  const sw = readFileSync('app/sw.js', 'utf8');
  for (const f of readdirSync('app/js')) assert.ok(sw.includes(`'${f.replace('.js', '')}'`), `falta js/${f} en sw.js`);
  for (const [, f] of sw.match(/ARCHIVOS = \[[\s\S]*?\.\.\./)[0].matchAll(/'([\w/.-]+\.\w+)'/g)) assert.ok(existsSync(`app/${f}`), f);
});

const relato = 'Marina vuelve al pueblo para cuidar el faro que dejó su padre, y descubre que alguien escribe por las noches en el libro de guardia que ella guarda con llave.';
const x = (trackName, artistName = 'Ana Prado', description = relato) => ({ trackName, artistName, description, trackViewUrl: 'https://books.apple.com/cl/book/id1' });
test('Contraportada: solo el mismo libro, del mismo autor y en español', () => {
  const elegir = (...r) => elegirEdicion(r, { titulo: 'El faro dormido', autor: 'Ana Prado' })?.texto ?? null;
  assert.equal(elegir(x('El faro dormido (Saga 1)')), relato);
  assert.equal(elegir(x('El faro dormido. Edición aniversario')), relato);
  assert.equal(elegir(x('El faro dormido 2')), null);
  assert.equal(elegir(x('El faro dormido (Guía de lectura)')), null);
  assert.equal(elegir(x('El faro dormido', 'Resumen Express')), null);
  assert.equal(elegir(x('El faro dormido', 'Ana Prado', 'The old keeper finds a letter that was written by his own hand, and he does not remember it. The sea is rising and the village is in danger.')), null);
});
test('Idiomas: solo español e inglés', () => {
  assert.ok(enIdioma({ title: 'X', language: ['fre', 'spa'] }));
  assert.ok(enIdioma({ title: 'X', language: ['eng'] }));
  assert.ok(!enIdioma({ title: 'X', language: ['cat'] }));
  assert.ok(enIdioma({ title: 'El faro dormido' }));
  assert.ok(!enIdioma({ title: '海辺のカフカ' }));
});
test('Adelanto: sin repetidos, guías ni otros idiomas, y respeta el autor', () => {
  const l = [x('El faro dormido'), x('El faro dormido (Saga 1)'), x('Guía de El faro dormido'), x('El faro roto', 'Luis Soto')].map((r) => ({ ...r, idioma: 'es' }));
  const corto = (r) => r.map(({ titulo, autor }) => ({ titulo, autor }));
  assert.deepEqual(corto(adelanto(l, 'faro dormido')), [{ titulo: 'El faro dormido', autor: 'Ana Prado' }]);
  assert.deepEqual(corto(adelanto(l, 'prado', true)), [{ titulo: 'El faro dormido', autor: 'Ana Prado' }]);
});
test('Estrellas: suma tiendas según sus votos, sin mezclar otros libros', () => {
  const v = (n, prom, titulo = 'El faro dormido') => ({ ...x(titulo), userRatingCount: n, averageUserRating: prom, idioma: 'es', artworkUrl100: 'https://is1-ssl.mzstatic.com/image/thumb/a/b.jpg/100x100bb.jpg' });
  const libro = { tipo: 'libro', titulo: 'El faro dormido', autor: 'Ana Prado', portada: null, puntaje: 2, lectores: 1 };
  const r = [v(30, 5), v(10, 4), v(900, 1, 'El faro dormido 2'), v(900, 1, 'Guía de El faro dormido')];
  assert.deepEqual(puntajeDe(sumarVotos(r, libro)), { puntaje: 4.75, lectores: 40, votosDe: 'Apple Books' });
  assert.ok(mejorar(libro, r).portada.endsWith('/400x400bb.jpg'));
  assert.equal(mejorar(libro, [v(3, 5)]).puntaje, 2); // con pocos votos queda el de Open Library
});
test('La ficha guardada conserva su fuente y los libros de Apple', () => {
  const f = (id) => revisarFicha({ id, titulo: 'X', autor: 'Y', tomos: 3 });
  assert.equal(f('ol-OL1W').fuente, 'Open Library');
  assert.equal(f('ap-123').fuente, 'Apple Books');
  assert.equal(f('md-a').fuente, 'MangaDex');
  assert.equal(f('ap-x'), null);
});
