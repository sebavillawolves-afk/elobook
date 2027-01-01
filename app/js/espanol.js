// Apple Books, sin clave: contraportada en español, portada y puntaje. Es la primera opción
// para los tres: el texto viene de la editorial y votan muchas más personas que en Open Library.
// Sus condiciones piden enlazar a la tienda junto al contenido y admiten unas 20 consultas por minuto.

import { claveTitulo, cobertura, contiene, idiomaDe, limpiarSinopsis, limpiarTitulo, norm } from './texto.js';
import { ErrorDeFuente, guardarCache, leerCache, pedirJSON, recordar } from './red.js';

// Guías, resúmenes y paquetes que nombran al libro sin serlo.
const OTRA_COSA = /\b(pack|gu[ií]a|resumen|an[aá]lisis|estuche|trilog[ií]a|adaptaci[oó]n|cuaderno)\b/i;
const CRITICAS = /^(la cr[ií]tica|rese[ñn]as?|cr[ií]ticas?|(los )?(lectores|medios|la prensa)|han dicho|se ha dicho|lo que .{0,30}han dicho|opiniones)\b.{0,90}$/i;
const ENLACE = /^https:\/\/(books|itunes)\.apple\.com\/[^\s"<>]+$/;

// Deja el relato: quita los elogios de la prensa del comienzo y del final.
export function soloRelato(texto) {
  let p = texto.split('\n\n');
  const fin = p.findIndex((x, i) => i > 0 && CRITICAS.test(x.replace(/[:.…]+$/, '')));
  if (fin > 0) p = p.slice(0, fin);
  const cita = (x) => /^[«"“].*[»"”].{0,90}$/s.test(x) && x.length < 400;
  const limpio = p.filter((x) => !cita(x));
  return (limpio.join('').length >= 120 ? limpio : p).join('\n\n');
}

// Portada en dos tamaños: la de las listas y la de la ficha.
const IMAGEN = /^https:\/\/is\d+-ssl\.mzstatic\.com\/image\/thumb\/[\w./%-]+\/100x100bb\.jpg$/;
const portadaDe = (x) => (IMAGEN.test(x.artworkUrl100) ? x.artworkUrl100.replace('100x100bb', '400x400bb') : null);

// 2 si es el mismo título, 1 si agrega un subtítulo, 0 si es otro libro.
export function mismoLibro(x, { titulo, autor, original }) {
  const nombre = String(x.trackName ?? '');
  const claves = [titulo, original].filter(Boolean).map(claveTitulo);
  if (OTRA_COSA.test(nombre) && !OTRA_COSA.test(titulo)) return 0;
  const artista = x.artistName ?? '';
  const util = autor.split(' y ')[0];
  if (!util || util === 'Autor desconocido' || Math.max(cobertura(util, artista), cobertura(norm(util).split(' ').pop(), artista)) < 0.6) return 0;
  if (claves.includes(claveTitulo(limpiarTitulo(nombre)))) return 2;
  // "Tokio blues. Norwegian Wood" es "Tokio blues"; "Dune 2" no es "Dune".
  const llano = nombre.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/^(el|la|los|las)\s+/, '');
  return claves.some((c) => c && nombre.length > c.length && new RegExp(`^${c.split(' ').join('\\W+(?:\\w{1,3}\\W+)*')}\\s*[.:(–-]`).test(llano)) ? 1 : 0;
}
// Suma los votos de todas las ediciones y tiendas; el promedio pesa según los votos de cada una.
export function sumarVotos(resultados, libro) {
  let votos = 0;
  let suma = 0;
  for (const x of resultados) {
    const n = Number(x.userRatingCount) || 0;
    if (!n || !(x.averageUserRating >= 1 && x.averageUserRating <= 5) || !mismoLibro(x, libro)) continue;
    votos += n;
    suma += n * x.averageUserRating;
  }
  return { votos, suma };
}
const MINIMO = 5; // con menos votos, el promedio no dice nada
export const puntajeDe = ({ votos, suma }) => (votos >= MINIMO ? { puntaje: suma / votos, lectores: votos, votosDe: 'Apple Books' } : {});

// La edición en español que se muestra: de ella salen el texto, la portada y el enlace.
export function elegirEdicion(resultados, libro) {
  const r = [];
  for (const x of resultados) {
    const calce = mismoLibro(x, libro);
    if (!calce || !ENLACE.test(x.trackViewUrl ?? '')) continue;
    const texto = soloRelato(limpiarSinopsis(x.description));
    if (texto.length < 120 || idiomaDe(texto) !== 'es') continue;
    r.push({ nota: 2 * calce + Math.min(texto.length, 900) / 900 + 0.7 * Math.log10(1 + (Number(x.userRatingCount) || 0)), texto: texto.slice(0, 6000), enlace: x.trackViewUrl, portada: portadaDe(x) });
  }
  const m = r.sort((a, b) => b.nota - a.nota)[0];
  return m ? { texto: m.texto, enlace: m.enlace, portada: m.portada } : null;
}

const PAUSA = 'apple:pausa';
async function tienda(country, term, mas = {}) {
  if (await leerCache(PAUSA)) throw new ErrorDeFuente('Apple Books pidió esperar', 429);
  try {
    const j = await pedirJSON(`https://itunes.apple.com/search?${new URLSearchParams({ term, country, media: 'ebook', limit: 25, ...mas })}`, { intentos: 1, espera: 8000 });
    return j.results ?? [];
  } catch (e) {
    if (e.estado === 403 || e.estado === 429) await guardarCache(PAUSA, true, 1 / 1440); // un minuto
    throw e;
  }
}

// Ficha de Apple: { texto, enlace, portada, votos, suma }. Falta lo que no tenga.
// Lanza un error si la fuente no responde, para volver a intentarlo otro día.
const claveFicha = (t) => `ap2:${norm(t.titulo)}:${norm(t.autor)}`;
export const fichaApple = (t) => recordar(claveFicha(t), 60, async () => {
  if (t.autor === 'Autor desconocido') return { votos: 0, suma: 0 };
  const partes = [];
  for (const pais of ['cl', 'mx', 'es']) partes.push(...await tienda(pais, `${t.titulo} ${t.autor.split(' y ')[0]}`));
  return { ...elegirEdicion(partes, t), ...sumarVotos(partes, t) };
});
// La tienda de Estados Unidos es la que tiene más votos; ahí está con su título original.
const claveEEUU = (t) => `ap2:us:${norm(t.original ?? t.titulo)}:${norm(t.autor)}`;
export const votosEEUU = (t) => recordar(claveEEUU(t), 60, async () => (t.autor === 'Autor desconocido' ? { votos: 0, suma: 0 }
  : sumarVotos(await tienda('us', `${t.original ?? t.titulo} ${t.autor.split(' y ')[0]}`), t)));
export const clavesApple = (t) => [claveFicha(t), claveEEUU(t), claveLibro(t.id)];

/* ---------- Listas ---------- */
// Lo que tiene Apple para una búsqueda, reducido a lo que se usa.
const buscarEn = (pais, escrito, soloAutor) => recordar(`ap2:lista:${pais}:${soloAutor ? 'autor' : 'todo'}:${norm(escrito)}`, 7, async () =>
  (await tienda(pais, escrito, soloAutor ? { attribute: 'authorTerm', limit: 120 } : { limit: 50 })).map(({ trackName, artistName, artworkUrl100, averageUserRating, userRatingCount, trackViewUrl, description }) =>
    ({ trackName, artistName, artworkUrl100, averageUserRating, userRatingCount, trackViewUrl, idioma: idiomaDe(limpiarSinopsis(description)) })));
// Devuelve { chile, todas }: dos promesas, para mostrar lo primero sin esperar lo segundo.
export function listaApple(escrito, soloAutor = false) {
  const chile = buscarEn('cl', escrito, soloAutor).catch(() => []);
  return { chile, todas: chile.then(async (a) => [...a, ...await buscarEn('mx', escrito, soloAutor).catch(() => [])]) };
}
// Le pone a un libro de Open Library la portada y las estrellas de Apple, si lo encuentra.
export function mejorar(libro, resultados) {
  if (libro.tipo !== 'libro' || libro.enlace) return libro;
  const e = resultados.filter((x) => x.idioma === 'es' && mismoLibro(x, libro)).sort((a, b) => mismoLibro(b, libro) - mismoLibro(a, libro) || (b.userRatingCount || 0) - (a.userRatingCount || 0))[0];
  return { ...libro, portada: (e && portadaDe(e)) ?? libro.portada, ...puntajeDe(sumarVotos(resultados, libro)) };
}

// Títulos para mostrar mientras responde Open Library, sin repetir.
// Solo en español o inglés, y primero los que están en español.
export function adelanto(resultados, escrito, soloAutor = false, maximo = 15) {
  const ya = new Set();
  const r = [];
  for (const x of resultados) {
    const titulo = limpiarTitulo(x.trackName);
    const autor = String(x.artistName ?? '').split(/ & |, /)[0];
    if (!titulo || !autor || OTRA_COSA.test(x.trackName) || !['es', 'en'].includes(x.idioma)) continue;
    if (cobertura(escrito, soloAutor ? autor : `${titulo} ${autor}`) < 0.8) continue;
    const clave = `${claveTitulo(titulo)}|${norm(autor).split(' ').pop()}`;
    if (ya.has(clave)) continue;
    ya.add(clave);
    r.push({ ...basico(x), ...puntajeDe(sumarVotos(soloAutor || maximo > 15 ? resultados : [x], { titulo, autor })), idioma: x.idioma });
  }
  return r.sort((a, b) => (b.idioma === 'es') - (a.idioma === 'es')).slice(0, maximo);
}

/* ---------- Libros que solo tiene Apple ---------- */
// Novedades que aún no están en Open Library. Su id es "ap-" y el número de Apple.
const numero = (x) => String(x.trackViewUrl ?? '').match(/\/id(\d{1,15})/)?.[1];
function basico(x) {
  return {
    id: `ap-${numero(x)}`, tipo: 'libro', titulo: limpiarTitulo(x.trackName) || 'Sin título', original: null,
    autor: String(x.artistName ?? '').split(/ & |, /)[0] || 'Autor desconocido', autorId: null, portada: portadaDe(x),
    puntaje: null, lectores: 0, paginas: null, anio: null, editorial: null, generos: [], fuente: 'Apple Books',
    enlace: ENLACE.test(x.trackViewUrl ?? '') ? x.trackViewUrl : null,
  };
}
// Los de Apple que valen la pena y no están entre los libros ya encontrados: en español y con
// algún voto, o con el título tal como se escribió.
export const soloEnApple = (resultados, libros, escrito, soloAutor) => adelanto(resultados, escrito, soloAutor, 60)
  .filter((p) => p.idioma === 'es' && (soloAutor || contiene(escrito, `${p.titulo} ${p.autor}`))
    && (claveTitulo(p.titulo) === claveTitulo(escrito) || sumarVotos(resultados, p).votos > 0)
    && !libros.some((l) => mismoLibro({ trackName: p.titulo, artistName: p.autor }, l) || mismoLibro({ trackName: l.titulo, artistName: l.autor }, p)));

const claveLibro = (id) => `ap2:libro:${id}`;
export const libroApple = (id) => recordar(claveLibro(id), 60, async () => {
  for (const country of ['cl', 'mx', 'es']) {
    const x = (await pedirJSON(`https://itunes.apple.com/lookup?${new URLSearchParams({ id: id.slice(3), country })}`, { intentos: 1, espera: 8000 })).results?.find((r) => r.kind === 'ebook');
    if (!x) continue;
    const temas = (x.genres ?? []).filter((g) => g !== 'Libros');
    const texto = soloRelato(limpiarSinopsis(x.description));
    return { ...basico({ ...x, trackViewUrl: x.trackViewUrl }), id, anio: Number(String(x.releaseDate ?? '').slice(0, 4)) || null, generos: temas.slice(0, 3), sinopsis: texto.length >= 30 ? texto.slice(0, 6000) : null, idioma: idiomaDe(texto) };
  }
  return null;
});
