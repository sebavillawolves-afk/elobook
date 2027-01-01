// Reglas de la biblioteca. Sin pantalla ni almacenamiento, para poder probarlas solas.
//
// Una biblioteca es { version: 1, lecturas: { [clave]: lectura } }.
// La clave es el id del libro, o "idSerie#3" para el tomo 3 de una serie.
// Una lectura es { estado, fecha, actualizado }:
//   estado       leyendo | porleer | leido | abandonado
//   fecha        "AAAA-MM-DD" de término; solo en los leídos, o null si no se recuerda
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

export const bibliotecaVacia = () => ({ version: VERSION, lecturas: {} });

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

export function crearLectura(estado, { fecha, ahora = new Date() } = {}) {
  if (!IDS.has(estado)) throw new Error(`Estado desconocido: ${estado}`);
  let termino = null;
  if (estado === 'leido') {
    termino = fecha === undefined ? hoy(ahora) : fecha;
    if (termino !== null && !fechaValida(termino)) throw new Error('La fecha no es válida');
  }
  return { estado, fecha: termino, actualizado: ahora.getTime() };
}

// Los cambios son { [clave]: lectura, o null para quitarla }.
// Devuelve la biblioteca nueva y el cambio inverso, que sirve para deshacer.
export function aplicarCambios(biblioteca, cambios) {
  const lecturas = { ...biblioteca.lecturas };
  const inverso = {};
  for (const [clave, lectura] of Object.entries(cambios)) {
    inverso[clave] = lecturas[clave] ?? null;
    if (lectura === null) delete lecturas[clave];
    else lecturas[clave] = lectura;
  }
  return { biblioteca: { ...biblioteca, lecturas }, inverso };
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
    else cambios[clave] = crearLectura('leido', opciones);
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

// Lecturas de una sección, unidas a su título. orden: "fecha" o "titulo".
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
  return lista.sort((x, y) => {
    if (estado === 'leido') {
      const d = (y.lectura.fecha ?? '').localeCompare(x.lectura.fecha ?? '');
      if (d) return d;
      if (x.titulo.id === y.titulo.id) return y.tomo - x.tomo;
    }
    return y.lectura.actualizado - x.lectura.actualizado || porTitulo(x, y);
  });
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
  let omitidas = 0;
  for (const [clave, l] of Object.entries(datos.lecturas)) {
    const sirve = esObjeto(l) && IDS.has(l.estado) && existeEn(catalogo, clave)
      && (l.estado !== 'leido' || l.fecha === null || fechaValida(l.fecha));
    if (!sirve) { omitidas++; continue; }
    biblioteca.lecturas[clave] = {
      estado: l.estado,
      fecha: l.estado === 'leido' ? l.fecha : null,
      actualizado: Number.isFinite(l.actualizado) ? l.actualizado : 0,
    };
  }
  return { biblioteca, omitidas };
}

export function crearRespaldo(biblioteca, ahora = new Date()) {
  return JSON.stringify({ app: 'elobook', version: VERSION, creado: ahora.toISOString(), lecturas: biblioteca.lecturas }, null, 2);
}

export function leerRespaldo(texto, catalogo) {
  let datos;
  try { datos = JSON.parse(texto); } catch { throw new Error('El archivo no es un respaldo de Elobook.'); }
  if (datos?.app !== 'elobook') throw new Error('El archivo no es un respaldo de Elobook.');
  return revisarBiblioteca(datos, catalogo);
}
