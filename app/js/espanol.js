// Contraportadas en español de Apple Books, sin clave. Es la primera opción para la sinopsis:
// el texto viene de la editorial, así que no hay que traducirlo.
// Sus condiciones piden enlazar a la tienda junto al contenido y admiten unas 20 consultas por minuto.

import { claveTitulo, cobertura, idiomaDe, limpiarSinopsis, limpiarTitulo, norm } from './texto.js';
import { pedirJSON, recordar } from './red.js';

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

export function elegirContraportada(resultados, titulo, autor, original = null) {
  const claves = [titulo, original].filter(Boolean).map(claveTitulo);
  const r = [];
  for (const x of resultados) {
    const nombre = String(x.trackName ?? '');
    const suyo = claveTitulo(limpiarTitulo(nombre));
    const exacto = claves.includes(suyo);
    // "Tokio blues. Norwegian Wood" es "Tokio blues"; "Dune 2" no es "Dune".
    const conSubtitulo = claves.some((c) => c && nombre.length > c.length && new RegExp(`^${c.split(' ').join('\\W+(?:\\w{1,3}\\W+)*')}\\s*[.:(–-]`).test(nombre.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/^(el|la|los|las)\s+/, '')));
    if (!exacto && !conSubtitulo) continue;
    if (OTRA_COSA.test(nombre) && !OTRA_COSA.test(titulo)) continue;
    if (Math.max(cobertura(autor, x.artistName ?? ''), cobertura(norm(autor).split(' ').pop(), x.artistName ?? '')) < 0.6) continue;
    const texto = soloRelato(limpiarSinopsis(x.description));
    if (texto.length < 120 || idiomaDe(texto) !== 'es') continue;
    r.push({ nota: (exacto ? 2 : 1) + Math.min(texto.length, 900) / 900, texto: texto.slice(0, 6000), enlace: ENLACE.test(x.trackViewUrl) ? x.trackViewUrl : null });
  }
  const m = r.filter((x) => x.enlace).sort((a, b) => b.nota - a.nota)[0];
  return m ? { texto: m.texto, enlace: m.enlace } : null;
}

// Devuelve { texto, enlace } o null si no la tiene. Lanza un error si la fuente no responde.
export const contraportada = ({ titulo, autor, original }) => recordar(`ap:${norm(titulo)}:${norm(autor)}`, (x) => (x ? null : 30), async () => {
  const autorUtil = autor === 'Autor desconocido' ? '' : autor.split(' y ')[0];
  if (!autorUtil) return null;
  for (const country of ['cl', 'mx']) {
    const j = await pedirJSON(`https://itunes.apple.com/search?${new URLSearchParams({ term: `${titulo} ${autorUtil}`, country, media: 'ebook', limit: 25 })}`, { intentos: 1, espera: 8000 });
    const r = elegirContraportada(j.results ?? [], titulo, autorUtil, original);
    if (r) return r;
  }
  return null;
});

// Títulos para mostrar mientras responde Open Library: [{ titulo, autor }], sin repetir.
// Solo en español o inglés, y primero los que están en español.
export function adelanto(resultados, escrito, soloAutor = false) {
  const ya = new Set();
  const r = [];
  for (const x of resultados) {
    const titulo = limpiarTitulo(x.trackName);
    const autor = String(x.artistName ?? '').split(/ & |, /)[0];
    const idioma = idiomaDe(limpiarSinopsis(x.description));
    if (!titulo || !autor || OTRA_COSA.test(x.trackName) || !['es', 'en'].includes(idioma)) continue;
    if (cobertura(escrito, soloAutor ? autor : `${titulo} ${autor}`) < 0.8) continue;
    const clave = `${claveTitulo(titulo)}|${norm(autor).split(' ').pop()}`;
    if (ya.has(clave)) continue;
    ya.add(clave);
    r.push({ titulo, autor, idioma });
  }
  return r.sort((a, b) => (b.idioma === 'es') - (a.idioma === 'es')).slice(0, 12).map(({ titulo, autor }) => ({ titulo, autor }));
}
export const adelantar = (escrito, soloAutor = false) => recordar(`ap:lista:${soloAutor ? 'autor' : 'todo'}:${norm(escrito)}`, 7, async () => {
  const j = await pedirJSON(`https://itunes.apple.com/search?${new URLSearchParams({ term: escrito, country: 'cl', media: 'ebook', limit: 40, ...(soloAutor ? { attribute: 'authorTerm' } : {}) })}`, { intentos: 1, espera: 6000 });
  return adelanto(j.results ?? [], escrito, soloAutor);
});
