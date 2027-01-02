// Reglas de la biblioteca. Sin pantalla ni almacenamiento, para poder probarlas solas.
//
// Una biblioteca es { version: 1, lecturas: { [clave]: lectura }, fichas: { [id]: ficha } }.
// Las fichas son los datos básicos de cada título real guardado, para verlo sin conexión
// y llevarlo en el respaldo. Los títulos de ejemplo no la necesitan.
// La clave es el id del libro, o "idSerie#3" para el tomo 3 de una serie.
// Una lectura es { estado, fecha, compra, actualizado }:
//   estado       leyendo | porleer | leido | abandonado
//   fecha        "AAAA-MM-DD" de término; solo en los leídos, o null si no se recuerda
//   compra       comprado | porcomprar, o null si no se indicó; no depende del estado
//   actualizado  momento del último cambio, en milisegundos

export const VERSION = 1;

export const ESTADOS = [
  { id: 'leyendo', uno: 'Leyendo', seccion: 'Leyendo' },
  { id: 'porleer', uno: 'Por leer', seccion: 'Por leer' },
  { id: 'leido', uno: 'Leído', seccion: 'Leídos' },
  { id: 'abandonado', uno: 'Abandonado', seccion: 'Abandonados' },
];
const IDS = new Set(ESTADOS.map((e) => e.id));
export const nombreEstado = (id) => ESTADOS.find((e) => e.id === id)?.uno ?? 'Guardar';

export const COMPRAS = [{ id: 'comprado', nombre: 'Comprado' }, { id: 'porcomprar', nombre: 'Por comprar' }];
const compraValida = (c) => (COMPRAS.some((x) => x.id === c) ? c : null);
export const nombreCompra = (id) => COMPRAS.find((c) => c.id === id)?.nombre ?? '';

export const bibliotecaVacia = () => ({ version: VERSION, lecturas: {}, fichas: {} });

export const claveDe = (tituloId, tomo = null) => (tomo === null ? tituloId : `${tituloId}#${tomo}`);

export function partesDe(clave) {
  const i = clave.lastIndexOf('#');
  return i < 0 ? { tituloId: clave, tomo: null } : { tituloId: clave.slice(0, i), tomo: Number(clave.slice(i + 1)) };
}

// Fecha del equipo, no la universal: a las 22:00 en Chile ya es "mañana" en UTC.
export function hoy(ahora = new Date()) {
  const dos = (n) => String(n).padStart(2, '0');
  return `${ahora.getFullYear()}-${dos(ahora.getMonth() + 1)}-${dos(ahora.getDate())}`;
}

export function fechaValida(texto) {
  if (typeof texto !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(texto)) return false;
  const d = new Date(`${texto}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === texto && texto >= '1900-01-01';
}

export function crearLectura(estado, { fecha, compra = null, ahora = new Date() } = {}) {
  if (!IDS.has(estado)) throw new Error(`Estado desconocido: ${estado}`);
  let termino = null;
  if (estado === 'leido') {
    termino = fecha === undefined ? hoy(ahora) : fecha;
    if (termino !== null && !fechaValida(termino)) throw new Error('La fecha no es válida');
  }
  return { estado, fecha: termino, compra: compraValida(compra), actualizado: ahora.getTime() };
}

// Cambia solo la compra. Elegir la opción ya marcada la quita. Un título sin guardar entra en Por leer.
export function cambiarCompra(lectura, compra, ahora = new Date()) {
  if (!lectura) return crearLectura('porleer', { compra, ahora });
  return { ...lectura, compra: lectura.compra === compra ? null : compraValida(compra), actualizado: ahora.getTime() };
}

// Los cambios son { [clave]: lectura, o null para quitarla }.
// fichas: { [id]: ficha } de los títulos reales que se guardan o actualizan.
// Devuelve la biblioteca nueva, el cambio inverso y las fichas que salieron, para deshacer.
export function aplicarCambios(biblioteca, cambios, fichas = {}) {
  const lecturas = { ...biblioteca.lecturas };
  const inverso = {};
  for (const [clave, lectura] of Object.entries(cambios)) {
    inverso[clave] = lecturas[clave] ?? null;
    if (lectura === null) delete lecturas[clave];
    else lecturas[clave] = lectura;
  }
  // Solo quedan las fichas de títulos con alguna lectura.
  const usados = new Set(Object.keys(lecturas).map((c) => partesDe(c).tituloId));
  const quedan = {};
  const salen = {};
  for (const [id, f] of Object.entries({ ...biblioteca.fichas, ...fichas })) (usados.has(id) ? quedan : salen)[id] = f;
  return { biblioteca: { ...biblioteca, lecturas, fichas: quedan }, inverso, fichas: salen };
}

// Marca como leídos los tomos del rango. Los ya leídos conservan su fecha.
export function cambiosPorRango(biblioteca, serie, desde, hasta, opciones = {}) {
  const a = Math.max(1, Math.min(desde, hasta));
  const b = Math.min(serie.tomos, Math.max(desde, hasta));
  const cambios = {};
  let yaLeidos = 0;
  for (let n = a; n <= b; n++) {
    const clave = claveDe(serie.id, n);
    if (biblioteca.lecturas[clave]?.estado === 'leido') yaLeidos++;
    else cambios[clave] = crearLectura('leido', { ...opciones, compra: biblioteca.lecturas[clave]?.compra });
  }
  return { cambios, yaLeidos, desde: a, hasta: b };
}

// Un solo total por sección: cada lectura, sea libro o tomo, suma 1.
export function totales(biblioteca) {
  const t = Object.fromEntries(ESTADOS.map((e) => [e.id, 0]));
  for (const l of Object.values(biblioteca.lecturas)) t[l.estado]++;
  return t;
}

export function resumenSerie(biblioteca, serie) {
  const t = Object.fromEntries(ESTADOS.map((e) => [e.id, 0]));
  for (let n = 1; n <= serie.tomos; n++) {
    const l = biblioteca.lecturas[claveDe(serie.id, n)];
    if (l) t[l.estado]++;
  }
  return t;
}

// Lecturas de una sección, unidas a su título. orden: "fecha", "titulo" o "autor".
export function listarSeccion(biblioteca, catalogo, estado, orden = 'fecha') {
  const lista = [];
  for (const [clave, lectura] of Object.entries(biblioteca.lecturas)) {
    if (lectura.estado !== estado) continue;
    const { tituloId, tomo } = partesDe(clave);
    const titulo = catalogo.get(tituloId);
    if (titulo) lista.push({ clave, lectura, titulo, tomo });
  }
  const porTitulo = (x, y) => x.titulo.titulo.localeCompare(y.titulo.titulo, 'es') || (x.tomo ?? 0) - (y.tomo ?? 0);
  if (orden === 'titulo') return lista.sort(porTitulo);
  if (orden === 'autor') return lista.sort((x, y) => x.titulo.autor.localeCompare(y.titulo.autor, 'es') || porTitulo(x, y));
  return lista.sort((x, y) => {
    if (estado === 'leido') {
      const d = (y.lectura.fecha ?? '').localeCompare(x.lectura.fecha ?? '');
      if (d) return d;
      if (x.titulo.id === y.titulo.id) return y.tomo - x.tomo;
    }
    return y.lectura.actualizado - x.lectura.actualizado || porTitulo(x, y);
  });
}

const PORTADA = /^(https:\/\/covers\.openlibrary\.org\/b\/id\/\d+-[SML]\.jpg|https:\/\/is\d+-ssl\.mzstatic\.com\/image\/thumb\/[\w./%-]+\/400x400bb\.jpg|datos\/[\w./-]+)$/;
const ENLACE = /^https:\/\/(books|itunes)\.apple\.com\/[^\s"<>]+$/;
const ID_REAL = /^(ol-OL\d+W|ap-\d{1,15}|md-[\w-]{1,60})$/; // Open Library, Apple Books o MangaDex
// Datos básicos de un título real. Como pueden venir de un archivo ajeno, se copia
// campo por campo y se descarta lo que no tenga la forma esperada. Devuelve null si no sirve.
export function revisarFicha(f) {
  if (f === null || typeof f !== 'object' || !ID_REAL.test(f.id) || typeof f.titulo !== 'string' || !f.titulo.trim()) return null;
  const texto = (x, largo = 300) => (typeof x === 'string' && x.trim() ? x.slice(0, largo) : null);
  const numero = (x, min, max) => (Number.isFinite(x) && x >= min && x <= max ? x : null);
  const tipo = f.id.startsWith('md-') ? 'manga' : 'libro';
  const ficha = {
    id: f.id, tipo, titulo: texto(f.titulo), original: texto(f.original), autor: texto(f.autor) ?? 'Autor desconocido',
    autorId: /^OL\d+A$/.test(f.autorId) ? f.autorId : null,
    portada: typeof f.portada === 'string' && PORTADA.test(f.portada) && !f.portada.includes('..') ? f.portada : null,
    color: /^#[\dA-F]{6}$/i.test(f.color) ? f.color : null,
    puntaje: numero(f.puntaje, 0, 5), lectores: numero(f.lectores, 0, 1e9) ?? 0, votosDe: f.votosDe === 'Apple Books' ? f.votosDe : null,
    paginas: numero(f.paginas, 1, 99999), anio: numero(f.anio, -3000, 3000), editorial: texto(f.editorial),
    generos: Array.isArray(f.generos) ? f.generos.filter((g) => texto(g)).slice(0, 6).map((g) => g.slice(0, 40)) : [],
    sinopsis: texto(f.sinopsis, 6000), traducida: f.traducida === true, huella: texto(f.huella, 20),
    enlace: typeof f.enlace === 'string' && f.enlace.length < 400 && ENLACE.test(f.enlace) ? f.enlace : null,
    fuente: tipo === 'manga' ? 'MangaDex' : f.id.startsWith('ap-') ? 'Apple Books' : 'Open Library',
  };
  if (tipo === 'manga') {
    if (!Number.isInteger(f.tomos) || f.tomos < 1 || f.tomos > 2000) return null;
    ficha.tomos = f.tomos;
  }
  return ficha;
}

const existeEn = (catalogo, clave) => {
  const { tituloId, tomo } = partesDe(clave);
  const t = catalogo.get(tituloId);
  if (!t) return false;
  return t.tipo === 'manga' ? Number.isInteger(tomo) && tomo >= 1 && tomo <= t.tomos && claveDe(tituloId, tomo) === clave : tomo === null;
};

// Revisa datos que vienen de fuera (navegador o respaldo). Lanza un error si no
// son una biblioteca; omite y cuenta las lecturas que no se pueden usar.
export function revisarBiblioteca(datos, catalogo) {
  const esObjeto = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
  if (!esObjeto(datos) || !esObjeto(datos.lecturas)) throw new Error('El archivo no es un respaldo de Elobook.');
  if (datos.version !== VERSION) throw new Error('El respaldo es de otra versión de Elobook.');
  const biblioteca = bibliotecaVacia();
  const fichas = new Map();
  if (esObjeto(datos.fichas)) {
    for (const [id, f] of Object.entries(datos.fichas)) {
      const buena = revisarFicha(f);
      if (buena && buena.id === id) fichas.set(id, buena);
    }
  }
  const conocidos = { get: (id) => fichas.get(id) ?? catalogo.get(id) };
  let omitidas = 0;
  for (const [clave, l] of Object.entries(datos.lecturas)) {
    const sirve = esObjeto(l) && IDS.has(l.estado) && existeEn(conocidos, clave)
      && (l.estado !== 'leido' || l.fecha === null || fechaValida(l.fecha));
    if (!sirve) { omitidas++; continue; }
    biblioteca.lecturas[clave] = {
      estado: l.estado,
      fecha: l.estado === 'leido' ? l.fecha : null,
      compra: compraValida(l.compra),
      actualizado: Number.isFinite(l.actualizado) ? l.actualizado : 0,
    };
    const { tituloId } = partesDe(clave);
    if (fichas.has(tituloId)) biblioteca.fichas[tituloId] = fichas.get(tituloId);
  }
  return { biblioteca, omitidas };
}

export function crearRespaldo(biblioteca, ahora = new Date()) {
  return JSON.stringify({ app: 'elobook', version: VERSION, creado: ahora.toISOString(), lecturas: biblioteca.lecturas, fichas: biblioteca.fichas }, null, 2);
}

export function leerRespaldo(texto, catalogo) {
  let datos;
  try { datos = JSON.parse(texto); } catch { throw new Error('El archivo no es un respaldo de Elobook.'); }
  if (datos?.app !== 'elobook') throw new Error('El archivo no es un respaldo de Elobook.');
  return revisarBiblioteca(datos, catalogo);
}
