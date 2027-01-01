import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { adelanto, elegirContraportada } from '../../app/js/espanol.js';
import { enIdioma } from '../../app/js/openlibrary.js';

test('La app completa queda disponible sin conexión', () => {
  const sw = readFileSync('app/sw.js', 'utf8');
  for (const f of readdirSync('app/js')) assert.ok(sw.includes(`'${f.replace('.js', '')}'`), `falta js/${f} en sw.js`);
  for (const [, f] of sw.match(/ARCHIVOS = \[[\s\S]*?\.\.\./)[0].matchAll(/'([\w/.-]+\.\w+)'/g)) assert.ok(existsSync(`app/${f}`), f);
});

const relato = 'Marina vuelve al pueblo para cuidar el faro que dejó su padre, y descubre que alguien escribe por las noches en el libro de guardia que ella guarda con llave.';
const x = (trackName, artistName = 'Ana Prado', description = relato) => ({ trackName, artistName, description, trackViewUrl: 'https://books.apple.com/cl/book/id1' });
test('Contraportada: solo el mismo libro, del mismo autor y en español', () => {
  const elegir = (...r) => elegirContraportada(r, 'El faro dormido', 'Ana Prado')?.texto ?? null;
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
  const l = [x('El faro dormido'), x('El faro dormido (Saga 1)'), x('Guía de El faro dormido'), x('El faro roto', 'Luis Soto')];
  assert.deepEqual(adelanto(l, 'faro dormido'), [{ titulo: 'El faro dormido', autor: 'Ana Prado' }]);
  assert.deepEqual(adelanto(l, 'prado', true), [{ titulo: 'El faro dormido', autor: 'Ana Prado' }]);
});
