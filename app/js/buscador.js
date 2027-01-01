// Cómo se busca: sugerencias mientras se escribe, resultados y "Quizás quisiste decir".
// Combina lo propio (biblioteca y catálogo de mangas), Wikipedia en español y Open Library.

import { cobertura, empiezaCon, norm, palabras, parecido } from './texto.js';
import { pedirJSON, recordar } from './red.js';
import { buscarAutor, buscarLibros, libroPorId, obrasDeAutor } from './openlibrary.js';

/* ---------- Lo propio ---------- */
// titulos: lo guardado y las series del catálogo. Responde al instante.
export function buscarPropios(titulos, escrito, { completo = false } = {}) {
  const q = norm(escrito);
  if (q.length < 2) return [];
  const r = [];
  for (const t of titulos) {
    const nombres = [t.titulo, t.original, ...(t.otros ?? [])].filter(Boolean);
    const todo = `${nombres.join(' ')} ${t.autor}`;
    let nota = 0;
    if (nombres.some((n) => norm(n).startsWith(q))) nota = 3;
    else if (empiezaCon(escrito, todo)) nota = 2;
    else if (completo && cobertura(escrito, todo) >= 0.8) nota = 1;
    if (nota) r.push([nota + Math.max(...nombres.map((n) => parecido(n, q))), t]);
  }
  return r.sort((a, b) => b[0] - a[0]).map(([, t]) => t);
}

/* ---------- Wikipedia en español ---------- */
const OBRA = /novela|libro|manga|cuento|poemario|ensayo|saga|trilog[ií]a|serie literaria|autobiograf|historieta|c[oó]mic|obra (literaria|de teatro|de |escrita)|relato|antolog/i;
const NO_OBRA = /^(pel[ií]cula|film|serie de (televisi|tv|anime)|[aá]lbum|canci[oó]n|episodio|videojuego|personaje|telenovela|miniserie|premio|editorial|g[eé]nero|[oó]pera|adaptaci|escritor|autor|dibujant|lista)/i;
const AUTOR = /escritor|novelista|\bautora?\b|poeta|poetisa|historiador|psiquiatra|psic[oó]log|periodista|dramaturg|ensayista|mangaka|fil[oó]sof|cuentista|guionista|divulgador/i;
const sinParentesis = (s) => s.replace(/ \([^)]*\)$/, '');
export function clasificar(paginas) {
  return paginas.map((p) => {
    const nota = p.description ?? '';
    const tipo = OBRA.test(nota) && !NO_OBRA.test(nota) ? 'obra' : AUTOR.test(nota) && !/^(libro|novela|pel)/i.test(nota) ? 'autor' : null;
    return { tipo, titulo: sinParentesis(p.title), nota, wikidata: p.pageprops?.wikibase_item ?? null };
  }).filter((p) => p.tipo);
}
const wikipedia = async (parametros) => {
  const j = await pedirJSON(`https://es.wikipedia.org/w/api.php?${new URLSearchParams({ action: 'query', prop: 'description|pageprops', ppprop: 'wikibase_item', redirects: 1, format: 'json', origin: '*', ...parametros })}`, { espera: 8000 });
  return clasificar(Object.values(j?.query?.pages ?? {}).sort((a, b) => a.index - b.index));
};
export const sugerencias = (escrito) => recordar(`wiki:${norm(escrito)}`, 7, () => wikipedia({ generator: 'prefixsearch', gpssearch: escrito.trim(), gpslimit: 12, gpsprofile: 'fuzzy' }));
// Busca en el texto de los artículos tolerando errores en cada palabra.
const articulos = (escrito) => recordar(`wiki:texto:${norm(escrito)}`, 7, () => wikipedia({ generator: 'search', gsrsearch: palabras(escrito).map((p) => (p.length >= 4 ? `${p}~` : p)).join(' '), gsrlimit: 20 }));

// Número de Open Library anotado en Wikidata: lleva a la ficha correcta sin adivinar.
const numeroOL = (wikidata) => recordar(`wd:${wikidata}`, 90, async () => {
  const j = await pedirJSON(`https://www.wikidata.org/w/api.php?${new URLSearchParams({ action: 'wbgetclaims', entity: wikidata, property: 'P648', format: 'json', origin: '*' })}`, { espera: 8000 });
  return (j?.claims?.P648 ?? []).map((c) => c.mainsnak?.datavalue?.value).filter((v) => typeof v === 'string');
});

// Del artículo al libro de Open Library, o null.
export async function libroDeArticulo(a) {
  const numeros = a.wikidata ? await numeroOL(a.wikidata).catch(() => []) : [];
  const clave = numeros.find((n) => /^OL\d+W$/.test(n));
  if (clave) {
    const l = await libroPorId(`ol-${clave}`);
    if (l) return l;
  }
  const { buenos } = await buscarLibros(a.titulo);
  const autor = a.nota.match(/ (?:de|del|por) (?:la |el )?(?:escritora? |autora? )?(?:\p{Ll}+ )?(\p{Lu}.*)$/u)?.[1];
  return buenos.find((l) => parecido(l.titulo, a.titulo) >= 0.85 && (!autor || cobertura(l.autor, autor) >= 0.6)) ?? null;
}
export async function claveDeAutor({ titulo, wikidata }) {
  const numeros = wikidata ? await numeroOL(wikidata).catch(() => []) : [];
  return numeros.find((n) => /^OL\d+A$/.test(n)) ?? buscarAutor(titulo);
}

/* ---------- Búsqueda completa ---------- */
// Devuelve { libros, dudosos, falla }. Nunca lanza un error.
export async function buscar(escrito) {
  const [ol, wiki] = await Promise.allSettled([buscarLibros(escrito), sugerencias(escrito).then(async (s) => {
    // Hay títulos en español que Open Library no relaciona con su ficha principal, como "Crimen y castigo".
    const a = s.find((x) => x.tipo === 'obra' && parecido(x.titulo, escrito) >= 0.95);
    return a ? libroDeArticulo(a) : null;
  })]);
  const { buenos, dudosos } = ol.status === 'fulfilled' ? ol.value : { buenos: [], dudosos: [] };
  let libros = buenos;
  const exacto = wiki.status === 'fulfilled' ? wiki.value : null;
  if (exacto) {
    const repetido = (l) => l.id === exacto.id || (norm(l.titulo) === norm(exacto.titulo) && (l.autorId === exacto.autorId || l.autor === exacto.autor));
    const primero = buenos[0];
    libros = [exacto, ...buenos.filter((l) => !repetido(l))];
    // Si otro libro es mucho más conocido y calza igual, conserva el primer lugar.
    if (primero && !repetido(primero) && norm(primero.titulo) === norm(escrito) && primero.lectores > exacto.lectores * 3) libros = [primero, ...libros.filter((l) => l !== primero)];
  }
  return { libros, dudosos, falla: ol.status === 'rejected' };
}

/* ---------- Quizás quisiste decir ---------- */
// Cada forma de separar lo escrito en autor y título, en cualquier orden.
export function divisiones(escrito) {
  const p = norm(escrito).split(' ').filter(Boolean);
  const r = [];
  for (const k of [3, 2, 1]) {
    if (p.length <= k) continue;
    r.push([p.slice(0, k).join(' '), p.slice(k).join(' ')], [p.slice(-k).join(' '), p.slice(0, -k).join(' ')]);
  }
  return r.filter(([autor]) => autor.length >= 5);
}
const parecidoAutor = (escrito, nombre) => {
  const n = norm(nombre).split(' ');
  const k = escrito.split(' ').length;
  return Math.max(...n.map((_, i) => parecido(n.slice(i, i + k).join(' '), escrito)), parecido(nombre, escrito));
};
const parecidoTitulo = (l, escrito) => Math.max(parecido(l.titulo, escrito), l.original ? parecido(l.original, escrito) : 0);

// Devuelve { libro, otros, autor } o null si nada se parece lo suficiente.
export async function quizas(escrito) {
  const proponer = async (libro) => {
    const otros = libro.autorId ? await obrasDeAutor(libro.autorId).catch(() => []) : [];
    return { libro, autor: libro.autor, otros: otros.filter((l) => l.id !== libro.id && norm(l.titulo) !== norm(libro.titulo)).slice(0, 5) };
  };
  const intentar = async (hacer) => { try { return await hacer(); } catch { return null; } };

  // 1. El título con errores, corregido por Wikipedia.
  // 2. Autor y título juntos: la descripción del artículo suele nombrar al autor.
  for (const [lista, minimo] of [
    [() => sugerencias(escrito), (a) => parecido(a.titulo, escrito) >= 0.68],
    [() => articulos(escrito), (a) => cobertura(escrito, `${a.titulo} ${a.nota}`) >= 0.72 && cobertura(a.titulo, escrito) >= 0.6],
  ]) {
    const nota = (a) => cobertura(escrito, `${a.titulo} ${a.nota}`) + cobertura(a.titulo, escrito);
    const candidatos = ((await intentar(lista)) ?? []).filter((a) => a.tipo === 'obra' && minimo(a)).sort((a, b) => nota(b) - nota(a));
    for (const a of candidatos.slice(0, 2)) {
      const libro = await intentar(() => libroDeArticulo(a));
      if (libro) return proponer(libro);
    }
  }
  // 3. Reconocer al autor y buscar entre sus obras el título más parecido.
  const autores = new Map();
  const listas = await Promise.all(divisiones(escrito).map(async ([autor, titulo]) => [autor, titulo, (await intentar(() => sugerencias(autor))) ?? []]));
  for (const [autor, titulo, lista] of listas) {
    for (const a of lista.filter((x) => x.tipo === 'autor')) {
      const s = parecidoAutor(autor, a.titulo);
      if (s >= 0.78 && s > (autores.get(a.titulo)?.s ?? 0)) autores.set(a.titulo, { s, a, titulo });
    }
  }
  const elegidos = [...autores.values()].sort((x, y) => y.s - x.s).slice(0, 2);
  for (const { a, titulo } of elegidos) {
    const clave = await intentar(() => claveDeAutor(a));
    const obras = clave ? (await intentar(() => obrasDeAutor(clave))) ?? [] : [];
    const mejor = obras.map((l) => [parecidoTitulo(l, titulo), l]).sort((x, y) => y[0] - x[0])[0];
    if (mejor?.[0] >= 0.6) return { libro: mejor[1], autor: mejor[1].autor, otros: obras.filter((l) => l !== mejor[1]).slice(0, 5) };
  }
  return null;
}
