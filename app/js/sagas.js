// Orden de las sagas, según Wikidata. Sin clave.
// Un libro apunta a su serie (P179) con su número (P1545). Con la serie se buscan los demás.
import { claveTitulo, norm, parecido } from './texto.js';
import { pedirJSON, recordar } from './red.js';

const MAXIMO = 100; // más que eso suele ser un universo completo y no una saga
const wd = (p) => pedirJSON(`https://www.wikidata.org/w/api.php?${new URLSearchParams({ ...p, format: 'json', origin: '*' })}`, { espera: 10000 });

async function buscarItems(condicion, desde = 0, cuantos = 50) {
  const j = await wd({ action: 'query', list: 'search', srsearch: `haswbstatement:${condicion}`, srlimit: cuantos, sroffset: desde, srnamespace: 0 });
  if (!j?.query) throw new Error('Wikidata no respondió la búsqueda');
  return { ids: (j.query.search ?? []).map((x) => x.title).filter((x) => /^Q\d+$/.test(x)), total: j.query.searchinfo?.totalhits ?? 0 };
}
async function entidades(ids) {
  const r = {};
  for (let i = 0; i < ids.length; i += 50) {
    const j = await wd({ action: 'wbgetentities', ids: ids.slice(i, i + 50).join('|'), props: 'labels|claims', languages: 'es|mul|en' });
    if (!j?.entities) throw new Error('Wikidata no respondió');
    Object.assign(r, j.entities);
  }
  return r;
}

const afirmaciones = (e, p) => (e?.claims?.[p] ?? []).filter((c) => c.rank !== 'deprecated' && c.mainsnak?.datavalue);
const valores = (e, p) => afirmaciones(e, p).map((c) => c.mainsnak.datavalue.value);
const nombre = (e) => e?.labels?.es?.value ?? e?.labels?.mul?.value ?? e?.labels?.en?.value ?? null;
const numeroDe = (c) => {
  const x = String(c?.qualifiers?.P1545?.[0]?.datavalue?.value ?? '').trim().replace(',', '.');
  return /^\d+(\.\d+)?$/.test(x) ? Number(x) : null;
};
const enSerie = (e, serie) => afirmaciones(e, 'P179').find((c) => c.mainsnak.datavalue.value.id === serie);
const fechaDe = (e) => valores(e, 'P577').map((v) => v.time).filter((t) => /^\+\d{4}-/.test(t)).map((t) => t.slice(1, 11)).sort()[0] ?? null;
const obraOL = (e) => valores(e, 'P648').find((v) => /^OL\d+W$/.test(v)) ?? null;
// Una serie también puede reunir películas o juegos: solo interesan las obras con autor que no sean una edición.
const esLibro = (e) => valores(e, 'P50').length > 0 && !valores(e, 'P31').some((v) => v.id === 'Q3331189');

// Ordena los libros de una serie. propio: el de la ficha abierta. Devuelve null si no se sabe su lugar.
export function ordenarSaga(serie, items, propio) {
  const todos = Object.entries(items).filter(([id, e]) => id === propio || (esLibro(e) && enSerie(e, serie.id)))
    .map(([id, e]) => ({ id, titulo: nombre(e), numero: numeroDe(enSerie(e, serie.id)), fecha: fechaDe(e), ol: obraOL(e) })).filter((x) => x.titulo);
  const yo = todos.find((x) => x.id === propio);
  if (!yo) return null;
  const porNumero = yo.numero !== null;
  const campo = porNumero ? 'numero' : 'fecha';
  if (yo[campo] === null) return null;
  const vistos = new Set();
  const libros = todos.filter((x) => x[campo] !== null)
    .sort((a, b) => (a.id === propio ? -1 : b.id === propio ? 1 : 0)) // ante un título repetido, queda el propio
    .filter((x) => !vistos.has(norm(x.titulo)) && vistos.add(norm(x.titulo)))
    .sort((a, b) => (a[campo] < b[campo] ? -1 : a[campo] > b[campo] ? 1 : a.titulo.localeCompare(b.titulo, 'es')));
  if (libros.length < 2) return null;
  const i = libros.findIndex((x) => x.id === propio);
  const limpio = ({ titulo, numero, ol }) => ({ titulo, numero: porNumero ? numero : null, id: ol ? `ol-${ol}` : null });
  return { nombre: serie.nombre, wikidata: serie.id, porNumero, numero: yo.numero, antes: libros.slice(0, i).map(limpio), despues: libros.slice(i + 1).map(limpio) };
}

// El libro en Wikidata: por su número de Open Library o, si no está, por su artículo en Wikipedia.
async function itemDe(t) {
  if (t.id.startsWith('ol-')) {
    const { ids } = await buscarItems(`P648=${t.id.slice(3)}`, 0, 1);
    if (ids[0]) {
      const e = (await entidades([ids[0]]))[ids[0]];
      if (valores(e, 'P179').length) return [ids[0], e];
    }
  }
  const j = await pedirJSON(`https://es.wikipedia.org/w/api.php?${new URLSearchParams({ action: 'query', generator: 'search', gsrsearch: `${t.titulo} ${t.autor}`, gsrlimit: 5, prop: 'pageprops', ppprop: 'wikibase_item', format: 'json', origin: '*' })}`, { espera: 8000 });
  const titulos = [t.titulo, t.original].filter(Boolean).map(claveTitulo);
  const pagina = Object.values(j?.query?.pages ?? {}).find((p) => p.pageprops?.wikibase_item && titulos.includes(claveTitulo(p.title.replace(/ \([^)]*\)$/, ''))));
  if (!pagina) return null;
  const id = pagina.pageprops.wikibase_item;
  const e = (await entidades([id]))[id];
  const autores = valores(e, 'P50').map((v) => v.id);
  if (!autores.length || !valores(e, 'P179').length) return null;
  // Mismo título no basta: también tiene que ser del mismo autor.
  const suyos = Object.values(await entidades(autores)).map(nombre).filter(Boolean);
  return suyos.some((a) => t.autor.split(' y ').some((b) => parecido(a, b) >= 0.75)) ? [id, e] : null;
}

// { nombre, numero, porNumero, antes, despues }, o null si el libro no es de una saga conocida.
export const sagaDe = (t) => recordar(`saga:${t.id}`, (s) => (s ? 180 : 30), async () => {
  const item = await itemDe(t);
  if (!item) return null;
  const [id, e] = item;
  const series = [...new Set(valores(e, 'P179').map((v) => v.id))].slice(0, 4);
  const nombres = await entidades(series);
  const halladas = [];
  for (const s of series) {
    const { ids, total } = await buscarItems(`P179=${s}`);
    if (total > MAXIMO || !nombre(nombres[s])) continue;
    if (total > 50) ids.push(...(await buscarItems(`P179=${s}`, 50)).ids);
    const saga = ordenarSaga({ id: s, nombre: nombre(nombres[s]) }, { ...await entidades(ids.filter((x) => x !== id)), [id]: e }, id);
    if (saga) halladas.push(saga);
  }
  // Si pertenece a varias, la que numera sus libros y, entre ellas, la más acotada.
  const largo = (s) => s.antes.length + s.despues.length;
  return halladas.sort((a, b) => b.porNumero - a.porNumero || largo(a) - largo(b))[0] ?? null;
});
