// Prueba de fuentes de Elobook. Sin claves. No guarda textos de las fuentes, solo su largo e idioma.
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

const dir = new URL('.', import.meta.url);
const { libros, mangas } = JSON.parse(readFileSync(new URL('titulos.json', dir)));
const UA = 'Elobook-prueba/0.1 (+https://github.com/sebavillawolves-afk/elobook)';
const ORIGEN = 'https://sebavillawolves-afk.github.io';
const espera = ms => new Promise(r => setTimeout(r, ms));
const norm = s => (s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const errores = [];

let ultimo = {};
async function pedir(url, { pausa = 1100, headers = {}, intentos = 3, bin = false } = {}) {
  const host = new URL(url).host;
  let r, cuerpo;
  for (let i = 1; i <= intentos; i++) {
    await espera(Math.max(0, (ultimo[host] || 0) + pausa - Date.now()));
    ultimo[host] = Date.now();
    try {
      const res = await fetch(url, { headers: { 'User-Agent': UA, ...headers }, signal: AbortSignal.timeout(30000) });
      const buf = Buffer.from(await res.arrayBuffer());
      r = { status: res.status, h: res.headers, bytes: buf.length, buf };
      if (!bin) { try { cuerpo = JSON.parse(buf); } catch { cuerpo = null; } }
      if (res.status !== 429 && res.status < 500) break;
    } catch (e) { r = { status: 0, h: new Headers(), bytes: 0, error: String(e.cause?.code || e.message) }; }
    if (i < intentos) await espera(4000 * i);
  }
  if (r.status !== 200) errores.push({ url, estado: r.status, detalle: r.error || cuerpo?.error?.message || cuerpo?.errors?.[0]?.detail || r.buf?.toString().slice(0, 150) });
  return { ...r, json: cuerpo };
}

const ES = new Set('el la los las de del que y en un una su sus con por para se es al lo como más pero cuando entre'.split(' '));
const EN = new Set('the of and to in a is his her with for that on as by from an it he she their but when this'.split(' '));
function idioma(t) {
  if (!t) return null;
  const p = t.toLowerCase().match(/\p{L}+/gu) || [];
  const es = p.filter(x => ES.has(x)).length / p.length, en = p.filter(x => EN.has(x)).length / p.length;
  return es > en && es > 0.12 ? 'es' : en > es && en > 0.12 ? 'en' : 'otro';
}
const texto = d => typeof d === 'string' ? d : d?.value || '';
const sinHtml = t => (t || '').replace(/<[^>]+>/g, ' ').trim();
const autorOk = (nombres, l) => (nombres || []).some(n => l.autor.some(a => norm(n).includes(norm(a))));
const tituloOk = (t, l) => [l.es, l.orig].some(x => norm(t) === norm(x) || norm(t).startsWith(norm(x) + ' '));

async function imagenValida(url, pausa) {
  const r = await pedir(url, { pausa, bin: true, intentos: 2 });
  return r.status === 200 && (r.h.get('content-type') || '').startsWith('image/') && r.bytes > 1000;
}

async function openLibrary(l) {
  const campos = 'key,title,author_name,cover_i,ratings_average,ratings_count,edition_count,language';
  let doc, via;
  for (const [v, t] of [['es', l.es], ['orig', l.orig]]) {
    if (v === 'orig' && l.orig === l.es) break;
    const q = new URLSearchParams({ title: t, author: l.autor[0], fields: campos, limit: '20' });
    const r = await pedir(`https://openlibrary.org/search.json?${q}`);
    const docs = (r.json?.docs || []).filter(d => autorOk(d.author_name, l)).sort((a, b) => b.edition_count - a.edition_count);
    doc = docs.find(d => tituloOk(d.title, l)) || (v === 'es' ? docs[0] : null);
    if (doc) { via = v; break; }
  }
  if (!doc) return { encontrado: false };
  const obra = (await pedir(`https://openlibrary.org${doc.key}.json`)).json || {};
  const eds = [];
  for (let off = 0; off < 2000; off += 500) {
    const j = (await pedir(`https://openlibrary.org${doc.key}/editions.json?limit=500&offset=${off}`)).json;
    eds.push(...(j?.entries || []));
    if (!j || eds.length >= j.size) break;
  }
  const esp = eds.filter(e => (e.languages || []).some(x => x.key === '/languages/spa'));
  const espCub = esp.find(e => (e.covers || []).some(c => c > 0));
  const textos = [texto(obra.description), ...esp.map(e => texto(e.description))].filter(t => t.length > 40);
  const sinopsisEs = textos.find(t => idioma(t) === 'es');
  const cubEs = espCub?.covers.find(c => c > 0);
  return {
    encontrado: true, via, clave: doc.key, titulo: doc.title, autor: doc.author_name?.[0],
    ediciones: eds.length, edicionesEs: esp.length,
    portada: !!doc.cover_i && await imagenValida(`https://covers.openlibrary.org/b/id/${doc.cover_i}-M.jpg?default=false`, 500),
    portadaEs: !!cubEs && await imagenValida(`https://covers.openlibrary.org/b/id/${cubEs}-M.jpg?default=false`, 500),
    sinopsis: textos.length > 0, sinopsisEs: !!sinopsisEs, largoEs: sinopsisEs?.length || 0,
    puntaje: doc.ratings_average ? +doc.ratings_average.toFixed(2) : null, votos: doc.ratings_count || 0
  };
}

let gbRechazos = 0, gbIntentos = 0;
async function googleBooks(l) {
  if (gbRechazos >= 4) return { rechazado: true, omitido: true };
  const q = new URLSearchParams({ q: `intitle:"${l.es}" inauthor:"${l.autor[0]}"`, langRestrict: 'es', country: 'CL', maxResults: '20', printType: 'books' });
  gbIntentos++;
  const r = await pedir(`https://www.googleapis.com/books/v1/volumes?${q}`, { pausa: 1500 });
  if (r.status !== 200) { gbRechazos++; return { rechazado: true, estado: r.status }; }
  const its = (r.json.items || []).map(i => i.volumeInfo).filter(v => autorOk(v.authors, l) && v.language === 'es' && tituloOk(v.title, l));
  if (!its.length) return { encontrado: false };
  const desc = its.map(v => sinHtml(v.description)).filter(t => t.length > 40);
  const des = desc.find(t => idioma(t) === 'es');
  const img = its.find(v => v.imageLinks?.thumbnail)?.imageLinks.thumbnail.replace('http:', 'https:');
  const pun = its.filter(v => v.averageRating).sort((a, b) => b.ratingsCount - a.ratingsCount)[0];
  return {
    encontrado: true, titulo: its[0].title, resultados: its.length,
    portada: !!img && await imagenValida(img, 500), sinopsis: desc.length > 0, sinopsisEs: !!des, largoEs: des?.length || 0,
    puntaje: pun?.averageRating ?? null, votos: pun?.ratingsCount || 0
  };
}

const MD = 'https://api.mangadex.org';
async function mangaDex(m) {
  const q = new URLSearchParams({ title: m.t, limit: '25', 'order[relevance]': 'desc' });
  for (const c of ['safe', 'suggestive', 'erotica']) q.append('contentRating[]', c);
  for (const i of ['author', 'cover_art']) q.append('includes[]', i);
  const r = await pedir(`${MD}/manga?${q}`, { pausa: 400 });
  if (r.status !== 200) return { rechazado: true, estado: r.status };
  const nombres = x => [...Object.values(x.attributes.title), ...x.attributes.altTitles.flatMap(Object.values)];
  const cand = r.json.data.filter(x => x.attributes.originalLanguage === 'ja' && nombres(x).some(n => norm(n) === norm(m.t))
    && (!m.autor || x.relationships.some(a => a.type === 'author' && norm(a.attributes?.name).includes(norm(m.autor)))));
  const s = cand.find(x => Object.values(x.attributes.title).some(n => norm(n) === norm(m.t))) || cand[0];
  if (!s) return { encontrado: false };
  const a = s.attributes, covers = [];
  for (let off = 0; ; off += 100) {
    const j = (await pedir(`${MD}/cover?manga[]=${s.id}&limit=100&offset=${off}&order[volume]=asc`, { pausa: 400 })).json;
    covers.push(...(j?.data || []));
    if (!j?.data || covers.length >= j.total) break;
  }
  const est = (await pedir(`${MD}/statistics/manga/${s.id}`, { pausa: 400 })).json?.statistics?.[s.id];
  const entero = c => /^\d+$/.test(c.attributes.volume || '') && +c.attributes.volume > 0;
  const tomos = f => new Set(covers.filter(c => entero(c) && f(c)).map(c => +c.attributes.volume));
  const todos = tomos(() => true), es = tomos(c => ['es', 'es-la'].includes(c.attributes.locale));
  const total = m.tomos || Math.max(+a.lastVolume || 0, ...todos);
  const faltan = Array.from({ length: total }, (_, i) => i + 1).filter(n => !todos.has(n));
  // Descarga de una muestra: primer, medio y último tomo.
  const url = c => `https://uploads.mangadex.org/covers/${s.id}/${c.attributes.fileName}.256.jpg`;
  const orden = [...todos].sort((x, y) => x - y);
  const muestra = [...new Set([orden[0], orden[orden.length >> 1], orden.at(-1)])].filter(Boolean);
  let ok = 0;
  for (const n of muestra) if (await imagenValida(url(covers.find(c => +c.attributes.volume === n)), 400)) ok++;
  const principal = s.relationships.find(x => x.type === 'cover_art')?.attributes?.fileName;
  const dEs = a.description.es || a.description['es-la'];
  return {
    encontrado: true, id: s.id, titulo: Object.values(a.title)[0], clasificacion: a.contentRating, estado: a.status,
    portada: !!principal, sinopsis: Object.keys(a.description).length > 0, sinopsisEs: !!dEs && idioma(dEs) === 'es', largoEs: dEs?.length || 0,
    puntaje: est?.rating?.bayesian ? +est.rating.bayesian.toFixed(2) : null,
    tomosReferencia: total, referenciaFija: !!m.tomos, tomosConPortada: total - faltan.length, tomosConPortadaEs: [...es].filter(n => n <= total).length,
    faltan, muestraDescargada: `${ok}/${muestra.length}`, ejemplo: covers.length ? url(covers.find(entero) || covers[0]) : null
  };
}

async function origenCruzado(nombre, url) {
  const con = await pedir(url, { bin: true, intentos: 1, headers: { Origin: ORIGEN, Referer: ORIGEN + '/elobook/' } });
  const sin = await pedir(url, { bin: true, intentos: 1 });
  const sha = b => b ? createHash('sha256').update(b).digest('hex').slice(0, 12) : null;
  return { nombre, estado: con.status, permiteOrigen: con.h.get('access-control-allow-origin'), tipo: con.h.get('content-type'),
    bytesDesdeOtraWeb: con.bytes, bytesDirecto: sin.bytes, mismoContenido: sha(con.buf) === sha(sin.buf) };
}

const R = { fecha: new Date().toISOString(), libros: [], mangas: [], origen: [] };
for (const l of libros) {
  const f = { titulo: l.es, genero: l.genero, openLibrary: await openLibrary(l), googleBooks: await googleBooks(l) };
  R.libros.push(f); console.log(JSON.stringify(f));
}
for (const m of mangas) { const f = { titulo: m.t, genero: m.genero, mangaDex: await mangaDex(m) }; R.mangas.push(f); console.log(JSON.stringify(f)); }

const md1 = R.mangas.find(m => m.mangaDex.ejemplo)?.mangaDex;
for (const [n, u] of [
  ['Open Library, búsqueda', 'https://openlibrary.org/search.json?q=dune&limit=1'],
  ['Open Library, ficha', 'https://openlibrary.org/works/OL893415W.json'],
  ['Open Library, portada', 'https://covers.openlibrary.org/b/id/12547191-M.jpg'],
  ['Google Books, búsqueda', 'https://www.googleapis.com/books/v1/volumes?q=dune&maxResults=1'],
  ['MangaDex, búsqueda', `${MD}/manga?title=nana&limit=1`],
  ...(md1 ? [['MangaDex, portada', md1.ejemplo]] : [])
]) R.origen.push(await origenCruzado(n, u));
R.google = { consultas: gbIntentos, rechazadas: gbRechazos };
R.errores = errores;

const n = (a, f) => a.filter(f).length, si = b => b ? 'Sí' : 'No';
const ol = R.libros.map(x => x.openLibrary), gb = R.libros.map(x => x.googleBooks), md = R.mangas.map(x => x.mangaDex);
const col = (a, k) => n(a, x => x[k]);
const celdaG = (x, k) => x.rechazado ? 'Rechazada' : !x.encontrado ? 'No encontrado' : k === 'puntaje' ? x.puntaje ?? '—' : si(x[k]);
let out = `# Resultados de la prueba de fuentes\n\nEjecución: ${R.fecha}. Sin claves.\n\n| Medición | Open Library (${ol.length}) | Google Books (${gb.length}) | MangaDex (${md.length}) |\n|---|---|---|---|\n`;
for (const [t, k] of [['Encontrados', 'encontrado'], ['Portada', 'portada'], ['Portada de edición en español', 'portadaEs'], ['Sinopsis en cualquier idioma', 'sinopsis'], ['Sinopsis en español', 'sinopsisEs'], ['Puntaje', 'puntaje']])
  out += `| ${t} | ${col(ol, k)} | ${k === 'portadaEs' ? '—' : col(gb, k)} | ${k === 'portadaEs' ? '—' : col(md, k)} |\n`;
out += `\nGoogle Books: ${gbIntentos} títulos consultados, ${gbRechazos} rechazados.\n\n## Libros\n\n| Título | OL: hallado como | Portada | Portada esp. | Sinopsis esp. | Puntaje (votos) | GB: portada | GB: sinopsis esp. | GB: puntaje |\n|---|---|---|---|---|---|---|---|---|\n`;
for (const x of R.libros) { const o = x.openLibrary, g = x.googleBooks; out += `| ${x.titulo} | ${o.titulo || 'No encontrado'} | ${si(o.portada)} | ${si(o.portadaEs)} | ${si(o.sinopsisEs)} | ${o.puntaje ?? '—'} (${o.votos || 0}) | ${celdaG(g, 'portada')} | ${celdaG(g, 'sinopsisEs')} | ${celdaG(g, 'puntaje')} |\n`; }
out += `\n## Mangas\n\n| Serie | Portada | Sinopsis esp. | Puntaje | Tomos con portada | Con portada en español | Faltan |\n|---|---|---|---|---|---|---|\n`;
for (const x of R.mangas) { const d = x.mangaDex; out += d.encontrado ? `| ${x.titulo} | ${si(d.portada)} | ${si(d.sinopsisEs)} | ${d.puntaje ?? '—'} | ${d.tomosConPortada} de ${d.tomosReferencia} | ${d.tomosConPortadaEs} | ${d.faltan.join(', ') || '—'} |\n` : `| ${x.titulo} | ${d.rechazado ? 'Rechazada ' + d.estado : 'No encontrado'} | | | | | |\n`; }
out += `\n## Consultas desde otra web\n\n| Recurso | Estado | Permiso (CORS) | Igual que directo |\n|---|---|---|---|\n`;
for (const o of R.origen) out += `| ${o.nombre} | ${o.estado} | ${o.permiteOrigen || 'No'} | ${si(o.mismoContenido)} (${o.bytesDesdeOtraWeb} / ${o.bytesDirecto} bytes) |\n`;
writeFileSync(new URL('resultados.json', dir), JSON.stringify(R, null, 1) + '\n');
writeFileSync(new URL('resultados.md', dir), out);
console.log(out); console.log(JSON.stringify(errores, null, 1));
