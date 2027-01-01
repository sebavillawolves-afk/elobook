// Consultas a otras páginas: respeta sus límites, reintenta y guarda las respuestas.

const DIA = 86400000;

/* ---------- Respuestas guardadas ---------- */
// En IndexedDB, aparte de la biblioteca. Si el navegador no lo permite, solo en memoria.
const memoria = new Map();
let base;
const abrirBase = () => (base ??= new Promise((listo) => {
  try {
    const p = indexedDB.open('elobook-cache', 1);
    p.onupgradeneeded = () => p.result.createObjectStore('datos');
    p.onsuccess = () => listo(p.result);
    p.onerror = p.onblocked = () => listo(null);
  } catch { listo(null); }
}));
const operar = async (modo, hacer) => {
  const b = await abrirBase();
  if (!b) return undefined;
  return new Promise((listo) => {
    try {
      const t = b.transaction('datos', modo);
      const r = hacer(t.objectStore('datos'));
      t.oncomplete = () => listo(r?.result);
      t.onerror = t.onabort = () => listo(undefined);
    } catch { listo(undefined); }
  });
};
export async function leerCache(clave) {
  const x = memoria.get(clave) ?? await operar('readonly', (a) => a.get(clave));
  if (!x || (x.vence && x.vence < Date.now())) return undefined;
  memoria.set(clave, x);
  return x.valor;
}
export async function guardarCache(clave, valor, dias = null) {
  const x = { valor, vence: dias === null ? null : Date.now() + dias * DIA };
  memoria.set(clave, x);
  await operar('readwrite', (a) => { a.put(x, clave); });
}
export async function olvidar(clave) {
  memoria.delete(clave);
  await operar('readwrite', (a) => { a.delete(clave); });
}
export async function limpiarCache() {
  await operar('readwrite', (a) => {
    a.openCursor().onsuccess = (e) => {
      const c = e.target.result;
      if (!c) return;
      if (c.value.vence && c.value.vence < Date.now()) c.delete();
      c.continue();
    };
  });
}
const enCurso = new Map();
// Devuelve lo guardado o lo calcula una sola vez, aunque se pida dos veces a la par.
export async function recordar(clave, dias, calcular) {
  const previo = await leerCache(clave);
  if (previo !== undefined) return previo;
  if (!enCurso.has(clave)) {
    enCurso.set(clave, (async () => {
      try {
        const valor = await calcular();
        if (valor !== undefined) await guardarCache(clave, valor, typeof dias === 'function' ? dias(valor) : dias);
        return valor;
      } finally { enCurso.delete(clave); }
    })());
  }
  return enCurso.get(clave);
}

/* ---------- Turnos y consultas ---------- */
// Tiempo mínimo entre consultas a cada fuente. Open Library admite 1 por segundo.
const PAUSAS = { 'openlibrary.org': 1050, 'es.wikipedia.org': 120, 'www.wikidata.org': 120, 'api.mymemory.translated.net': 350, 'itunes.apple.com': 600 };
const ultima = {};
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
async function turno(host) {
  const ahora = Date.now();
  const cuando = Math.max(ahora, (ultima[host] ?? 0) + (PAUSAS[host] ?? 0));
  ultima[host] = cuando;
  if (cuando > ahora) await dormir(cuando - ahora);
}

export class ErrorDeFuente extends Error {
  constructor(mensaje, estado = 0) { super(mensaje); this.estado = estado; }
}
export async function pedirJSON(url, { intentos = 2, espera = 15000 } = {}) {
  const { host } = new URL(url);
  let error;
  for (let i = 0; i < intentos; i++) {
    if (i) await dormir(1500 * i);
    await turno(host);
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(espera), ...pedirJSON.opciones });
      if (r.ok) return await r.json();
      error = new ErrorDeFuente(`${host} respondió ${r.status}`, r.status);
      if (r.status < 500 && r.status !== 429) break; // repetir no lo arregla
    } catch (e) { error = new ErrorDeFuente(`${host}: ${e.message}`); }
  }
  throw error;
}
