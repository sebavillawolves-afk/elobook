// Libros de Open Library: búsqueda, ficha y autores, ya ordenados y sin duplicados.
// Cada libro sale con la misma forma que usa el resto de la app (ver revisarFicha en biblioteca.js).

import { claveTitulo, cobertura, contiene, esLatino, generosDe, idiomaDe, limpiarSinopsis, limpiarTitulo, norm, parecido, recortar } from './texto.js';
import { leerCache, pedirJSON, recordar } from './red.js';

const OL = 'https://openlibrary.org';
const CAMPOS = 'key,title,author_name,author_key,author_alternative_name,cover_i,edition_count,first_publish_year,language,number_of_pages_median,ratings_average,ratings_count,subject,editions,editions.key,editions.title,editions.language,editions.cover_i,editions.publisher';
export const portadaDe = (id, tamano = 'M') => (id > 0 ? `https://covers.openlibrary.org/b/id/${id}-${tamano}.jpg` : null);
export const idDe = (clave) => `ol-${clave.split('/').pop()}`;
export const enlaceOL = (id) => `${OL}/works/${id.slice(3)}`;

/* ---------- Nombres de autores ---------- */
// Open Library guarda a algunos autores en su alfabeto (村上春樹). Wikidata conoce su
// número de Open Library y su nombre en español.
async function nombresEnEspanol(claves) {
  const r = {};
  const faltan = [];
  for (const k of claves) {
    const n = await leerCache(`autor:${k}`);
    if (n === undefined) faltan.push(k); else r[k] = n;
  }
  for (const k of faltan.slice(0, 6)) {
    try {
      r[k] = await recordar(`autor:${k}`, 365, async () => {
        const j = await pedirJSON(`https://www.wikidata.org/w/api.php?${new URLSearchParams({ action: 'query', generator: 'search', gsrsearch: `haswbstatement:P648=${k}`, gsrlimit: 1, prop: 'entityterms', wbetlanguage: 'es', wbetterms: 'label', format: 'json', origin: '*' })}`, { intentos: 1 });
        return Object.values(j?.query?.pages ?? {})[0]?.entityterms?.label?.[0] ?? '';
      });
    } catch { /* queda el nombre alternativo */ }
  }
  return r;
}
// El nombre alternativo en letras latinas que más se repite, sin los de la forma "Apellido, Nombre".
function alternativo(nombres = []) {
  const n = new Map();
  for (const x of nombres) if (esLatino(x) && !x.includes(',') && x.includes(' ') && x.length < 40) n.set(norm(x), [(n.get(norm(x))?.[0] ?? 0) + 1, x]);
  return [...n.values()].sort((a, b) => b[0] - a[0] || a[1].length - b[1].length)[0]?.[1];
}

/* ---------- De la respuesta a un libro ---------- */
function libroDe(d, escrito = '') {
  const e = d.editions?.docs?.[0];
  const enEspanol = e?.language?.includes('spa');
  const obra = limpiarTitulo(d.title);
  const edicion = limpiarTitulo(e?.title);
  // Hay ediciones marcadas en español con el título en inglés.
  const ajena = idiomaDe(edicion) === 'en' && idiomaDe(obra) !== 'en';
  const usarEdicion = edicion && !ajena && (enEspanol || (e?.language?.includes('eng') && idiomaDe(obra) !== 'es') || !esLatino(obra) || (escrito && parecido(edicion, escrito) > parecido(obra, escrito)));
  const votos = d.ratings_count > 0 && d.ratings_average >= 1;
  return {
    id: idDe(d.key), tipo: 'libro', titulo: (usarEdicion ? edicion : obra) || 'Sin título',
    original: usarEdicion && norm(obra) !== norm(edicion) ? obra : null,
    autor: (d.author_name ?? []).slice(0, 2).join(' y ') || 'Autor desconocido', autorId: d.author_key?.[0] ?? null,
    portada: portadaDe((enEspanol && e.cover_i) || d.cover_i || e?.cover_i),
    puntaje: votos ? Math.min(5, d.ratings_average) : null, lectores: votos ? d.ratings_count : 0,
    paginas: d.number_of_pages_median ?? null, anio: d.first_publish_year ?? null,
    editorial: (usarEdicion && e.publisher?.[0]) || null, generos: generosDe(d.subject), fuente: 'Open Library',
    ediciones: d.edition_count ?? 1, espanol: Boolean(enEspanol),
    _autores: d.author_name ?? [], _claves: d.author_key ?? [], _otros: d.author_alternative_name ?? [],
  };
}
// Solo libros que existan en español o en inglés. Si la ficha no dice su idioma, decide el título.
export function enIdioma(d) {
  const i = (d.language ?? []).filter((x) => !['und', 'mul', 'zxx'].includes(x));
  if (i.length) return i.includes('spa') || i.includes('eng');
  return esLatino(d.title ?? '') && ['es', 'en', null].includes(idiomaDe(d.title ?? ''));
}
const tituloLegible = (l) => l.titulo !== 'Sin título' && !/^(l['’]|le |les |der |das )/i.test(l.titulo) && esLatino(l.titulo) && ['es', 'en', null].includes(idiomaDe(l.titulo));
// Pide solo ediciones en español o inglés; así también el título llega en uno de esos idiomas.
// Muchas fichas no declaran idioma: si hay pocos resultados, se suman las que calzan por su título.
async function enEspanolOIngles(parametros, escrito, minimo) {
  const filtrada = { ...parametros, q: `(${parametros.q}) AND language:(spa OR eng)` };
  // Con algunos títulos muy editados el filtro no responde: se sigue sin él.
  let docs = await consultar(filtrada, { intentos: 1, espera: 9000 }).catch((e) => { console.warn(e); return []; });
  if (docs.length < minimo) {
    const vistos = new Set(docs.map((d) => d.key));
    docs = [...docs, ...(await consultar(parametros).catch((e) => { if (!docs.length) throw e; return []; })).filter((d) => !vistos.has(d.key))];
  }
  return docs.filter(enIdioma).map((d) => libroDe(d, escrito)).filter(tituloLegible);
}
const popular = (l) => Math.log10(1 + l.ediciones + l.lectores);

// Une fichas repetidas: mismo título y un autor en común. Queda la que tiene más ediciones
// y votos, y toma de las otras la portada si le falta.
export function sinDuplicados(libros) {
  const grupos = new Map();
  for (const l of libros) {
    const titulo = claveTitulo(l.titulo);
    const lista = grupos.get(titulo) ?? grupos.set(titulo, []).get(titulo);
    const igual = lista.find((x) => x._claves.some((c) => l._claves.includes(c)) || x.autor === l.autor
      || x._autores.concat(x._otros).some((a) => l._autores.some((b) => parecido(a, b) >= 0.85)));
    if (!igual) { lista.push({ ...l }); continue; }
    const [mejor, otro] = popular(l) > popular(igual) ? [l, igual] : [igual, l];
    const unido = { ...mejor, portada: mejor.portada ?? otro.portada, paginas: mejor.paginas ?? otro.paginas, generos: mejor.generos.length ? mejor.generos : otro.generos,
      _claves: [...new Set([...mejor._claves, ...otro._claves])], _otros: [...mejor._otros, ...otro._otros, ...otro._autores], autorId: mejor.autorId ?? otro.autorId };
    lista[lista.indexOf(igual)] = unido;
  }
  return [...grupos.values()].flat();
}

// Cuánto responde un libro a lo escrito: palabras que aparecen, parecido del título y popularidad.
const todo = (l) => [l.titulo, l.original, ...l._autores, ...l._otros].join(' ');
export const calce = (l, escrito) => cobertura(escrito, todo(l));
export function ordenar(libros, escrito) {
  const igual = (t) => (!t ? 0 : claveTitulo(t) === claveTitulo(escrito) ? Math.max(0.97, parecido(t, escrito)) : parecido(t, escrito));
  const nota = (l) => 2 * calce(l, escrito) + Math.max(igual(l.titulo), igual(l.original)) + 0.35 * popular(l) + (l.portada ? 0.15 : 0);
  return libros.map((l) => [nota(l), l]).sort((a, b) => b[0] - a[0]).map(([, l]) => l);
}

async function terminar(libros) {
  const extranos = libros.filter((l) => !esLatino(l.autor));
  const nombres = await nombresEnEspanol([...new Set(extranos.map((l) => l.autorId).filter(Boolean))]);
  return libros.map(({ _autores, _claves, _otros, ...l }) => (esLatino(l.autor) ? l : { ...l, autor: nombres[l.autorId] || alternativo(_otros) || l.autor }));
}
const consultar = async (parametros, opciones) => (await pedirJSON(`${OL}/search.json?${new URLSearchParams({ fields: CAMPOS, lang: 'es', ...parametros })}`, opciones)).docs ?? [];
// Los signos que Open Library lee como instrucciones se quitan.
const limpia = (q) => q.replace(/[^\p{L}\p{N}\s'-]/gu, ' ').replace(/\b(AND|OR|NOT)\b/g, (x) => x.toLowerCase()).replace(/(^|\s)-+/g, ' ').replace(/\s+/g, ' ').trim();

/* ---------- Lo que usa la app ---------- */
// Devuelve { buenos, dudosos }: los dudosos no contienen todo lo que se escribió; "calce" dice cuánto se acercan.
export const buscarLibros = (escrito) => recordar(`ol2:buscar:${norm(escrito)}`, 7, async () => {
  const q = limpia(escrito);
  if (!q) return { buenos: [], dudosos: [] };
  const isbn = escrito.replace(/[\s-]/g, '');
  const libros = await enEspanolOIngles({ q: /^(\d{13}|\d{9}[\dXx])$/.test(isbn) ? `isbn:${isbn}` : q, limit: 30 }, escrito, 4);
  const lista = ordenar(sinDuplicados(libros), escrito);
  const esIsbn = /^\d{9,13}[Xx]?$/.test(isbn);
  const vale = (l) => esIsbn || contiene(escrito, todo(l));
  const buenos = await terminar(lista.filter(vale).slice(0, 20));
  return { buenos, dudosos: await terminar(lista.filter((l) => !vale(l)).slice(0, 5).map((l) => ({ ...l, calce: calce(l, escrito) }))) };
});

export const libroPorId = (id) => recordar(`ol:libro:${id}`, 30, async () => {
  const d = (await consultar({ q: `key:"/works/${id.slice(3)}"`, limit: 1 }))[0];
  return d ? (await terminar([libroDe(d)]))[0] : null;
});

// 40 obras llegan en unos 4 segundos y 100 en unos 10.
export const obrasDeAutor = (clave, cuantas = 40) => recordar(`ol2:obras:${clave}:${cuantas}`, 30, async () => {
  const libros = await enEspanolOIngles({ q: `author_key:${clave}`, sort: 'editions', limit: cuantas }, '', 8);
  // Primero lo que existe en español y es más leído.
  const nota = (l) => popular(l) + (l.espanol ? 0.6 : 0) + (l.portada ? 0.3 : 0);
  return terminar(sinDuplicados(libros).sort((a, b) => nota(b) - nota(a)).slice(0, 60));
});

// Autores con ese nombre, primero los más leídos: [{ clave, nombre, lectores, obra }].
export const buscarAutores = (nombre) => recordar(`ol:autores:${norm(nombre)}`, 30, async () => {
  const j = await pedirJSON(`${OL}/search/authors.json?${new URLSearchParams({ q: limpia(nombre), limit: 20 })}`);
  return (j.docs ?? []).map((a) => ({
    clave: a.key.split('/').pop(), nombre: esLatino(a.name) ? a.name : alternativo(a.alternate_names) ?? a.name,
    lectores: a.readinglog_count ?? 0, obras: a.work_count ?? 0, obra: limpiarTitulo(a.top_work),
  })).filter((a) => contiene(nombre, a.nombre)).sort((x, y) => y.lectores - x.lectores || y.obras - x.obras).slice(0, 6);
});

const textoDe = (x) => limpiarSinopsis(x);
// Elige de las ediciones en español el título, la editorial, las páginas y la contraportada.
export function elegirEdicion(ediciones, titulo) {
  const es = ediciones.filter((e) => e.languages?.some((l) => l.key === '/languages/spa'));
  const nombres = new Map();
  for (const e of es) {
    const t = limpiarTitulo(e.title);
    if (!t || !esLatino(t)) continue;
    const g = nombres.get(norm(t)) ?? nombres.set(norm(t), { n: 0, t }).get(norm(t));
    g.n++;
    // Entre "Habitos atomicos", "Hábitos Atómicos" y "Hábitos atómicos" queda la que lleva tildes y menos mayúsculas.
    const nota = (x) => 100 * x.replace(/[^áéíóúüñ]/gi, '').length - x.replace(/[^\p{Lu}]/gu, '').length;
    if (nota(t) > nota(g.t)) g.t = t;
  }
  const comun = [...nombres.values()].sort((a, b) => b.n - a.n || a.t.length - b.t.length)[0]?.t;
  const nombre = (comun && claveTitulo(comun) === claveTitulo(titulo) ? comun : nombres.get(norm(titulo))?.t) ?? comun ?? null;
  const textos = es.map((e) => textoDe(e.description)).filter((t) => t.length >= 80 && idiomaDe(t) === 'es');
  const largo = (t) => (t.length <= 1800 ? t.length : 1800 - (t.length - 1800) / 4);
  const completa = (e) => (norm(limpiarTitulo(e.title)) === norm(nombre) ? 2 : 0) + (e.number_of_pages > 20 ? 1 : 0) + (e.publishers?.length ? 1 : 0) + (e.covers?.[0] > 0 ? 1 : 0);
  const mejor = [...es].sort((a, b) => completa(b) - completa(a))[0];
  return {
    titulo: nombre, sinopsis: textos.sort((a, b) => largo(b) - largo(a))[0] ?? null,
    paginas: mejor?.number_of_pages > 20 ? mejor.number_of_pages : null, editorial: mejor?.publishers?.[0] ?? null,
    portada: portadaDe(mejor?.covers?.[0]),
  };
}

// Ficha completa. "original" es la sinopsis tal como viene e "idioma", el de ese texto.
// base: lo que ya se sabe del libro por la búsqueda, para ahorrar una consulta.
export const detalleDe = (id, conocido = null) => recordar(`ol:detalle:${id}`, (d) => (d?.parcial ? 0.05 : 30), async () => {
  const clave = id.slice(3);
  const [base, obra, ediciones] = await Promise.all([
    conocido ?? libroPorId(id),
    pedirJSON(`${OL}/works/${clave}.json`),
    pedirJSON(`${OL}/works/${clave}/editions.json?limit=500`).then((j) => j.entries ?? []).catch(() => null),
  ]);
  if (obra.type?.key === '/type/redirect' && /^\/works\/OL\d+W$/.test(obra.location ?? '')) return { otraId: idDe(obra.location) };
  if (!base) return null;
  const e = elegirEdicion(ediciones ?? [], base.titulo);
  let original = e.sinopsis ?? textoDe(obra.description);
  if (original.length < 30) original = (ediciones ?? []).map((x) => textoDe(x.description)).filter((t) => t.length >= 80).sort((a, b) => b.length - a.length)[0] ?? '';
  const titulo = e.titulo ?? base.titulo;
  const detalle = {
    libro: {
      ...base, titulo, original: norm(titulo) !== norm(limpiarTitulo(obra.title)) ? limpiarTitulo(obra.title) : null,
      portada: (base.espanol ? base.portada : e.portada) ?? base.portada ?? e.portada ?? portadaDe(obra.covers?.find((c) => c > 0)),
      paginas: e.paginas ?? base.paginas, editorial: e.editorial ?? base.editorial, generos: generosDe(obra.subjects),
    },
    original: original ? recortar(original, 6000) : '', idioma: original ? idiomaDe(original) : null, parcial: ediciones === null,
  };
  return detalle;
});
