// Prueba de sugerencias mientras se escribe y de "Quizás quisiste decir". Sin claves.
import { readFileSync, writeFileSync } from 'node:fs';
const dir = new URL('.', import.meta.url);
const casos = JSON.parse(readFileSync(new URL('casos.json', dir)));
const UA = 'Elobook-prueba/0.1 (https://github.com/sebavillawolves-afk/elobook)';
const espera = ms => new Promise(r => setTimeout(r, ms));
const norm = s => (s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\(.*?\)/g, ' ').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const ult = {}, tiempos = {}, errores = [];
async function pedir(url, grupo, pausa = 1100) {
  const h = new URL(url).host;
  for (let i = 0; i < 3; i++) {
    await espera(Math.max(0, (ult[h] || 0) + pausa - Date.now()));
    const t = ult[h] = Date.now();
    try {
      const r = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(30000) });
      const j = await r.json().catch(() => null);
      if (r.ok && j) { (tiempos[grupo] ??= []).push(Date.now() - t); return j; }
      errores.push(`${r.status} ${url}`);
      if (r.status < 429) return null;
    } catch (e) { errores.push(`${e.message} ${url}`); }
    await espera(4000 * (i + 1));
  }
  return null;
}
// Parecido 0 a 1 según distancia de edición (con transposiciones).
function parecido(a, b) {
  a = norm(a); b = norm(b); if (!a || !b) return 0;
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] !== b[j - 1]));
    if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
  }
  return 1 - d[a.length][b.length] / Math.max(a.length, b.length);
}
const OL = 'https://openlibrary.org';
const campos = 'key,title,author_name,edition_count,cover_i,editions,editions.title,editions.language';
const titulos = d => [d.title, ...(d.editions?.docs || []).map(e => e.title)];
const acierta = (c, d) => (c.clave && d.key?.endsWith('/' + c.clave)) || titulos(d).some(t => norm(t) === norm(c.titulo));
const pos = (c, l) => { const i = l.findIndex(d => acierta(c, d)); return i < 0 ? null : i + 1; };
async function ol(params, grupo) {
  return (await pedir(`${OL}/search.json?${new URLSearchParams({ fields: campos, lang: 'es', limit: '20', ...params })}`, grupo))?.docs || [];
}
const pal = q => norm(q).split(' ');
const comodin = q => { const p = pal(q); return 'title:(' + p.map((x, i) => i === p.length - 1 ? x + '*' : x).join(' AND ') + ')'; };
const difusa = q => 'title:(' + pal(q).map(x => x.length > 6 ? x + '~2' : x.length > 3 ? x + '~1' : null).filter(Boolean).join(' AND ') + ')';
const ordenar = (l, q) => l.map(d => ({ d, s: Math.max(...titulos(d).map(t => parecido(t, q))) + Math.min(0.1, Math.log10(1 + (d.edition_count || 0)) / 30) })).sort((a, b) => b.s - a.s).map(x => x.d);
async function wiki(q) {
  const j = await pedir(`https://es.wikipedia.org/w/api.php?${new URLSearchParams({ action: 'query', generator: 'prefixsearch', gpssearch: q, gpslimit: '10', gpsprofile: 'fuzzy', prop: 'description|pageprops', ppprop: 'wikibase_item', redirects: '1', format: 'json', origin: '*' })}`, 'Wikipedia', 1000);
  return Object.values(j?.query?.pages || {}).sort((a, b) => a.index - b.index).map(p => ({ title: p.title, desc: p.description }));
}
async function porAutor(autor, q) {
  const a = (await pedir(`${OL}/search/authors.json?${new URLSearchParams({ q: autor, limit: '5' })}`, 'OL autores'))?.docs || [];
  let via = 'directo', cand = a;
  if (!cand.length) { // autor mal escrito: búsqueda difusa por nombre
    via = 'difuso';
    const q2 = pal(autor).map(x => x.length > 6 ? x + '~2' : x.length > 3 ? x + '~1' : null).filter(Boolean).join(' AND ');
    cand = (await pedir(`${OL}/search/authors.json?${new URLSearchParams({ q: q2, limit: '10' })}`, 'OL autores'))?.docs || [];
  }
  const el = [...cand].sort((x, y) => (y.work_count || 0) - (x.work_count || 0))[0];
  if (!el) return { autor: null, lista: [] };
  const obras = await ol({ q: `author_key:${el.key}`, sort: 'editions', limit: '100' }, 'OL obras del autor');
  return { autor: el.name, via, obras: obras.length, lista: ordenar(obras, q) };
}
const R = [];
for (const c of casos) {
  const f = { titulo: c.titulo };
  f.parcial = { texto: c.parcial, olTitulo: pos(c, await ol({ title: c.parcial }, 'OL búsqueda')), olComodin: pos(c, await ol({ q: comodin(c.parcial) }, 'OL búsqueda')), wiki: pos(c, await wiki(c.parcial)) };
  const dif = await ol({ q: difusa(c.error), limit: '50' }, 'OL difusa');
  f.error = { texto: c.error, olTitulo: pos(c, await ol({ title: c.error }, 'OL búsqueda')), olDifusa: pos(c, ordenar(dif, c.error)), propuesta: ordenar(dif, c.error)[0]?.title, wiki: pos(c, await wiki(c.error)) };
  const a = await porAutor(...c.conAutor);
  f.autor = { texto: c.conAutor.join(' / '), autor: a.autor, via: a.via, obras: a.obras, posicion: pos(c, a.lista), propuesta: a.lista[0] && titulos(a.lista[0]).at(-1) };
  R.push(f); console.log(JSON.stringify(f));
}
const en = (k, m, n) => R.filter(r => r[k][m] && r[k][m] <= n).length, N = R.length;
const med = a => [...a].sort((x, y) => x - y)[a.length >> 1];
let md = `# Prueba del buscador\n\n${new Date().toISOString()}. ${N} libros. Cada número indica cuántos casos muestran el libro correcto.\n\n| Situación | Método | En primer lugar | Entre los 5 primeros |\n|---|---|---|---|\n`;
for (const [s, k, m, n] of [['Título a medio escribir', 'parcial', 'olTitulo', 'Open Library normal'], ['Título a medio escribir', 'parcial', 'olComodin', 'Open Library con comodín'], ['Título a medio escribir', 'parcial', 'wiki', 'Wikipedia en español'], ['Título con errores', 'error', 'olTitulo', 'Open Library normal'], ['Título con errores', 'error', 'olDifusa', 'Open Library difusa + parecido'], ['Título con errores', 'error', 'wiki', 'Wikipedia en español'], ['Autor y título con errores', 'autor', 'posicion', 'Obras del autor + parecido']])
  md += `| ${s} | ${n} | ${en(k, m, 1)} | ${en(k, m, 5)} |\n`;
md += `\nCombinados, entre los 5 primeros: a medio escribir ${R.filter(r => [r.parcial.olTitulo, r.parcial.olComodin, r.parcial.wiki].some(x => x && x <= 5)).length}; con errores ${R.filter(r => [r.error.olTitulo, r.error.olDifusa, r.error.wiki].some(x => x && x <= 5)).length}.\n\n## Tiempo de respuesta (mediana)\n\n`;
for (const [k, v] of Object.entries(tiempos)) md += `- ${k}: ${med(v)} ms (${v.length} consultas)\n`;
writeFileSync(new URL('resultados.md', dir), md);
writeFileSync(new URL('resultados.json', dir), JSON.stringify({ casos: R, errores }, null, 1) + '\n');
console.log(md);
