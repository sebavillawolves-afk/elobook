// Orden de las sagas, con respuestas de Wikidata simuladas.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ordenarSaga, sagaDe } from '../../app/js/sagas.js';

const v = (value) => ({ rank: 'normal', mainsnak: { datavalue: { value } } });
const libro = (titulo, numero, { fecha, ol, serie = 'Q50', autor = 'Q2', tipo = 'Q7725634', rank = 'normal' } = {}) => ({
  labels: { es: { value: titulo } },
  claims: {
    P31: [v({ id: tipo })], P50: autor ? [v({ id: autor })] : [], P577: fecha ? [v({ time: `+${fecha}T00:00:00Z` })] : [], P648: ol ? [v(ol)] : [],
    P179: [{ ...v({ id: serie }), rank, qualifiers: numero ? { P1545: [{ datavalue: { value: numero } }] } : {} }],
  },
});
const S = { id: 'Q50', nombre: 'Costa' };
const nombres = (l) => l.map((x) => x.titulo);

test('ordena por número, no como texto, y separa antes y después', () => {
  const r = ordenarSaga(S, { Q1: libro('Dos', '2', { ol: 'OL2W' }), Q2: libro('Diez', '10'), Q3: libro('Uno', '1', { ol: 'OL1W' }), Q4: libro('Uno y medio', '1.5') }, 'Q1');
  assert.deepEqual([nombres(r.antes), nombres(r.despues), r.numero, r.porNumero], [['Uno', 'Uno y medio'], ['Diez'], 2, true]);
  assert.equal(r.antes[0].id, 'ol-OL1W');
  assert.equal(r.despues[0].id, null);
});

test('omite películas, ediciones, repetidos y lo que no tiene número', () => {
  const r = ordenarSaga(S, { Q1: libro('Uno', '1'), Q2: libro('Dos', '2'), Q3: libro('Película', '2', { autor: null }), Q4: libro('Edición', '2', { tipo: 'Q3331189' }), Q5: libro('DOS', '2'), Q6: libro('Guía', null) }, 'Q1');
  assert.deepEqual(nombres(r.despues), ['Dos']);
});

test('sin número usa la fecha; sin ninguno, no inventa un orden', () => {
  const items = { Q1: libro('B', null, { fecha: '2003-01-01' }), Q2: libro('A', null, { fecha: '2001-05-00' }), Q3: libro('C', null, { fecha: '2010-01-01' }) };
  const r = ordenarSaga(S, items, 'Q1');
  assert.deepEqual([nombres(r.antes), nombres(r.despues), r.porNumero], [['A'], ['C'], false]);
  assert.equal(ordenarSaga(S, { ...items, Q1: libro('B', null) }, 'Q1'), null);
  assert.equal(ordenarSaga(S, { Q1: libro('Solo', '1') }, 'Q1'), null);
});

test('sin ficha en Wikidata, llega por Wikipedia solo si coincide el autor', async () => {
  const antes = globalThis.fetch;
  const ENT = { Q1: libro('El faro', '1'), Q9: libro('El puerto', '2'), Q2: { labels: { es: { value: 'Ana Prado' } } }, Q50: { labels: { es: { value: 'Costa' } } } };
  globalThis.fetch = async (url) => {
    const q = new URL(url).searchParams;
    const r = q.get('list') === 'search' ? { query: { searchinfo: { totalhits: 2 }, search: q.get('srsearch').includes('P179') ? [{ title: 'Q1' }, { title: 'Q9' }] : [] } }
      : q.get('generator') ? { query: { pages: { 1: { title: 'El faro (novela)', pageprops: { wikibase_item: 'Q1' } } } } }
        : { entities: Object.fromEntries(q.get('ids').split('|').map((x) => [x, ENT[x]])) };
    return { ok: true, json: async () => r };
  };
  try {
    const r = await sagaDe({ id: 'ap-1', titulo: 'El faro', original: null, autor: 'Ana Prado' });
    assert.deepEqual([r.nombre, r.numero, nombres(r.despues)], ['Costa', 1, ['El puerto']]);
    assert.equal(await sagaDe({ id: 'ap-2', titulo: 'El faro', original: null, autor: 'Virginia Woolf' }), null);
  } finally { globalThis.fetch = antes; }
});
