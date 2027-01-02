import { ESTADOS, COMPRAS, nombreEstado, nombreCompra, cambiarCompra, claveDe, partesDe, hoy, fechaValida, crearLectura, cambiosPorRango, totales, resumenSerie, listarSeccion, crearRespaldo, leerRespaldo, revisarFicha, bibliotecaVacia } from './biblioteca.js';
import { crearAlmacen } from './almacen.js';
import { TITULOS, CATALOGO, MUESTRA } from './catalogo.js';
import { portada, fondoDe, colorDePortada, esc } from './portadas.js';
import { buscar, buscarPropios, claveDeAutor, encontrarAutor, libroDeArticulo, quizas, sugerencias, tambien } from './buscador.js';
import { detalleDe, enlaceOL, obrasDeAutor } from './openlibrary.js';
import { adelanto, clavesApple, fichaApple, libroApple, listaApple, mejorar, mismoLibro, puntajeDe, soloEnApple, votosEEUU } from './espanol.js';
import { conservar, descargarPortadas, prepararDescargas } from './descargas.js';
import { empiezaCon, huella, norm, recortar } from './texto.js';
import { traducir } from './traductor.js';
import { sagaDe } from './sagas.js';
import { guardarCache, leerCache, limpiarCache, olvidar, recordar } from './red.js';

const $ = (s) => document.querySelector(s);
const principal = $('#contenido');
const ventana = $('#ventana');

let almacen;
let biblioteca = bibliotecaVacia();
let orden = 'fecha';
let filtroCompra = ''; // '', comprado o porcomprar; se mantiene al cambiar de sección
// Títulos reales: lo visto en esta visita (vistos), la ficha completa (detalles) y lo guardado.
const vistos = new Map();
const detalles = new Map();
const sagas = new Map(); // id del libro -> su saga, null si no tiene, o undefined mientras se busca
const catalogo = { get: (id) => CATALOGO.get(id) ?? detalles.get(id)?.t ?? biblioteca.fichas[id] ?? vistos.get(id) };
const esReal = (t) => !t.id.startsWith('ej-');
const esFichaDeLibro = (id) => /^(ol-OL\d+W|ap-\d{1,15})$/.test(id);
const deApple = (t) => t.id.startsWith('ap-');
const ver = (libros) => { for (const l of libros) if (!CATALOGO.has(l.id)) vistos.set(l.id, { ...l, color: vistos.get(l.id)?.color ?? biblioteca.fichas[l.id]?.color }); };
let rango = null; // lo elegido en "Marcar varios", para no perderlo al redibujar

/* ---------- Textos ---------- */
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const diaMes = (f) => `${Number(f.slice(8))} de ${MESES[Number(f.slice(5, 7)) - 1]}`;
const fechaLarga = (f) => `${diaMes(f)} de ${f.slice(0, 4)}`;
const miles = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
const plural = (n, uno, varios) => `${miles(n)} ${n === 1 ? uno : varios}`;
const nombreDe = (t, tomo) => (tomo === null ? t.titulo : `${t.titulo}, tomo ${tomo}`);

/* ---------- Piezas ---------- */
const ESTRELLA = 'M10 1.2 L12.7 7 L19 7.8 L14.4 12.1 L15.6 18.4 L10 15.3 L4.4 18.4 L5.6 12.1 L1 7.8 L7.3 7 Z';
const CINCO = `<svg aria-hidden="true" viewBox="0 0 100 20">${[0, 20, 40, 60, 80].map((x) => `<path transform="translate(${x} 0)" d="${ESTRELLA}"/>`).join('')}</svg>`;
function puntaje(t, conLectores = false) {
  if (t.puntaje === null) return '<span class="puntaje sin">Sin puntaje</span>';
  const n = t.puntaje.toFixed(1).replace('.', ',');
  const quien = conLectores ? `<span class="lectores">(${plural(t.lectores, 'lector', 'lectores')}, ${esReal(t) ? esc(t.votosDe ?? t.fuente) : 'dato de ejemplo'})</span>` : '';
  return `<span class="puntaje"><span class="estrellas" role="img" aria-label="${n} de 5 estrellas">${CINCO}<span style="width:${t.puntaje * 20}%">${CINCO}</span></span><span aria-hidden="true">${n}</span>${quien}</span>`;
}

const buscarAutorEn = (nombre, clave) => `#/buscar/${encodeURIComponent(nombre)}/autor${clave ? `-${clave}` : ''}`;
// El nombre del autor lleva al buscador con sus libros. Los autores de ejemplo no existen.
const autorDe = (t) => (esReal(t) && t.autor !== 'Autor desconocido' ? `<a href="${esc(buscarAutorEn(t.autor, t.autorId))}">${esc(t.autor)}</a>` : esc(t.autor));
// Lo que se abre al mantener apretada una portada.
const mantener = (t, tomo = null) => `data-mantener="${esc(claveDe(t.id, tomo))}"`;
const enlaceDe = (t) => `#/${t.tipo === 'manga' ? 'serie' : 'libro'}/${t.id}`;
const ancho = () => window.innerWidth;
const columnas = (pc) => (ancho() < 600 ? 3 : ancho() < 800 ? 4 : ancho() < 1100 ? 4 : pc);

function repisas(piezas, cols) {
  let html = '';
  for (let i = 0; i < piezas.length; i += cols) {
    html += `<div class="repisa" role="list" style="grid-template-columns:repeat(${cols},minmax(0,1fr))">${piezas.slice(i, i + cols).join('')}</div>`;
  }
  return html;
}
const deslizable = (piezas, px) => `<div class="deslizable"><div class="repisa" role="list" style="grid-template-columns:repeat(${piezas.length},${px}px)">${piezas.join('')}</div></div>`;

function ejemplar(t, tomo, pie, { conTitulo = true } = {}) {
  const titulo = conTitulo ? `<a class="titulo" href="${enlaceDe(t)}">${esc(t.titulo)}${tomo ? `, ${tomo}` : ''}</a>` : '';
  const oculto = conTitulo ? 'tabindex="-1" aria-hidden="true"' : '';
  return `<div class="ejemplar" role="listitem"><a class="tapa" href="${enlaceDe(t)}" ${mantener(t, tomo)} ${oculto}>${portada(t, tomo, { decorativa: conTitulo })}</a><div class="pie">${titulo}${pie}</div></div>`;
}
const LUPA = '<svg aria-hidden="true" viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M16.5 16.5 L21 21"/></svg>';
const volver = '<button class="volver" type="button" data-accion="volver" aria-label="Volver"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M15 5 L8 12 L15 19"/></svg></button>';

/* ---------- Pantallas ---------- */
function verInicio() {
  const filas = ['leyendo', 'porleer'].map((estado) => {
    const lista = listarSeccion(biblioteca, catalogo, estado);
    if (!lista.length) return '';
    const px = ancho() < 800 ? (estado === 'leyendo' ? 150 : 122) : (estado === 'leyendo' ? 200 : 162);
    return `<section class="seccion"><div class="rotulo"><h2>${nombreEstado(estado)}</h2><span>${lista.length}</span></div>${deslizable(lista.map((x) => ejemplar(x.titulo, x.tomo, `<small>${autorDe(x.titulo)}</small>`)), px)}</section>`;
  }).join('');
  if (filas) return `<h1 class="solo-lector">Inicio</h1>${filas}<div class="al-pie"></div>`;
  const hay = Object.keys(biblioteca.lecturas).length > 0;
  return `<div class="vacio"><h1>${hay ? 'No estás leyendo nada' : 'Tu repisa está vacía'}</h1>
    <p>${hay ? 'Marca un libro o un tomo como Leyendo y aparecerá aquí.' : 'Busca un libro y guárdalo. También puedes cargar lecturas de ejemplo para ver la app con contenido.'}</p>
    <div class="acciones"><a class="boton principal" href="#/buscar">Buscar un libro</a>${hay ? '' : '<button class="boton" type="button" data-accion="muestra">Cargar lecturas de ejemplo</button>'}</div></div>`;
}

function pieExplorar(t) {
  let donde = '';
  if (t.tipo === 'manga') {
    const n = Object.values(resumenSerie(biblioteca, t)).reduce((a, b) => a + b, 0);
    donde = n ? `${n} de ${t.tomos} guardados` : plural(t.tomos, 'tomo', 'tomos');
  } else {
    const l = biblioteca.lecturas[t.id];
    donde = l ? nombreEstado(l.estado) : '';
  }
  return `${puntaje(t)}<small>${donde || esc(t.autor)}</small>`;
}
function verExplorar() {
  const grupo = (nombre, tipo) => {
    const lista = TITULOS.filter((t) => t.tipo === tipo);
    return `<section class="seccion"><div class="rotulo"><h2>${nombre}</h2><span>${lista.length}</span></div>${repisas(lista.map((t) => ejemplar(t, null, pieExplorar(t))), columnas(6))}</section>`;
  };
  return `<h1 class="titulo-pantalla">Explorar</h1><a class="campo-buscar" href="#/buscar">${LUPA}Buscar por título o autor</a><p class="nota" style="padding:0 var(--margen)">Los títulos de abajo son ficticios, para probar la app. Las novedades y populares reales llegan en una próxima etapa.</p>${grupo('Libros', 'libro')}${grupo('Mangas', 'manga')}<div class="al-pie"></div>`;
}

const VACIOS = {
  leyendo: ['No tienes lecturas en curso', 'Cuando marques un libro o un tomo como Leyendo, aparecerá aquí.'],
  porleer: ['No tienes nada pendiente', 'Guarda aquí lo que quieras leer después.'],
  leido: ['Todavía no marcas lecturas terminadas', 'Al marcar algo como Leído se guarda con la fecha de hoy.'],
  abandonado: ['No has abandonado nada', 'Si dejas una lectura a medias, márcala como Abandonado.'],
};
function verBiblioteca(estado) {
  const t = totales(biblioteca);
  const botones = ESTADOS.map((e) => `<a href="#/biblioteca/${e.id}" data-foco="sec-${e.id}" ${e.id === estado ? 'aria-current="page"' : ''}><b>${miles(t[e.id])}</b><span>${e.seccion}</span></a>`).join('');
  const todas = listarSeccion(biblioteca, catalogo, estado, orden);
  const lista = filtroCompra ? todas.filter((x) => x.lectura.compra === filtroCompra) : todas;
  const filtro = [['', 'Todos'], ['comprado', 'Comprados'], ['porcomprar', 'Por comprar']].map(([id, nombre]) => `<button type="button" data-accion="filtro-compra" data-compra="${id}" data-foco="filtro-${id}" aria-pressed="${filtroCompra === id}">${nombre} <span>${miles(id ? todas.filter((x) => x.lectura.compra === id).length : todas.length)}</span></button>`).join('');
  let cuerpo;
  if (todas.length && !lista.length) {
    cuerpo = `<div class="vacio"><h2>${filtroCompra === 'comprado' ? 'No hay comprados en esta sección' : 'No hay nada por comprar en esta sección'}</h2><p>Mantén apretada una portada, o abre su ficha, para indicar si lo compraste o está por comprar.</p><button class="boton" type="button" data-accion="filtro-compra" data-compra="">Ver todos</button></div>`;
  } else if (!lista.length) {
    cuerpo = `<div class="vacio"><h2>${VACIOS[estado][0]}</h2><p>${VACIOS[estado][1]}</p><a class="boton" href="#/buscar">Buscar un libro</a></div>`;
  } else {
    const grupos = new Map();
    for (const x of lista) {
      const g = orden === 'autor' ? x.titulo.autor : estado === 'leido' && orden === 'fecha' ? (x.lectura.fecha?.slice(0, 4) ?? 'Sin fecha') : '';
      if (!grupos.has(g)) grupos.set(g, []);
      grupos.get(g).push(x);
    }
    const conTitulo = ancho() >= 800;
    const nombres = [...grupos.keys()];
    const primero = nombres[0] ? `<h2>${esc(nombres[0])}</h2>` : `<span>${orden === 'titulo' ? 'Por título' : 'Más recientes'}</span>`;
    cuerpo = `<div class="orden">${primero}<label>Ordenar por <select class="campo" id="orden" data-foco="orden">${[['fecha', 'fecha'], ['titulo', 'título'], ['autor', 'autor']].map(([id, n]) => `<option value="${id}" ${orden === id ? 'selected' : ''}>${n}</option>`).join('')}</select></label></div>`
      + nombres.map((g, i) => `<div class="grupo">${i ? `<h2 class="anio">${esc(g)}</h2>` : ''}${repisas(grupos.get(g).map((x) => ejemplar(x.titulo, x.tomo, puntaje(x.titulo) + (estado === 'leido' ? `<small>${x.lectura.fecha ? diaMes(x.lectura.fecha) : 'Sin fecha'}</small>` : '') + (x.lectura.compra ? `<small>${nombreCompra(x.lectura.compra)}</small>` : ''), { conTitulo })), columnas(5))}</div>`).join('');
  }
  return `<h1 class="titulo-pantalla">Mi biblioteca</h1><nav class="secciones" aria-label="Secciones">${botones}</nav>${todas.length ? `<div class="filtro-compra" role="group" aria-label="Filtrar por compra">${filtro}</div>` : ''}${cuerpo}
    <div class="al-pie"><p class="nota">Cada libro y cada tomo de manga suma 1. El puntaje es el promedio de los lectores de Apple Books o, si tiene pocos votos ahí, de Open Library; en los mangas, es el de la serie. En los títulos de ejemplo es ficticio.</p><a class="boton-texto" href="#/respaldo">Exportar o importar respaldo</a></div>`;
}

const botonesEstado = (clave, actual) => `<div class="estados" role="group" aria-label="Estado">${ESTADOS.map((e) => `<button type="button" data-accion="estado" data-clave="${esc(clave)}" data-estado="${e.id}" data-foco="est-${e.id}" aria-pressed="${actual === e.id}">${e.uno}</button>`).join('')}</div>`;
const botonesCompra = (clave, actual) => `<div class="compra" role="group" aria-label="Compra">${COMPRAS.map((c) => `<button type="button" data-accion="compra" data-clave="${esc(clave)}" data-compra="${c.id}" data-foco="com-${c.id}" aria-pressed="${actual === c.id}">${c.nombre}</button>`).join('')}</div>`;

function bajoEstado(clave, l) {
  if (!l) return '<p class="nota">Al marcarlo como leído se guarda la fecha de hoy. Puedes cambiarla.</p>';
  const fecha = l.estado === 'leido'
    ? `<span>${l.fecha ? `Terminado el ${fechaLarga(l.fecha)}` : 'Terminado, sin fecha'}</span><button class="boton-texto" type="button" data-accion="fecha" data-clave="${esc(clave)}" data-foco="fecha">Cambiar fecha</button>` : '';
  return `${fecha}<button class="boton-texto" type="button" data-accion="quitar" data-clave="${esc(clave)}" data-foco="quitar">Quitar de mi biblioteca</button>`;
}

const enParrafos = (s) => s.split('\n\n').map((p) => `<p>${esc(p)}</p>`).join('');
const aparte = 'target="_blank" rel="noopener noreferrer"';
// Lugar del libro en su saga: los de antes y los de después, en orden.
function bloqueSaga(t) {
  const s = sagas.get(t.id);
  if (!s) return '';
  const fila = (x) => {
    const estado = x.id && biblioteca.lecturas[x.id]?.estado;
    return `<li><span class="numero-saga">${x.numero === null ? '' : String(x.numero).replace('.', ',')}</span><span><a href="${esc(x.id ? `#/libro/${x.id}` : `#/buscar/${encodeURIComponent(`${x.titulo} ${t.autor}`)}`)}">${esc(x.titulo)}</a>${estado ? ` <small>${nombreEstado(estado)}</small>` : ''}</span></li>`;
  };
  const grupo = (titulo, libros, vacio) => `<h3>${titulo}</h3>${libros.length ? `<ol>${libros.map(fila).join('')}</ol>` : `<p class="nota">${vacio}</p>`}`;
  return `<section class="saga" aria-label="Orden de lectura"><p><b>${s.porNumero ? `Libro ${String(s.numero).replace('.', ',')} de la saga` : 'Parte de la saga'} ${esc(s.nombre)}</b></p>
    ${grupo('Antes de este', s.antes, 'Ninguno: la saga empieza aquí.')}${grupo('Después de este', s.despues, 'Ninguno registrado.')}
    <p class="nota">${s.porNumero ? 'Orden' : 'Orden por fecha de publicación,'} según <a href="https://www.wikidata.org/wiki/${s.wikidata}" ${aparte}>Wikidata</a>. Puede faltar algún título.</p></section>`;
}
const sagaLista = (id) => { if (detalles.get(id)?.estado === 'listo' && !sagas.has(id)) cargarSaga(detalles.get(id).t); };
async function cargarSaga(t) {
  sagas.set(t.id, undefined);
  try {
    const s = await sagaDe(t);
    sagas.set(t.id, s);
    if (s && ruta().pantalla === 'libro' && ruta().dato === t.id) dibujar();
  } catch (e) { console.warn(e); } // se vuelve a intentar al abrir la app de nuevo
}
function sinopsisReal(t, d) {
  const verOriginal = d?.verOriginal && d.original;
  const texto = verOriginal ? d.original : t.sinopsis || d?.original;
  const notas = [];
  if (d?.estado === 'falla' && texto) notas.push('La fuente no responde ahora, así que pueden faltar datos. <button class="boton-texto" type="button" data-accion="reintentar-ficha" data-foco="reintentar">Reintentar</button>');
  if (d?.estado === 'traduciendo') notas.push('Traduciendo al español…');
  else if (t.traducida && texto) {
    notas.push(verOriginal ? 'Texto original.' : `Traducido automáticamente con MyMemory.${d?.original?.length > MAXIMO_TRADUCIR ? ' Son los primeros párrafos.' : ''}`);
    if (d?.original) notas.push(`<button class="boton-texto" type="button" data-accion="original" data-foco="original">${verOriginal ? 'Ver traducción' : 'Ver texto original'}</button>`);
  } else if (d?.sinTraducir) notas.push('No se pudo traducir por ahora. Este es el texto original.');
  let cuerpo;
  if (texto) cuerpo = `<div class="sinopsis"${t.traducida && !verOriginal ? '' : d?.idioma && d.idioma !== 'es' ? ` lang="${d.idioma}"` : ''}>${enParrafos(texto)}</div>`;
  else if (d?.estado === 'cargando') cuerpo = '<p class="nota" role="status">Cargando la sinopsis…</p>';
  else if (d?.estado === 'falla') cuerpo = `<p class="nota">${deApple(t) ? 'Apple Books' : 'Open Library'} no responde ahora, así que faltan datos. Puedes guardar el libro igual.</p><button class="boton-texto" type="button" data-accion="reintentar-ficha" data-foco="reintentar">Reintentar</button>`;
  else cuerpo = '<p class="nota">No encontramos una sinopsis de este libro.</p>';
  const creditoApple = texto && t.enlace ? `<p class="nota">Texto de la editorial. <a href="${esc(t.enlace)}" ${aparte}>Ver en Apple Books</a></p>` : '';
  return `<h2>${creditoApple ? 'Contraportada' : 'Sinopsis'}</h2>${cuerpo}${notas.length ? `<p class="nota">${notas.join(' ')}</p>` : ''}${creditoApple}${bloqueSaga(t)}${deApple(t) ? `<p class="nota">No encontramos este libro en Open Library. Los datos son de <a href="${esc(t.enlace ?? 'https://books.apple.com/cl')}" ${aparte}>Apple Books</a>, que no informa las páginas.</p>` : `<p class="nota">${t.votosDe && t.enlace ? 'Portada y puntaje de Apple Books. ' : t.votosDe ? 'Puntaje de Apple Books. ' : ''}${t.votosDe ? 'Otros datos' : 'Fuente de los datos, la portada y el puntaje'}: <a href="${esc(enlaceOL(t.id))}" ${aparte}>Open Library</a></p>`}`;
}

function verLibro(t) {
  const l = biblioteca.lecturas[t.id];
  const real = esReal(t);
  const d = detalles.get(t.id) ?? (real ? { estado: 'cargando' } : null); // al abrir, aún no se ha pedido
  const otros = real ? d?.otros ?? [] : TITULOS.filter((x) => x.autor === t.autor && x.id !== t.id);
  const falta = d?.estado === 'cargando' ? 'Cargando…' : 'Sin información';
  const datos = [['Páginas', t.paginas ?? falta], ['Publicación', t.anio ?? falta], ['Editorial', t.editorial ?? falta], ['Géneros', t.generos.join(', ') || falta]];
  if (t.original) datos.unshift(['Título original', t.original]);
  return `<article class="ficha"><div class="libro-arriba"><div class="libro-tapa" data-fondo="${esc(t.id)}" style="background:${fondoDe(t)}">${volver}<div class="sostiene">${portada(t, null, { decorativa: true, grande: true })}</div></div>
    <div class="libro-cuerpo"><h1>${esc(t.titulo)}</h1><p class="autor">${autorDe(t)}</p>${puntaje(t, true)}
    ${botonesEstado(t.id, l?.estado)}<div class="bajo-estado">${bajoEstado(t.id, l)}</div>${botonesCompra(t.id, l?.compra)}
    ${real ? sinopsisReal(t, d) : `<h2>Contraportada</h2><p class="sinopsis">${esc(t.sinopsis)}</p><p class="nota">Título ficticio, de ejemplo.</p>`}
    <h2>Datos del libro</h2><dl class="datos">${datos.map(([a, b]) => `<dt>${a}</dt><dd>${esc(b)}</dd>`).join('')}</dl>${real && d?.estado === 'listo' ? '<button class="boton-texto" type="button" data-accion="actualizar-ficha" data-foco="actualizar">Actualizar datos</button>' : ''}</div></div>
    ${otros.length ? `<section class="seccion"><div class="rotulo"><h2>Más de ${esc(t.autor)}</h2></div>${deslizable(otros.map((o) => ejemplar(o, null, puntaje(o))), ancho() < 800 ? 122 : 162)}</section>` : ''}<div class="al-pie"></div></article>`;
}

// Un toque en el botón avanza al estado siguiente. Desde Leído o Abandonado se elige en la ventana.
const SIGUIENTE = { '': 'porleer', porleer: 'leyendo', leyendo: 'leido' };
function verSerie(t) {
  const r = resumenSerie(biblioteca, t);
  if (rango?.id !== t.id) rango = { id: t.id, desde: 1, hasta: t.tomos, fecha: hoy() };
  const tomos = Array.from({ length: t.tomos }, (_, i) => {
    const n = i + 1;
    const estado = biblioteca.lecturas[claveDe(t.id, n)]?.estado ?? '';
    const sig = SIGUIENTE[estado];
    const que = estado ? `${nombreEstado(estado)}. ${sig ? `Cambiar a ${nombreEstado(sig)}` : 'Cambiar estado'}` : 'Guardar en Por leer';
    return `<div class="ejemplar" role="listitem"><button class="tapa" type="button" ${mantener(t, n)} data-accion="tomo" data-n="${n}" data-foco="tapa-${n}" aria-label="Opciones del tomo ${n}">${portada(t, n, { decorativa: true })}</button>
      <div class="pie"><span class="numero">Tomo ${n}</span><button class="tomo-estado" type="button" data-accion="avanzar" data-n="${n}" data-estado="${estado}" data-foco="tomo-${n}" aria-label="Tomo ${n}: ${que}">${nombreEstado(estado)}</button></div></div>`;
  });
  const pc = ancho() >= 800; // en computador la sinopsis va junto a la portada
  const sinopsis = `<div class="serie-sinopsis"><h2>Sinopsis</h2><div class="sinopsis">${enParrafos(t.sinopsis ?? 'Sin sinopsis.')}</div><p class="nota">${esReal(t) ? `${t.traducida ? 'Traducido automáticamente. ' : ''}Fuente: ${esc(t.fuente)}.` : 'Serie ficticia, de ejemplo.'} ${esc(t.generos.join(', '))}.</p></div>`;
  const opciones = (v) => Array.from({ length: t.tomos }, (_, i) => `<option ${i + 1 === v ? 'selected' : ''}>${i + 1}</option>`).join('');
  return `<article class="ficha"><div class="serie-tapa" data-fondo="${esc(t.id)}" style="background:${fondoDe(t)}">${volver}<div class="serie-fila">${portada(t, null, { decorativa: true })}<div><h1>${esc(t.titulo)}</h1><p>${autorDe(t)}</p><p>Manga, ${plural(t.tomos, 'tomo', 'tomos')}</p>${puntaje(t, true)}${pc ? sinopsis : ''}</div></div></div>
    ${pc ? '' : sinopsis}
    <div class="tomos-rotulo"><h2>Tomos</h2><span>${r.leido} de ${t.tomos} leídos</span><p class="nota">Toca el botón para pasar al estado siguiente. Toca la portada para elegir otro, cambiar la fecha o quitar el tomo.</p></div>
    ${repisas(tomos, columnas(6))}
    <div class="varios"><h2>Marcar varios como leídos</h2><form data-accion-form="rango">
      <label>Del <select class="campo" name="desde">${opciones(rango.desde)}</select></label><label>al <select class="campo" name="hasta">${opciones(rango.hasta)}</select></label>
      <label class="termino">Terminados el <input class="campo" type="date" name="fecha" max="${hoy()}" value="${rango.fecha}"></label>
      <button class="boton principal" data-foco="rango">Marcar ${Math.abs(rango.hasta - rango.desde) + 1}</button>
      <p class="nota">Los que ya estaban leídos conservan su fecha. Si borras la fecha, quedan sin fecha.</p></form></div></article>`;
}

const verEstadisticas = () => `<h1 class="titulo-pantalla">Estadísticas</h1><div class="vacio" style="padding-top:8px"><h2>Aún no están listas</h2><p>La meta anual y los gráficos llegan en una próxima etapa. Lo que registres ahora se contará ahí.</p><a class="boton" href="#/biblioteca">Ver mi biblioteca</a></div>`;

function verRespaldo() {
  const n = Object.keys(biblioteca.lecturas).length;
  return `<h1 class="titulo-pantalla">Respaldo</h1>
    <section class="bloque" style="padding-top:4px"><h2>Exportar</h2><p>Tu biblioteca se guarda solo en este navegador. Si borras sus datos, se pierde. Descarga un archivo para recuperarla o llevarla a otro equipo.</p><button class="boton principal" type="button" data-accion="exportar" data-foco="exportar">Exportar ${plural(n, 'lectura', 'lecturas')}</button></section>
    <section class="bloque"><h2>Importar</h2><p>Elige un respaldo de Elobook. Reemplaza lo que tienes ahora, y antes te pide confirmar.</p><button class="boton" type="button" data-accion="importar" data-foco="importar">Elegir archivo</button><input type="file" id="archivo" accept=".json,application/json" hidden></section>
    <section class="bloque"><h2>Empezar de nuevo</h2><p>Carga lecturas de ejemplo o deja la biblioteca vacía.</p><div class="acciones"><button class="boton" type="button" data-accion="muestra" data-foco="muestra">Cargar lecturas de ejemplo</button>${n ? '<button class="boton" type="button" data-accion="vaciar" data-foco="vaciar">Vaciar biblioteca</button>' : ''}</div></section>`;
}

/* ---------- Navegación ---------- */
function ruta() {
  const [pantalla = '', dato = '', extra = ''] = location.hash.replace(/^#\/?/, '').split('/').map((x) => { try { return decodeURIComponent(x); } catch { return ''; } });
  return { pantalla: pantalla || 'inicio', dato, extra };
}

function dibujar({ nueva = false, regreso = false } = {}) {
  const { pantalla, dato, extra } = ruta();
  const t = catalogo.get(dato);
  const cursor = document.activeElement?.id === 'q' ? document.activeElement.selectionStart : null;
  const foco = nueva ? null : document.activeElement?.dataset?.foco;
  const corrida = nueva ? [] : [...principal.querySelectorAll('.deslizable')].map((x) => x.scrollLeft);
  let menu = pantalla;
  let titulo = '';
  let html;
  if (pantalla === 'explorar') { html = verExplorar(); titulo = 'Explorar'; }
  else if (pantalla === 'biblioteca') {
    html = verBiblioteca(ESTADOS.some((e) => e.id === dato) ? dato : 'leyendo'); titulo = 'Mi biblioteca';
  } else if (pantalla === 'libro' && t?.tipo === 'libro') { html = verLibro(t); titulo = t.titulo; menu = 'biblioteca'; }
  else if (pantalla === 'serie' && t?.tipo === 'manga') { html = verSerie(t); titulo = t.titulo; menu = 'biblioteca'; }
  else if (pantalla === 'libro' && esFichaDeLibro(dato)) { html = verCargando(detalles.get(dato)?.estado); titulo = 'Libro'; }
  else if (pantalla === 'buscar') { if (nueva) prepararBusqueda(dato, extra, regreso); html = verBuscar(); titulo = dato ? `Buscar ${dato}` : 'Buscar'; menu = 'explorar'; }
  else if (pantalla === 'obra') { html = verCargando(); titulo = extra; menu = 'explorar'; }
  else if (pantalla === 'autor') { location.replace(buscarAutorEn(extra, dato)); return; } // enlaces antiguos
  else if (pantalla === 'estadisticas') { html = verEstadisticas(); titulo = 'Estadísticas'; }
  else if (pantalla === 'respaldo') { html = verRespaldo(); titulo = 'Respaldo'; }
  else if (pantalla === 'inicio') html = verInicio();
  else { html = '<div class="vacio"><h1>No encontramos esta página</h1><p>El enlace puede estar incompleto.</p><a class="boton" href="#/">Ir a Inicio</a></div>'; titulo = 'No encontrada'; }

  principal.innerHTML = html;
  document.title = titulo ? `${titulo} | Elobook` : 'Elobook';
  document.body.dataset.pantalla = pantalla;
  for (const a of document.querySelectorAll('.cabecera [data-ruta]')) {
    if (a.dataset.ruta === menu) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  }
  principal.querySelectorAll('.deslizable').forEach((x, i) => { if (corrida[i]) x.scrollLeft = corrida[i]; });
  if (foco) principal.querySelector(`[data-foco="${foco}"]`)?.focus({ preventScroll: true });
  if (pantalla === 'buscar') { pintarBusqueda(); if (cursor !== null) $('#q').setSelectionRange(cursor, cursor); }
  if (t && esReal(t)) colorear(t);
  if (pantalla === 'libro' && esFichaDeLibro(dato) && !detalles.has(dato)) cargarFicha(dato);
  if (pantalla === 'libro' && esFichaDeLibro(dato)) sagaLista(dato);
  if (pantalla === 'obra' && nueva) abrirObra(dato, extra);
}

/* ---------- Color de las portadas ---------- */
async function colorear(t) {
  if (t.color || !t.portada || !t.portada.startsWith('https:')) return;
  const color = await recordar(`color:${t.portada}`, 365, () => colorDePortada(t.portada)).catch(() => null);
  if (!color) return;
  for (const x of [vistos.get(t.id), detalles.get(t.id)?.t, t]) if (x) x.color = color;
  for (const x of document.querySelectorAll(`[data-fondo="${t.id}"]`)) x.style.background = fondoDe(t);
  const f = biblioteca.fichas[t.id];
  if (f && !f.color) actualizarFicha({ ...f, color });
}
// Mejora los datos ya guardados de un título, sin aviso ni cambio de estado.
async function actualizarFicha(t) {
  const f = revisarFicha(t);
  if (!f || !biblioteca.fichas[f.id] || JSON.stringify(f) === JSON.stringify(biblioteca.fichas[f.id])) return;
  try { ({ biblioteca } = await almacen.aplicar({}, { [f.id]: f })); } catch (e) { console.warn(e); }
}
// Una portada que no carga se cambia por la dibujada.
document.addEventListener('error', (e) => {
  const img = e.target;
  const t = img.matches?.('img.portada') && (catalogo.get(img.dataset.id) ?? (img.dataset.titulo && { id: '', titulo: img.dataset.titulo, autor: img.dataset.autor }));
  if (t) img.outerHTML = portada({ ...t, portada: null }, img.dataset.tomo ? Number(img.dataset.tomo) : null, { decorativa: !img.alt });
}, true);

/* ---------- Ficha de un libro real ---------- */
const MAXIMO_TRADUCIR = 1800; // la cuota gratuita es de 5.000 caracteres diarios
const verCargando = (estado) => (estado === 'falla' || estado === 'nada'
  ? `<div class="vacio">${volver}<h1>No pudimos abrir este libro</h1><p>${estado === 'nada' ? 'Open Library no tiene esta ficha.' : 'Open Library no responde ahora. Prueba de nuevo en unos minutos.'}</p><div class="acciones">${estado === 'nada' ? '' : '<button class="boton principal" type="button" data-accion="reintentar-ficha">Reintentar</button>'}<a class="boton" href="#/buscar">Buscar otro</a></div></div>`
  : `<div class="vacio">${volver}<p role="status">Abriendo la ficha…</p></div>`);

async function cargarFicha(id) {
  const guardada = biblioteca.fichas[id];
  const d = { estado: 'cargando', t: guardada ?? vistos.get(id) };
  detalles.set(id, d);
  // Una ficha completa queda descargada: se abre al instante y sin conexión.
  const lista = await leerCache(`ficha2:${id}`);
  if (lista?.t) {
    Object.assign(d, lista, { estado: 'listo' });
    ver(d.otros ?? []);
    if (ruta().pantalla === 'libro' && ruta().dato === id) dibujar();
    await actualizarFicha(d.t);
    return;
  }
  const mostrar = () => { if (ruta().pantalla === 'libro' && ruta().dato === id) dibujar(); };
  if (id.startsWith('ap-')) {
    try {
      const base = await libroApple(id);
      if (!base) { d.estado = d.t ? 'falla' : 'nada'; mostrar(); return; }
      const { idioma, ...t } = base;
      const { puntaje: estrellas, lectores, votosDe } = d.t ?? {};
      d.t = { ...t, ...(votosDe ? { puntaje: estrellas, lectores, votosDe } : {}), color: d.t?.portada === t.portada ? d.t?.color ?? null : null, traducida: false };
      mostrar();
      const c = await fichaApple(t).catch(() => null);
      if (c) d.t = { ...d.t, portada: c.portada ?? d.t.portada, sinopsis: c.texto ?? d.t.sinopsis, enlace: c.enlace ?? d.t.enlace, ...puntajeDe(c) };
      d.idioma = idioma;
      d.estado = 'listo';
      mostrar();
      await actualizarFicha(d.t);
      await guardarCache(`ficha2:${id}`, { t: d.t, idioma }, c ? null : 1);
    } catch (e) { console.warn(e); d.estado = 'falla'; mostrar(); }
    return;
  }
  // La contraportada en español llega primero: se muestra mientras responde Open Library.
  let fallo = false;
  const pedir = (t) => fichaApple(t).catch((e) => { console.warn(e); fallo = true; return null; });
  const conApple = (t, c) => ({ ...t, portada: c.portada ?? t.portada, ...puntajeDe(c) });
  const pronto = d.t ? pedir(d.t).then((c) => {
    if (c && d.estado === 'cargando') { d.t = { ...conApple(d.t, c), ...(c.texto ? { sinopsis: c.texto, enlace: c.enlace, traducida: false } : {}) }; mostrar(); }
    return c;
  }) : Promise.resolve(null);
  let x;
  try { x = await detalleDe(id, vistos.get(id)); } catch (e) { console.warn(e); d.estado = 'falla'; mostrar(); return; }
  if (!x) { d.estado = 'nada'; mostrar(); return; }
  if (x.otraId) { d.estado = 'nada'; if (ruta().dato === id) location.replace(`#/libro/${x.otraId}`); return; }
  let c = await pronto;
  if (!c?.texto && !fallo) c = await pedir(x.libro); // con el título definitivo, si cambió
  if (c) {
    const mas = await votosEEUU(x.libro).catch((e) => { console.warn(e); fallo = true; return { votos: 0, suma: 0 }; });
    x.libro = conApple(x.libro, { ...c, votos: c.votos + mas.votos, suma: c.suma + mas.suma });
    if (c.texto) x.original = '';
  }
  const h = huella(x.original);
  d.original = x.original;
  d.idioma = x.idioma;
  d.t = { ...x.libro, color: d.t?.portada === x.libro.portada ? d.t?.color ?? null : null, sinopsis: c?.texto ?? null, enlace: c?.enlace ?? null, traducida: false, huella: h };
  if (x.original && x.idioma !== 'es') {
    if (guardada?.traducida && guardada.huella === h) Object.assign(d.t, { sinopsis: guardada.sinopsis, traducida: true });
    else {
      d.estado = 'traduciendo';
      d.t.sinopsis = x.original;
      mostrar();
      try { Object.assign(d.t, { sinopsis: await traducir(recortar(x.original, MAXIMO_TRADUCIR), x.idioma), traducida: true }); } catch (e) { console.warn(e); d.sinTraducir = true; }
    }
  } else if (!c?.texto) d.t.sinopsis = x.original || null;
  d.estado = 'listo';
  mostrar();
  await actualizarFicha(d.t);
  // Si algo quedó a medias, se vuelve a intentar al día siguiente.
  let completa = !x.parcial && !d.sinTraducir && !fallo;
  const obras = d.t.autorId ? await obrasDeAutor(d.t.autorId).catch(() => { completa = false; return []; }) : [];
  const deApple = obras.length ? await listaApple(d.t.autor.split(' y ')[0], true).todas : [];
  d.otros = obras.filter((o) => o.id !== id && norm(o.titulo) !== norm(d.t.titulo)).slice(0, 12).map((o) => mejorar(o, deApple));
  ver(d.otros);
  if (d.otros.length) mostrar();
  await guardarCache(`ficha2:${id}`, { t: d.t, original: d.original, idioma: d.idioma, otros: d.otros, sinTraducir: d.sinTraducir }, completa ? null : 1);
}
// Una sugerencia de Wikipedia se convierte en la ficha del libro; si no existe, en una búsqueda.
async function abrirObra(wikidata, titulo) {
  const aqui = location.hash;
  // "ap-…" es un resultado de Apple Books: se prefiere su ficha de Open Library, si existe.
  const apple = /^ap-\d{1,15}$/.test(wikidata) ? vistos.get(wikidata) ?? await libroApple(wikidata).catch(() => null) : null;
  if (apple) ver([apple]);
  const a = { titulo, nota: apple ? `Libro de ${apple.autor}` : '', wikidata: /^Q\d+$/.test(wikidata) ? wikidata : null };
  const l = await libroDeArticulo(a).catch(() => null);
  if (location.hash !== aqui) return;
  if (l) ver([l]);
  location.replace(l || apple ? `#/libro/${(l ?? apple).id}` : `#/buscar/${encodeURIComponent(titulo)}`);
}

/* ---------- Buscador ---------- */
// fase: vacio | sugiriendo | buscando | quizas | listo
const SIN_BUSQUEDA = { texto: '', fase: 'vacio', items: [], autor: null, libre: null, falla: false };
let busqueda = { ...SIN_BUSQUEDA };
let porAutor = false; // el buscador mira solo autores
let tipeo = { texto: '', porAutor: false }; // lo escrito antes de abrir un resultado, para volver a ello
let espera;
const donde = (t) => {
  if (t.tipo !== 'manga') return biblioteca.lecturas[t.id] ? nombreEstado(biblioteca.lecturas[t.id].estado) : '';
  const n = Object.values(resumenSerie(biblioteca, t)).reduce((a, b) => a + b, 0);
  return n ? `${n} de ${t.tomos} guardados` : '';
};
// Lo que la app conoce sin preguntar afuera. Los títulos ficticios solo si están guardados.
function propios() {
  const ids = new Set(Object.keys(biblioteca.lecturas).map((c) => partesDe(c).tituloId));
  for (const t of CATALOGO.values()) if (esReal(t)) ids.add(t.id);
  return [...ids].map((id) => ({ ...catalogo.get(id), otros: CATALOGO.get(id)?.otros })).filter((t) => t.id);
}
function prepararBusqueda(dato, extra, regreso) {
  const autor = extra.match(/^autor(?:-([QO][A-Z]?\d+A?))?$/);
  if (dato) {
    if (!busqueda.consulta) tipeo = { texto: busqueda.texto, porAutor };
    porAutor = Boolean(autor);
    if (autor) { if (busqueda.consulta !== dato || busqueda.ref !== autor[1] || !busqueda.autor || busqueda.falla) buscarPorAutor(dato, autor[1]); return; } if (busqueda.consulta !== dato || busqueda.modo === 'autor' || busqueda.falla) buscarAhora(dato); return; }
  if (!regreso) { busqueda = { ...SIN_BUSQUEDA }; porAutor = false; }
  else if (busqueda.consulta) { porAutor = tipeo.porAutor; escribir(tipeo.texto); }
}

const verBuscar = () => `<div class="buscar"><div class="buscar-arriba"><form role="search" data-accion-form="buscar" action="#">${LUPA.replace('<svg', '<svg class="lupa"')}<label class="solo-lector" for="q">Buscar por título o autor</label><input id="q" data-foco="q" type="search" enterkeyhint="search" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" maxlength="120" placeholder="${porAutor ? 'Nombre del autor' : 'Título o autor'}" value="${esc(busqueda.texto)}"><button class="borrar" type="button" data-accion="borrar-busqueda" aria-label="Borrar búsqueda"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M5 5 L19 19 M19 5 L5 19"/></svg></button></form><div class="modos" role="group" aria-label="Buscar en">${[['', 'Título o autor'], ['autor', 'Solo autor']].map(([m, n]) => `<button type="button" data-accion="modo" data-modo="${m}" data-foco="modo-${m}" aria-pressed="${porAutor === Boolean(m)}">${n}</button>`).join('')}</div><div id="destacado" aria-live="polite"></div></div><div id="lista" class="buscar-lista"></div></div>`;

// Destaca en verde las letras escritas.
function resaltar(titulo, escrito) {
  const p = norm(escrito).split(' ').filter(Boolean);
  return titulo.split(/(\s+)/).map((w) => {
    const n = Math.max(0, ...p.filter((x) => norm(w).startsWith(x)).map((x) => x.length));
    const desde = w.search(/[\p{L}\p{N}]/u);
    return n ? `${esc(w.slice(0, desde))}<mark>${esc(w.slice(desde, desde + n))}</mark>${esc(w.slice(desde + n))}` : esc(w);
  }).join('');
}
const mayuscula = (s) => s && s[0].toUpperCase() + s.slice(1);
// Un resultado es { t } si es un título conocido, o { a } si es una sugerencia de Wikipedia.
function pieza({ t, a, p, cargando }, grande) {
  if (p) return `<a class="${grande ? 'grande' : 'fila'}" href="#/obra/${p.id}/${encodeURIComponent(p.titulo)}">${portada(p, null, { decorativa: true })}<span><b>${esc(p.titulo)}</b><em>${esc(p.autor)}</em>${puntaje(p)}</span></a>`;
  const marcar = busqueda.fase === 'sugiriendo' ? (s) => resaltar(s, busqueda.texto) : esc;
  if (a) {
    const href = a.tipo === 'autor' ? esc(buscarAutorEn(a.titulo, a.clave ?? a.wikidata)) : `#/obra/${a.wikidata ?? '-'}/${encodeURIComponent(a.titulo)}`;
    return `<a class="${grande ? 'grande' : 'fila'}" href="${href}">${grande && cargando ? '<span class="espera" style="flex:none"></span>' : ''}<span><b>${marcar(a.titulo)}</b><em>${esc(mayuscula(a.nota))}</em></span></a>`;
  }
  const estado = donde(t);
  const tipo = t.tipo === 'manga' ? `Serie de manga, ${plural(t.tomos, 'tomo', 'tomos')}` : t.paginas ? `Libro, ${miles(t.paginas)} páginas` : 'Libro';
  return `<a class="${grande ? 'grande' : 'fila'}" href="${enlaceDe(t)}" ${mantener(t)}>${portada(t, null, { decorativa: true })}<span><b>${marcar(t.titulo)}</b><em>${marcar(t.autor)}</em>${grande ? `<em style="margin-top:4px">${tipo}</em>` : ''}${puntaje(t)}${grande && estado ? `<span class="estado-ya">${estado}</span>` : ''}</span>${!grande && estado ? `<span class="estado-ya">${estado}</span>` : ''}</a>`;
}


const CREDITO = `<p class="nota">Libros de <a href="https://openlibrary.org" ${aparte}>Open Library</a>. Sugerencias de <a href="https://es.wikipedia.org" ${aparte}>Wikipedia</a>. Portadas y puntajes de <a href="https://books.apple.com/cl" ${aparte}>Apple Books</a>, si los tiene. Solo títulos con edición en español o inglés.</p>`;
function pintarBusqueda() {
  const [arriba, lista] = [$('#destacado'), $('#lista')];
  if (!arriba) return;
  const b = busqueda;
  const [primero, ...resto] = b.items;
  const caja = $('.buscar-arriba');
  delete caja.dataset.fondo;
  if (primero?.t) { caja.dataset.fondo = primero.t.id; caja.style.background = fondoDe(primero.t); if (esReal(primero.t)) colorear(primero.t); } else caja.style.background = '';
  const filas = resto.map((x) => pieza(x, false)).join('');
  const reintentar = '<button class="boton" type="button" data-accion="reintentar">Reintentar</button>';
  const sinRed = `<p class="nota">Open Library no responde ahora${b.items.length ? '; esto es lo que ya conocemos' : ''}. Prueba de nuevo en unos minutos.</p>${reintentar}`;
  $('.borrar').hidden = !b.texto;
  const manga = [...CATALOGO.values()].some((t) => t.tipo === 'manga' && esReal(t)) ? '' : '<p class="nota">Por ahora solo hay libros. Las series de manga llegan en una próxima etapa.</p>';
  if (b.fase === 'vacio') {
    arriba.innerHTML = '';
    lista.innerHTML = porAutor ? `<p class="nota">Escribe al menos 3 letras del nombre o del apellido.</p>${CREDITO}` : `<p class="nota">Escribe al menos 3 letras del título o del autor. No importa si tiene errores.</p>${manga}${CREDITO}`;
  } else if (b.fase === 'sugiriendo') {
    arriba.innerHTML = primero ? pieza(primero, true) : '';
    lista.innerHTML = `${filas}<a class="boton principal" href="#/buscar/${encodeURIComponent(b.texto.trim())}${porAutor ? '/autor' : ''}">Buscar «${esc(b.texto.trim())}» ${porAutor ? 'como autor' : 'en todo el catálogo'}</a>`;
  } else if (b.fase === 'buscando' || b.fase === 'corrigiendo') {
    arriba.innerHTML = `<p role="status">${b.fase === 'buscando' ? (b.adelanto ? 'Completando la lista…' : `Buscando «${esc(b.texto)}»…`) : `No hay resultados para «${esc(b.texto)}». Buscando títulos parecidos…`}</p>${primero ? `<div style="height:18px"></div>${pieza(primero, true)}` : ''}`;
    lista.innerHTML = filas + (b.adelanto && b.fase === 'buscando' ? `<p class="nota">Resultados de <a href="https://books.apple.com/cl" ${aparte}>Apple Books</a>.</p>` : '');
  } else if (b.modo === 'autor') {
    arriba.innerHTML = primero ? `<div class="con-volver">${history.state?.interna ? volver : ''}<h1>Libros de ${esc(b.autor)}</h1></div>${pieza(primero, true)}` : `<p>${b.falla ? 'No se pudo buscar' : 'No encontramos libros de'} «${esc(b.texto)}».</p>`;
    const otros = (b.otros ?? []).map((a) => pieza({ a: { tipo: 'autor', titulo: a.nombre, nota: a.obra ? `Autor de ${a.obra}` : 'Autor', clave: a.clave } }, false)).join('');
    lista.innerHTML = `${filas}${b.falla ? sinRed : ''}${otros ? `<h2>¿Buscabas a otro autor?</h2>${otros}` : ''}${primero || b.falla ? '' : '<p class="nota">Prueba solo con el apellido.</p>'}${CREDITO}`;
  } else if (b.fase === 'quizas') {
    arriba.innerHTML = `<p>No hay resultados para «${esc(b.texto)}».</p><h1>Quizás quisiste decir</h1>${pieza(primero, true)}`;
    lista.innerHTML = `${filas ? `<h2>Más de ${esc(b.autor)}</h2>${filas}` : ''}<p class="nota">¿No es ninguno? Escribe solo el apellido del autor o una palabra del título.</p>${CREDITO}`;
  } else {
    arriba.innerHTML = primero ? pieza(primero, true) : `<p>${b.falla ? 'No se pudo buscar' : 'No hay resultados para'} «${esc(b.texto)}».</p>`;
    const dudosos = (b.dudosos ?? []).map((x) => pieza(x, false)).join('');
    lista.innerHTML = `${b.tambien ? `<h2>Quizás quisiste decir</h2>${pieza(b.tambien, false)}${filas ? '<h2>Otros resultados</h2>' : ''}` : ''}${filas}${b.falla ? sinRed : ''}${dudosos ? `<h2>Otros resultados</h2>${dudosos}` : ''}${primero || b.falla ? '' : '<p class="nota">Escribe solo el apellido del autor o una palabra del título.</p>'}${manga}${CREDITO}`;
  }
}

// Mientras se escribe: lo propio al instante y, tras una pausa, Wikipedia.
function escribir(texto) {
  clearTimeout(espera);
  const q = texto.trim();
  if (norm(q).length < 3) { busqueda = { ...SIN_BUSQUEDA, texto }; pintarBusqueda(); return; }
  const suyos = () => [...new Map(propios().filter((t) => esReal(t) && t.autor !== 'Autor desconocido' && empiezaCon(q, t.autor)).map((t) => [norm(t.autor), { a: { tipo: 'autor', titulo: t.autor, nota: 'Está en tu biblioteca', clave: t.autorId } }])).values()].slice(0, 3);
  const mios = porAutor ? suyos() : buscarPropios(propios(), q).slice(0, 5).map((t) => ({ t }));
  const antes = busqueda.fase === 'sugiriendo' ? busqueda.items.filter((x) => x.a) : []; // evita parpadeos
  const b = busqueda = { ...SIN_BUSQUEDA, texto, fase: 'sugiriendo', items: [...mios, ...antes].slice(0, 8) };
  pintarBusqueda();
  const vigente = () => busqueda === b;
  espera = setTimeout(async () => {
    const wiki = await sugerencias(q).catch(() => []);
    if (!vigente()) return;
    const ya = new Set(mios.map((x) => norm((x.t ?? x.a).titulo)));
    const ajenos = wiki.filter((a) => porAutor ? a.tipo === 'autor' && !ya.has(norm(a.titulo)) : a.tipo === 'autor' || !ya.has(norm(a.titulo))).slice(0, 7).map((a) => ({ a }));
    b.items = [...mios, ...ajenos];
    const primero = b.items[0];
    if (primero?.a?.tipo === 'obra') primero.cargando = true;
    pintarBusqueda();
    if (!primero?.cargando) return;
    // Si no se sigue escribiendo, trae la portada del primero.
    espera = setTimeout(async () => {
      const l = await libroDeArticulo(primero.a).catch(() => null);
      if (!vigente()) return;
      if (l) { ver([l]); b.items[0] = { t: catalogo.get(l.id) }; } else primero.cargando = false;
      pintarBusqueda();
    }, 500);
  }, 300);
}

// Apple Books responde en menos de un segundo: sus títulos se muestran mientras llega Open Library.
async function mostrarAdelanto(b, texto, soloAutor) {
  b.apple = listaApple(texto, soloAutor);
  const lista = adelanto(await b.apple.chile, texto, soloAutor);
  if (busqueda !== b || b.fase !== 'buscando' || !lista.length) return;
  const ya = new Set(b.items.map((x) => norm(x.t.titulo)));
  b.previos = lista;
  ver(lista);
  b.items = [...b.items, ...lista.filter((p) => !ya.has(norm(p.titulo))).map((p) => ({ p }))];
  b.adelanto = true;
  pintarBusqueda();
}
// Lista definitiva: los libros de Open Library con portada y estrellas de Apple. Los que ya se
// veían conservan su lugar, para que la lista no salte; los demás van después.
async function unir(b, libros) {
  const soloAutor = b.modo === 'autor';
  const todas = await b.apple.todas;
  const mejorados = libros.map((l) => mejorar(l, todas));
  const extras = soloEnApple(todas, mejorados, b.texto, soloAutor);
  const r = new Set();
  for (const p of b.previos ?? []) {
    const extra = extras.find((x) => x.id === p.id || (norm(x.titulo) === norm(p.titulo) && norm(x.autor) === norm(p.autor)));
    const l = extra ?? mejorados.filter((m) => !r.has(m) && mismoLibro({ trackName: p.titulo, artistName: p.autor }, m)).sort((x, y) => y.lectores - x.lectores)[0];
    if (l) r.add(l);
  }
  // Si ya lo tienes guardado desde la otra fuente, se muestra ese, para no guardarlo dos veces.
  const mios = Object.values(biblioteca.fichas).filter((f) => f.tipo === 'libro');
  const guardado = (l) => biblioteca.fichas[l.id] ?? mios.find((f) => f.id.slice(0, 3) !== l.id.slice(0, 3) && mismoLibro({ trackName: l.titulo, artistName: l.autor }, f) === 2) ?? l;
  const ya = new Set();
  return [...r, ...mejorados, ...extras].map(guardado).filter((l) => !ya.has(l.id) && ya.add(l.id));
}
// ref: número del autor en Open Library (OL…A) o en Wikidata (Q…), si ya se eligió uno.
async function buscarPorAutor(texto, ref) {
  clearTimeout(espera);
  const b = busqueda = { ...SIN_BUSQUEDA, modo: 'autor', texto, consulta: texto, ref, fase: 'buscando' };
  pintarBusqueda();
  mostrarAdelanto(b, texto, true);
  try {
    let a = null;
    if (ref) {
      const clave = ref.startsWith('OL') ? ref : await claveDeAutor({ titulo: texto, wikidata: ref });
      if (clave) a = { clave, nombre: texto, otros: [] };
    } else a = await encontrarAutor(texto);
    const mostrar = (obras) => {
      ver(obras);
      Object.assign(b, { autor: a?.nombre ?? texto, otros: a?.otros, fase: 'listo', items: obras.map((l) => ({ t: catalogo.get(l.id) })) });
      if (busqueda === b) pintarBusqueda();
    };
    const primeras = a ? await obrasDeAutor(a.clave) : [];
    mostrar(await unir(b, primeras));
    // Si tiene muchos libros, el resto se agrega al final sin mover lo que ya se ve.
    if (primeras.length >= 15) {
      const ya = new Set(primeras.map((l) => l.id));
      const mas = await obrasDeAutor(a.clave, 100).catch(() => []);
      mostrar(await unir(b, [...primeras, ...mas.filter((l) => !ya.has(l.id) && !primeras.some((x) => norm(x.titulo) === norm(l.titulo)))]));
    }
    return;
  } catch (e) { console.warn(e); b.falla = true; b.autor = texto; }
  b.fase = 'listo';
  if (busqueda === b) pintarBusqueda();
}

async function buscarAhora(texto) {
  clearTimeout(espera);
  const mios = buscarPropios(propios(), texto, { completo: true }).map((t) => ({ t }));
  const b = busqueda = { ...SIN_BUSQUEDA, texto, consulta: texto, fase: 'buscando', items: mios };
  pintarBusqueda();
  mostrarAdelanto(b, texto, false);
  const pintar = () => { if (busqueda === b) pintarBusqueda(); };
  const r = await buscar(texto);
  r.libros = await unir(b, r.libros);
  const ya = new Set(mios.map((x) => x.t.id));
  const nuevos = (libros) => { ver(libros); return libros.filter((l) => !ya.has(l.id)).map((l) => ({ t: catalogo.get(l.id) })); };
  const deApple = r.falla ? b.items.filter((x) => x.p) : []; // si Open Library no responde, quedan estos
  const hallados = nuevos(r.libros);
  b.items = [...mios, ...hallados, ...deApple.filter((x) => !hallados.some((h) => norm(h.t.titulo) === norm(x.p.titulo)))];
  b.falla = r.falla;
  if (b.items.length || b.falla) {
    b.fase = 'listo';
    pintar();
    const otro = !mios.length && !b.falla && await tambien(texto, r.libros);
    if (otro) { ver([otro]); b.tambien = { t: catalogo.get(otro.id) }; pintar(); }
    return;
  }
  b.fase = 'corrigiendo';
  pintar();
  const q = await quizas(texto, r.dudosos).catch(() => null);
  if (q) {
    ver([q.libro, ...q.otros]);
    Object.assign(b, { fase: 'quizas', autor: q.autor, items: [q.libro, ...q.otros].map((l) => ({ t: catalogo.get(l.id) })) });
  } else Object.assign(b, { fase: 'listo', dudosos: nuevos(r.dudosos) });
  pintar();
}
document.addEventListener('input', (e) => { if (e.target.id === 'q') escribir(e.target.value); });

/* ---------- Avisos y ventana ---------- */
let reloj;
function avisar(texto, deshacer = null) {
  clearTimeout(reloj);
  const caja = document.createElement('div');
  const frase = document.createElement('span');
  frase.textContent = texto;
  caja.append(frase);
  if (deshacer) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = 'Deshacer';
    b.onclick = async () => { $('#aviso').replaceChildren(); await deshacer(); };
    caja.append(b);
  }
  $('#aviso').replaceChildren(caja);
  reloj = setTimeout(() => $('#aviso').replaceChildren(), deshacer ? 7000 : 4000);
}
function abrir(html) {
  ventana.innerHTML = html;
  if (!ventana.open) ventana.showModal();
}
function confirmar(titulo, texto, boton, hacer) {
  abrir(`<h2 id="ventana-titulo">${esc(titulo)}</h2><p>${esc(texto)}</p><div class="acciones"><button class="boton principal" type="button" id="si">${esc(boton)}</button><button class="boton" type="button" data-accion="cerrar">Cancelar</button></div>`);
  ventana.querySelector('#si').onclick = () => { ventana.close(); hacer(); };
}

/* ---------- Guardar ---------- */
const FALLA = 'No se pudo guardar. Revisa el espacio o los permisos del navegador.';
// Junto con cada lectura de un título real se guardan sus datos básicos.
function fichasDe(claves) {
  const r = {};
  for (const c of claves) {
    const t = catalogo.get(partesDe(c).tituloId);
    const f = t && esReal(t) && revisarFicha(t);
    if (!f) continue;
    if (f.tipo === 'manga') f.tomos = Math.max(f.tomos, biblioteca.fichas[f.id]?.tomos ?? 1);
    r[f.id] = f;
    vistos.set(f.id, t); // para seguir viéndolo si se quita de la biblioteca
  }
  return r;
}
async function aplicar(cambios, texto, fichas = {}) {
  try {
    const r = await almacen.aplicar(cambios, { ...fichasDe(Object.keys(cambios)), ...fichas });
    biblioteca = r.biblioteca;
    dibujar();
    descargar(Object.keys(cambios));
    if (texto) avisar(texto, () => aplicar(r.inverso, null, r.fichas));
  } catch (e) { console.error(e); avisar(FALLA); }
}
// Lo guardado queda descargado: portada en dos tamaños y ficha completa.
function descargar(claves = []) {
  conservar();
  descargarPortadas(Object.values(biblioteca.fichas));
  for (const id of new Set(claves.map((c) => partesDe(c).tituloId))) if (esFichaDeLibro(id) && biblioteca.fichas[id] && !detalles.has(id)) cargarFicha(id).then(() => sagaLista(id));
}
async function reemplazar(nueva, texto) {
  const antes = biblioteca;
  try {
    await almacen.reemplazar(nueva);
    biblioteca = nueva;
    dibujar();
    descargar();
    if (texto) avisar(texto, () => reemplazar(antes));
  } catch (e) { console.error(e); avisar(FALLA); }
}
function cambiarEstado(clave, estado) {
  const { tituloId, tomo } = partesDe(clave);
  if (biblioteca.lecturas[clave]?.estado === estado) return; // tocar el mismo estado no borra la fecha
  aplicar({ [clave]: crearLectura(estado, { compra: biblioteca.lecturas[clave]?.compra }) }, `${nombreDe(catalogo.get(tituloId), tomo)}: ${nombreEstado(estado)}`);
}

function lecturasDeMuestra() {
  const b = bibliotecaVacia();
  const ahora = new Date();
  let paso = 0;
  for (const [id, tomos, estado, dias] of MUESTRA) {
    for (const n of tomos ?? [null]) {
      const termino = new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate() - (dias ?? 0) + (n ?? 0));
      const l = crearLectura(estado, estado === 'leido' ? { fecha: hoy(termino), ahora } : { ahora });
      b.lecturas[claveDe(id, n)] = { ...l, actualizado: l.actualizado - paso++ };
    }
  }
  return b;
}

function ventanaFecha(clave) {
  const l = biblioteca.lecturas[clave];
  abrir(`<h2 id="ventana-titulo">Fecha de término</h2><form data-accion-form="fecha" data-clave="${esc(clave)}"><label>¿Cuándo lo terminaste?<input class="campo" type="date" name="fecha" max="${hoy()}" value="${l.fecha ?? hoy()}" required></label>
    <div class="acciones"><button class="boton principal">Guardar fecha</button><button class="boton" type="button" data-accion="sin-fecha" data-clave="${esc(clave)}">No la recuerdo</button></div></form>`);
}
function ventanaTomo(t, n) {
  const clave = claveDe(t.id, n);
  const l = biblioteca.lecturas[clave];
  abrir(`<h2 id="ventana-titulo">${esc(t.titulo)}, tomo ${n}</h2>${botonesEstado(clave, l?.estado)}<div class="bajo-estado">${l ? bajoEstado(clave, l) : ''}</div>${botonesCompra(clave, l?.compra)}<button class="boton" style="width:100%;margin-top:10px" type="button" data-accion="cerrar">Cerrar</button>`);
}

function ventanaEstado(clave) {
  const { tituloId, tomo } = partesDe(clave);
  const t = catalogo.get(tituloId);
  if (!t) return;
  if (tomo !== null) { ventanaTomo(t, tomo); return; }
  const l = biblioteca.lecturas[clave];
  const cuerpo = t.tipo === 'manga' ? '<p>Los mangas se guardan por tomo. Ábrela para marcarlos uno a uno o varios a la vez.</p>' : `<p>${esc(t.autor)}</p>${botonesEstado(clave, l?.estado)}<div class="bajo-estado">${l ? bajoEstado(clave, l) : ''}</div>${botonesCompra(clave, l?.compra)}`;
  abrir(`<h2 id="ventana-titulo">${esc(t.titulo)}</h2>${cuerpo}<div class="acciones" style="margin-top:10px"><a class="boton" href="${enlaceDe(t)}" data-accion="cerrar">${t.tipo === 'manga' ? 'Ver tomos' : 'Ver ficha'}</a><button class="boton" type="button" data-accion="cerrar">Cerrar</button></div>`);
}

/* ---------- Mantener apretada una portada ---------- */
let apretada = null;
let recienAbierta = 0;
const soltar = () => { clearTimeout(apretada?.reloj); apretada?.nodo.classList.remove('apretando'); apretada = null; };
const abrirApretada = () => {
  const clave = apretada.nodo.dataset.mantener;
  soltar();
  recienAbierta = Date.now();
  navigator.vibrate?.(15);
  ventanaEstado(clave);
};
document.addEventListener('pointerdown', (e) => {
  soltar();
  recienAbierta = 0;
  const nodo = e.target.closest?.('[data-mantener]');
  if (!nodo || !e.isPrimary || e.button !== 0) return;
  nodo.classList.add('apretando');
  apretada = { nodo, x: e.clientX, y: e.clientY, tactil: e.pointerType !== 'mouse', reloj: setTimeout(abrirApretada, 480) };
});
document.addEventListener('pointermove', (e) => { if (apretada && Math.hypot(e.clientX - apretada.x, e.clientY - apretada.y) > 10) soltar(); });
for (const x of ['pointerup', 'pointercancel', 'dragstart']) document.addEventListener(x, soltar);
document.addEventListener('scroll', soltar, { capture: true, passive: true });
// En celulares, el menú del navegador para enlaces aparecería encima.
document.addEventListener('contextmenu', (e) => {
  if (!e.target.closest?.('[data-mantener]') && !(recienAbierta && Date.now() - recienAbierta < 1500)) return;
  if (apretada && !apretada.tactil) return;
  if (apretada) abrirApretada();
  if (recienAbierta) e.preventDefault();
});
// Al soltar el dedo llega un toque que no debe abrir la ficha ni cerrar la ventana.
document.addEventListener('click', (e) => {
  if (!recienAbierta) return;
  recienAbierta = 0;
  e.preventDefault();
  e.stopImmediatePropagation();
}, true);

/* ---------- Acciones ---------- */
const acciones = {
  'borrar-busqueda'() { escribir(''); const q = $('#q'); q.value = ''; q.focus(); },
  reintentar() { if (busqueda.modo === 'autor') buscarPorAutor(busqueda.texto, busqueda.ref); else buscarAhora(busqueda.texto); },
  modo(b) {
    porAutor = b.dataset.modo === 'autor';
    const texto = $('#q').value;
    for (const x of document.querySelectorAll('.modos button')) x.setAttribute('aria-pressed', x === b);
    $('#q').placeholder = porAutor ? 'Nombre del autor' : 'Título o autor';
    if (busqueda.consulta && texto.trim()) location.hash = `#/buscar/${encodeURIComponent(texto.trim())}${porAutor ? '/autor' : ''}`;
    else { escribir(texto); $('#q').focus(); }
  },
  async 'actualizar-ficha'() {
    const id = ruta().dato;
    const t = catalogo.get(id);
    await Promise.all([`ficha2:${id}`, `saga:${id}`, `ol:detalle:${id}`, `ol:libro:${id}`, ...clavesApple(t)].map(olvidar));
    vistos.delete(id);
    detalles.delete(id);
    sagas.delete(id);
    dibujar();
  },
  'reintentar-ficha'() { detalles.delete(ruta().dato); dibujar(); },
  original() { const d = detalles.get(ruta().dato); d.verOriginal = !d.verOriginal; dibujar(); },
  saltar(_, e) { e.preventDefault(); principal.focus(); },
  volver() { if (history.state?.interna) history.back(); else location.hash = '#/biblioteca'; },
  cerrar() { ventana.close(); },
  estado(b) { ventana.close(); cambiarEstado(b.dataset.clave, b.dataset.estado); },
  'filtro-compra'(b) { filtroCompra = b.dataset.compra; dibujar(); },
  compra(b) {
    ventana.close();
    const { clave, compra } = b.dataset;
    const { tituloId, tomo } = partesDe(clave);
    const antes = biblioteca.lecturas[clave];
    const nueva = cambiarCompra(antes, compra);
    aplicar({ [clave]: nueva }, `${nombreDe(catalogo.get(tituloId), tomo)}: ${nueva.compra ? nombreCompra(nueva.compra) : 'sin dato de compra'}${antes ? '' : '. Guardado en Por leer'}`);
  },
  avanzar(b) {
    const t = catalogo.get(ruta().dato);
    const sig = SIGUIENTE[b.dataset.estado];
    if (sig) cambiarEstado(claveDe(t.id, Number(b.dataset.n)), sig); else ventanaTomo(t, Number(b.dataset.n));
  },
  tomo(b) { ventanaTomo(catalogo.get(ruta().dato), Number(b.dataset.n)); },
  fecha(b) { ventanaFecha(b.dataset.clave); },
  'sin-fecha'(b) { ventana.close(); aplicar({ [b.dataset.clave]: crearLectura('leido', { fecha: null, compra: biblioteca.lecturas[b.dataset.clave]?.compra }) }, 'Quedó sin fecha'); },
  quitar(b) {
    ventana.close();
    const { tituloId, tomo } = partesDe(b.dataset.clave);
    aplicar({ [b.dataset.clave]: null }, `${nombreDe(catalogo.get(tituloId), tomo)}: fuera de tu biblioteca`);
  },
  muestra() {
    const cargar = () => reemplazar(lecturasDeMuestra(), 'Lecturas de ejemplo cargadas');
    const n = Object.keys(biblioteca.lecturas).length;
    if (n) confirmar('¿Cargar las lecturas de ejemplo?', `Reemplazarán ${n === 1 ? 'la lectura que tienes' : `las ${miles(n)} lecturas que tienes`} ahora.`, 'Cargar ejemplo', cargar);
    else cargar();
  },
  vaciar() {
    const n = Object.keys(biblioteca.lecturas).length;
    confirmar('¿Vaciar la biblioteca?', `Se ${n === 1 ? 'borrará 1 lectura' : `borrarán ${miles(n)} lecturas`} de este navegador. Si quieres conservarlas, exporta antes un respaldo.`, 'Vaciar', () => reemplazar(bibliotecaVacia(), 'Biblioteca vacía'));
  },
  exportar() {
    const url = URL.createObjectURL(new Blob([crearRespaldo(biblioteca)], { type: 'application/json' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: `elobook-respaldo-${hoy()}.json` });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  },
  importar() { $('#archivo').click(); },
};

document.addEventListener('click', (e) => {
  if (e.target === ventana) { ventana.close(); return; } // toque fuera de la ventana
  const b = e.target.closest('[data-accion]');
  if (b) acciones[b.dataset.accion](b, e);
});

document.addEventListener('submit', (e) => {
  const f = e.target;
  e.preventDefault();
  if (f.dataset.accionForm === 'buscar') {
    const q = $('#q').value.trim();
    if (!q) return;
    $('#q').blur(); // en el celular, esconde el teclado para ver los resultados
    const destino = `#/buscar/${encodeURIComponent(q)}${porAutor ? '/autor' : ''}`;
    if (location.hash === destino) (porAutor ? buscarPorAutor : buscarAhora)(q); else location.hash = destino;
    return;
  }
  const fecha = f.elements.fecha.value || null;
  if (fecha !== null && (!fechaValida(fecha) || fecha > hoy())) { avisar('La fecha no puede ser futura.'); return; }
  if (f.dataset.accionForm === 'fecha') {
    ventana.close();
    aplicar({ [f.dataset.clave]: crearLectura('leido', { fecha, compra: biblioteca.lecturas[f.dataset.clave]?.compra }) }, fecha ? `Terminado el ${fechaLarga(fecha)}` : 'Quedó sin fecha');
    return;
  }
  const r = cambiosPorRango(biblioteca, catalogo.get(ruta().dato), rango.desde, rango.hasta, { fecha });
  const n = Object.keys(r.cambios).length;
  if (!n) { avisar('Esos tomos ya estaban leídos.'); return; }
  aplicar(r.cambios, `${n === 1 ? '1 tomo marcado como leído' : `${n} tomos marcados como leídos`}${r.yaLeidos ? `. ${r.yaLeidos} ya ${r.yaLeidos === 1 ? 'lo estaba' : 'lo estaban'}` : ''}`);
});

document.addEventListener('change', async (e) => {
  if (e.target.id === 'orden') { orden = e.target.value; dibujar(); return; }
  const f = e.target.form;
  if (f?.dataset.accionForm === 'rango') {
    rango = { ...rango, desde: Number(f.elements.desde.value), hasta: Number(f.elements.hasta.value), fecha: f.elements.fecha.value };
    f.querySelector('button').textContent = `Marcar ${Math.abs(rango.hasta - rango.desde) + 1}`;
  }
  if (e.target.id === 'archivo' && e.target.files[0]) {
    const archivo = e.target.files[0];
    e.target.value = '';
    try {
      const { biblioteca: nueva, omitidas } = leerRespaldo(await archivo.text(), CATALOGO);
      const n = Object.keys(nueva.lecturas).length;
      const actual = Object.keys(biblioteca.lecturas).length;
      const aparte = omitidas ? ` ${omitidas === 1 ? 'Hay otra que no se puede leer y quedará fuera.' : `Otras ${omitidas} no se pueden leer y quedarán fuera.`}` : '';
      confirmar('¿Importar este respaldo?', `Trae ${plural(n, 'lectura', 'lecturas')} y reemplaza tu biblioteca actual, que tiene ${miles(actual)}.${aparte}`, 'Importar', () => reemplazar(nueva, `Respaldo importado: ${plural(n, 'lectura', 'lecturas')}`));
    } catch (error) { avisar(error.message); }
  }
});

/* ---------- Arranque ---------- */
// "interna" indica que se llegó desde otra pantalla de la app, para que Volver no salga de ella.
addEventListener('hashchange', () => {
  if (ventana.open) ventana.close();
  const regreso = history.state?.interna;
  if (!regreso) history.replaceState({ interna: true }, '');
  dibujar({ nueva: true, regreso });
  scrollTo(0, history.state?.alto ?? 0);
  if (location.hash === '#/buscar') $('#q').focus(); else principal.focus({ preventScroll: true });
});
addEventListener('scrollend', () => history.replaceState({ ...history.state, alto: scrollY }, ''));
let anchoPrevio = ancho();
addEventListener('resize', () => { if (ancho() !== anchoPrevio) { anchoPrevio = ancho(); dibujar(); } });

if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
try {
  almacen = crearAlmacen(CATALOGO);
  const r = await almacen.leer();
  biblioteca = r.biblioteca;
  almacen.escuchar((b) => { biblioteca = b; dibujar(); });
  if (r.omitidas) avisar('Parte de lo guardado no se pudo leer. Guardamos una copia en este navegador.');
} catch (e) {
  console.error(e);
  almacen = { aplicar: () => Promise.reject(e), reemplazar: () => Promise.reject(e) };
  avisar('Este navegador no permite guardar datos.');
}
prepararDescargas();
dibujar({ nueva: true });
// Series de manga del repositorio (chat 6). Si el archivo falta o falla, la app sigue igual.
try {
  const r = await fetch('datos/mangas.json', { signal: AbortSignal.timeout(6000) });
  for (const s of (await r.json()).series) {
    const t = revisarFicha(s);
    if (t?.tipo === 'manga') CATALOGO.set(t.id, { ...t, otros: Array.isArray(s.otros) ? s.otros.filter((x) => typeof x === 'string') : [] });
  }
  if (ruta().pantalla === 'serie') dibujar();
} catch (e) { console.warn('Sin catálogo de mangas', e); }
limpiarCache();
// Completa de a poco lo guardado antes de que existieran las descargas.
setTimeout(async () => {
  descargarPortadas(Object.values(biblioteca.fichas));
  let n = 0;
  for (const id of Object.keys(biblioteca.fichas)) {
    if (n >= 5 || !navigator.onLine) break;
    if (!esFichaDeLibro(id) || detalles.has(id) || await leerCache(`ficha2:${id}`)) continue;
    n++;
    await cargarFicha(id);
  }
}, 4000);
