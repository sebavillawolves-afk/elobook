// Comparar, limpiar y dividir textos. Sin pantalla ni red, para poder probarlo solo.

export const norm = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
export const esLatino = (s) => !/[^\p{Script=Latin}\p{Script=Common}\p{Script=Inherited}]/u.test(s);

// Parecido de 0 a 1 según los cambios necesarios para pasar de un texto al otro.
export function parecido(a, b) {
  a = norm(a); b = norm(b);
  if (!a || !b) return 0;
  if (a === b) return 1;
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] !== b[j - 1]));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  }
  return 1 - d[a.length][b.length] / Math.max(a.length, b.length);
}

const COMUNES = new Set('el la los las un una de del y e o en a al the of and an to in i'.split(' '));
export function palabras(s) {
  const todas = norm(s).split(' ').filter(Boolean);
  const utiles = todas.filter((p) => !COMUNES.has(p));
  return utiles.length ? utiles : todas;
}
// Para saber si dos títulos son el mismo: "El crimen y el castigo" = "Crimen y castigo".
export const claveTitulo = (s) => palabras(s).join(' ');
// Qué parte de lo escrito aparece en el texto, aunque tenga errores. De 0 a 1.
// Una palabra que no se parece a ninguna cuenta 0: así "sambra" no llega a "Dumas".
export function cobertura(escrito, texto) {
  const suyas = norm(texto).split(' ').filter(Boolean);
  const mias = palabras(escrito);
  if (!mias.length || !suyas.length) return 0;
  let suma = 0;
  for (const p of mias) {
    const s = Math.max(...suyas.map((x) => parecido(p, x)));
    suma += s >= 0.6 ? s : 0;
  }
  return suma / mias.length;
}
// Lo mismo, sin perdonar errores: solo acepta plurales y terminaciones.
export function contiene(escrito, texto) {
  const suyas = norm(texto).split(' ');
  const mias = palabras(escrito);
  const igual = (p, x) => p === x || (Math.min(p.length, x.length) >= 4 && Math.abs(p.length - x.length) <= 2 && (p.startsWith(x) || x.startsWith(p)));
  const n = mias.filter((p) => suyas.some((x) => igual(p, x))).length;
  return n === mias.length || (mias.length >= 5 && n >= mias.length - 1);
}
// Faltas de ortografía frecuentes en español: h muda, s por z o c, b por v, y por ll.
// Devuelve lo escrito con un solo cambio cada vez.
export function variantes(escrito) {
  const p = norm(escrito).split(' ').filter(Boolean);
  const r = new Set();
  p.forEach((w, i) => {
    if (w.length < 4) return;
    const otras = [/^[aeiou]/.test(w) && `h${w}`, w[0] === 'h' && w.slice(1), w[0] === 's' && `z${w.slice(1)}`, w[0] === 's' && /^s[ei]/.test(w) && `c${w.slice(1)}`, /^[zc]/.test(w) && /^(z|c[ei])/.test(w) && `s${w.slice(1)}`, w[0] === 'b' && `v${w.slice(1)}`, w[0] === 'v' && `b${w.slice(1)}`, w[0] === 'y' && `ll${w.slice(1)}`, /[aeio]s$/.test(w) && w.length > 5 && `${w.slice(0, -1)}z`, /z$/.test(w) && `${w.slice(0, -1)}s`];
    for (const o of otras) if (o) r.add([...p.slice(0, i), o, ...p.slice(i + 1)].join(' '));
  });
  return [...r].slice(0, 6);
}
// Mientras se escribe: cada palabra debe ser el comienzo de alguna del texto.
export function empiezaCon(escrito, texto) {
  const suyas = norm(texto).split(' ');
  const mias = norm(escrito).split(' ').filter(Boolean);
  return mias.length > 0 && mias.every((p) => suyas.some((x) => x.startsWith(p)));
}

// "Dune / Dune" -> "Dune"; "Alas de sangre (Empíreo 1)" -> "Alas de sangre"; "LA BODA" -> "La boda"
export function limpiarTitulo(s) {
  let t = String(s ?? '').replace(/\s+/g, ' ').trim();
  t = t.replace(/\s*[([]\d+\s*\/\s*\d+[)\]]\s*$/, ''); // "[1/2]": tomo de una edición partida
  if (t === '__None__') return '';
  const partes = t.split(/\s*\/\s*/);
  if (partes.length > 1 && partes[0].length > 2) t = partes[0];
  t = t.replace(/\s+[([][^()[\]]*$/, '').replace(/\s*[([][^()[\]]*[)\]]\s*$/, '').replace(/[\s.:;,]+$/, '') || t;
  if (t.length > 4 && t === t.toUpperCase() && t !== t.toLowerCase()) t = t[0] + t.slice(1).toLowerCase();
  return t;
}

const ENTIDADES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
export const sinEntidades = (s) => String(s).replace(/&(?:#(\d+)|#x([\da-f]+)|(amp|lt|gt|quot|apos|nbsp));/gi, (x, d, h, n) => {
  if (n) return ENTIDADES[n.toLowerCase()];
  const c = d ? Number(d) : parseInt(h, 16);
  return c > 0 && c < 0x110000 ? String.fromCodePoint(c) : x;
});

// Las sinopsis de Open Library vienen con formato, enlaces y notas de los colaboradores.
export function limpiarSinopsis(s) {
  const t = sinEntidades(typeof s === 'object' && s ? s.value ?? '' : s ?? '')
    .replace(/\r\n?/g, '\n')
    .replace(/\\?\[\d{1,3}\\?\](?!\s*[:(])/g, (x, i, todo) => (todo[i - 1] === ']' ? x : '')).replace(/\\([[\]*_#()-])/g, '$1') // llamadas a notas y signos escapados
    .replace(/<br\s*\/?>|<\/p>/gi, '\n').replace(/<[^>]{1,200}>/g, '')
    .replace(/\n\s*(-{4,}|_{4,}|={4,}|\*{3,})\s*(?=\n|$)[\s\S]*$/, '') // después de la línea van notas: "También incluido en…"
    .replace(/^\s*\[[^\]]+\]:\s*\S+.*$/gm, '')
    .replace(/\(?\[?\s*(source|fuente)\s*:?[^\n]*$/gim, (x) => (x.length < 140 ? '' : x))
    .replace(/\(\s*\[[^\]]*\]\s*(\[[^\]]*\]|\([^)]*\))\s*\)/g, '')
    .replace(/\[([^\]]+)\]\s*(\[[^\]]*\]|\([^)\s]*\))/g, '$1')
    .replace(/\*{1,3}|_{2,3}|^#{1,6}\s*/gm, '');
  return t.split(/\n\s*\n|\n/).map((p) => p.replace(/\s+/g, ' ').trim()).filter((p) => /\p{L}/u.test(p)).join('\n\n');
}

// Los primeros párrafos completos, para no gastar la cuota diaria en un solo libro.
export function recortar(texto, maximo) {
  if (texto.length <= maximo) return texto;
  let r = '';
  for (const p of texto.split('\n\n')) {
    if (r && r.length + p.length > maximo) break;
    r += (r ? '\n\n' : '') + p;
  }
  if (r.length <= maximo * 1.3) return r;
  const corte = r.slice(0, maximo);
  const fin = Math.max(corte.lastIndexOf('. '), corte.lastIndexOf('? '), corte.lastIndexOf('! '));
  return fin > maximo / 3 ? corte.slice(0, fin + 1) : `${corte.slice(0, corte.lastIndexOf(' '))}…`;
}

const SENAS = {
  es: 'el la los las de que y en un una por con para su es se del al lo como más pero sus está fue',
  en: 'the of and to in is that it his her with for was on as he she by an from who they has',
  fr: 'le la les de des et en un une dans qui que pour est sur son sa avec du au ne pas',
  pt: 'o a os as de que e em um uma por com para seu sua é não do da dos das no na ao',
  it: 'il la i gli le di che e in un una per con è del della si non suo sua nel da',
  ca: 'el la els les de i que en un una per amb és seva seu del al dels com més però va són on aquest aquesta no',
  de: 'der die das und in den von zu mit ist ein eine dem im nicht sich auf für er sie',
};
const LISTAS = Object.entries(SENAS).map(([id, t]) => [id, new Set(t.split(' '))]);
// Devuelve "es", "en", etc., o null si no está claro. No se confía en lo que declara la ficha.
export function idiomaDe(texto) {
  const p = String(texto).toLowerCase().match(/\p{L}+/gu) ?? [];
  if (!p.length || !esLatino(texto.slice(0, 200))) return null;
  const n = LISTAS.map(([id, s]) => [id, p.filter((x) => s.has(x)).length / p.length]).sort((a, b) => b[1] - a[1]);
  return n[0][1] >= 0.12 && n[0][1] > n[1][1] * 1.15 ? n[0][0] : null;
}

const bytes = (s) => new TextEncoder().encode(s).length;
// Divide un párrafo en trozos que respeten el máximo de MyMemory, sin cortar frases si se puede.
export function enTrozos(parrafo, maximo = 480) {
  const trozos = [];
  const sumar = (parte) => {
    const u = trozos.length - 1;
    if (u >= 0 && bytes(`${trozos[u]} ${parte}`) <= maximo) trozos[u] += ` ${parte}`;
    else trozos.push(parte);
  };
  for (const frase of parrafo.split(/(?<=[.!?…]["'”’»)]*)\s+/)) {
    if (bytes(frase) <= maximo) { sumar(frase); continue; }
    for (const palabra of frase.split(/\s+/)) {
      if (bytes(palabra) <= maximo) { sumar(palabra); continue; }
      let resto = ''; // textos sin espacios, como los japoneses
      for (const letra of palabra) { if (bytes(resto + letra) > maximo) { trozos.push(resto); resto = ''; } resto += letra; }
      if (resto) trozos.push(resto);
    }
  }
  return trozos;
}

// Huella corta de un texto, para saber si cambió.
export function huella(s) {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0;
  return h.toString(36);
}

const GENEROS = [
  [/fantas(y|ia)|fantastica/, 'Fantasía'], [/science fiction|ciencia ficcion/, 'Ciencia ficción'],
  [/thriller|suspens/, 'Suspenso'], [/mystery|misterio/, 'Misterio'], [/detective|crime|policia|criminal/, 'Policial'],
  [/horror|terror/, 'Terror'], [/romance(?! (lit|lang))|love stor|romantic|novela rosa/, 'Romance'], [/historical fiction|fiction historical|novela historica/, 'Histórica'],
  [/erotic/, 'Erótica'], [/dystopi|distopi/, 'Distopía'], [/magic realism|realismo magico/, 'Realismo mágico'],
  [/comic|graphic novel|historieta/, 'Cómic'], [/\bmanga\b/, 'Manga'], [/poetry|poesia/, 'Poesía'], [/drama|theater|teatro/, 'Teatro'],
  [/short stor|cuentos/, 'Cuentos'], [/biograph|biografi|memoir|memorias/, 'Biografía'], [/essay|ensayo/, 'Ensayo'],
  [/self help|self actualization|habit|superacion personal|autoayuda/, 'Autoayuda'], [/psycholog|psicolog/, 'Psicología'], [/philosoph|filosof/, 'Filosofía'],
  [/business|econom|negocios/, 'Economía'], [/cooking|cocina/, 'Cocina'], [/young adult|joven adulto/, 'Juvenil'], [/juvenile|children s|infantil/, 'Infantil'],
  [/\b(world |civilization |human )?history\b(?! and criticism)|historia universal/, 'Historia'], [/\bscience\b|ciencia/, 'Ciencia'], [/relig|spiritual/, 'Religión'],
  [/adventure|aventura/, 'Aventura'], [/humor/, 'Humor'], [/politic/, 'Política'], [/\bfiction\b|novela|ficcion/, 'Novela'],
];
// Los temas vienen en varios idiomas y sin orden: se cuentan y se dejan los más repetidos.
export function generosDe(temas = []) {
  const n = new Map();
  for (const tema of temas) {
    const t = norm(tema);
    if (t.length > 60) continue;
    const g = GENEROS.find(([r]) => r.test(t))?.[1];
    if (g) n.set(g, (n.get(g) ?? 0) + 1);
  }
  const orden = [...n].sort((a, b) => b[1] - a[1]).map(([g]) => g);
  const propios = orden.filter((g) => g !== 'Novela');
  return propios.length ? propios.slice(0, 3) : orden;
}
