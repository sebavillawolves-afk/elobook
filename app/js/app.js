import { ESTADOS, nombreEstado, claveDe, partesDe, hoy, fechaValida, crearLectura, cambiosPorRango, totales, resumenSerie, listarSeccion, crearRespaldo, leerRespaldo, bibliotecaVacia } from './biblioteca.js';
import { crearAlmacen } from './almacen.js';
import { TITULOS, CATALOGO, MUESTRA } from './catalogo.js';
import { portada, fondoDe, esc } from './portadas.js';

const $ = (s) => document.querySelector(s);
const principal = $('#contenido');
const ventana = $('#ventana');

let almacen;
let biblioteca = bibliotecaVacia();
let orden = 'fecha';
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
  const quien = conLectores ? `<span class="lectores">(${plural(t.lectores, 'lector', 'lectores')}, dato de ejemplo)</span>` : '';
  return `<span class="puntaje"><span class="estrellas" role="img" aria-label="${n} de 5 estrellas">${CINCO}<span style="width:${t.puntaje * 20}%">${CINCO}</span></span><span aria-hidden="true">${n}</span>${quien}</span>`;
}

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
  return `<div class="ejemplar" role="listitem"><a class="tapa" href="${enlaceDe(t)}" ${oculto}>${portada(t, tomo, { decorativa: conTitulo })}</a><div class="pie">${titulo}${pie}</div></div>`;
}
const volver = '<button class="volver" type="button" data-accion="volver" aria-label="Volver"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M15 5 L8 12 L15 19"/></svg></button>';

/* ---------- Pantallas ---------- */
function verInicio() {
  const filas = ['leyendo', 'porleer'].map((estado) => {
    const lista = listarSeccion(biblioteca, CATALOGO, estado);
    if (!lista.length) return '';
    const px = ancho() < 800 ? (estado === 'leyendo' ? 150 : 122) : (estado === 'leyendo' ? 200 : 162);
    return `<section class="seccion"><div class="rotulo"><h2>${nombreEstado(estado)}</h2><span>${lista.length}</span></div>${deslizable(lista.map((x) => ejemplar(x.titulo, x.tomo, `<small>${esc(x.titulo.autor)}</small>`)), px)}</section>`;
  }).join('');
  if (filas) return `<h1 class="solo-lector">Inicio</h1>${filas}<div class="al-pie"></div>`;
  const hay = Object.keys(biblioteca.lecturas).length > 0;
  return `<div class="vacio"><h1>${hay ? 'No estás leyendo nada' : 'Tu repisa está vacía'}</h1>
    <p>${hay ? 'Marca un libro o un tomo como Leyendo y aparecerá aquí.' : 'Elige un título en Explorar y márcalo. También puedes cargar lecturas de ejemplo para ver la app con contenido.'}</p>
    <div class="acciones"><a class="boton principal" href="#/explorar">Explorar títulos</a>${hay ? '' : '<button class="boton" type="button" data-accion="muestra">Cargar lecturas de ejemplo</button>'}</div></div>`;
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
  return `<h1 class="titulo-pantalla">Explorar</h1><p class="nota" style="padding:0 var(--margen)">Títulos ficticios, para probar la app. El buscador y el catálogo real llegan en las próximas etapas.</p>${grupo('Libros', 'libro')}${grupo('Mangas', 'manga')}<div class="al-pie"></div>`;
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
  const lista = listarSeccion(biblioteca, CATALOGO, estado, orden);
  let cuerpo;
  if (!lista.length) {
    cuerpo = `<div class="vacio"><h2>${VACIOS[estado][0]}</h2><p>${VACIOS[estado][1]}</p><a class="boton" href="#/explorar">Explorar títulos</a></div>`;
  } else {
    const grupos = new Map();
    for (const x of lista) {
      const g = estado === 'leido' && orden === 'fecha' ? (x.lectura.fecha?.slice(0, 4) ?? 'Sin fecha') : '';
      if (!grupos.has(g)) grupos.set(g, []);
      grupos.get(g).push(x);
    }
    const conTitulo = ancho() >= 800;
    const nombres = [...grupos.keys()];
    const primero = nombres[0] ? `<h2>${nombres[0]}</h2>` : `<span>${orden === 'titulo' ? 'Por título' : 'Más recientes'}</span>`;
    cuerpo = `<div class="orden">${primero}<button class="boton-texto" type="button" data-accion="orden" data-foco="orden">${orden === 'fecha' ? 'Ordenar por título' : 'Ordenar por fecha'}</button></div>`
      + nombres.map((g, i) => `<div class="grupo">${i ? `<h2 class="anio">${g}</h2>` : ''}${repisas(grupos.get(g).map((x) => ejemplar(x.titulo, x.tomo, puntaje(x.titulo) + (estado === 'leido' ? `<small>${x.lectura.fecha ? diaMes(x.lectura.fecha) : 'Sin fecha'}</small>` : ''), { conTitulo })), columnas(5))}</div>`).join('');
  }
  return `<h1 class="titulo-pantalla">Mi biblioteca</h1><nav class="secciones" aria-label="Secciones">${botones}</nav>${cuerpo}
    <div class="al-pie"><p class="nota">Cada libro y cada tomo de manga suma 1. El puntaje es un promedio de lectores de ejemplo; en los mangas, es el de la serie.</p><a class="boton-texto" href="#/respaldo">Exportar o importar respaldo</a></div>`;
}

const botonesEstado = (clave, actual) => `<div class="estados" role="group" aria-label="Estado">${ESTADOS.map((e) => `<button type="button" data-accion="estado" data-clave="${esc(clave)}" data-estado="${e.id}" data-foco="est-${e.id}" aria-pressed="${actual === e.id}">${e.uno}</button>`).join('')}</div>`;

function bajoEstado(clave, l) {
  if (!l) return '<p class="nota">Al marcarlo como leído se guarda la fecha de hoy. Puedes cambiarla.</p>';
  const fecha = l.estado === 'leido'
    ? `<span>${l.fecha ? `Terminado el ${fechaLarga(l.fecha)}` : 'Terminado, sin fecha'}</span><button class="boton-texto" type="button" data-accion="fecha" data-clave="${esc(clave)}" data-foco="fecha">Cambiar fecha</button>` : '';
  return `${fecha}<button class="boton-texto" type="button" data-accion="quitar" data-clave="${esc(clave)}" data-foco="quitar">Quitar de mi biblioteca</button>`;
}

function verLibro(t) {
  const l = biblioteca.lecturas[t.id];
  const otros = TITULOS.filter((x) => x.autor === t.autor && x.id !== t.id);
  const datos = [['Páginas', t.paginas ?? 'Sin información'], ['Publicación', t.anio], ['Editorial', t.editorial], ['Géneros', t.generos.join(', ')]];
  return `<article class="ficha"><div class="libro-arriba"><div class="libro-tapa" style="background:${fondoDe(t)}">${volver}<div class="sostiene">${portada(t, null, { decorativa: true })}</div></div>
    <div class="libro-cuerpo"><h1>${esc(t.titulo)}</h1><p class="autor">${esc(t.autor)}</p>${puntaje(t, true)}
    ${botonesEstado(t.id, l?.estado)}<div class="bajo-estado">${bajoEstado(t.id, l)}</div>
    <h2>Contraportada</h2><p class="sinopsis">${esc(t.sinopsis)}</p><p class="nota">Título ficticio, de ejemplo.</p>
    <h2>Datos del libro</h2><dl class="datos">${datos.map(([a, b]) => `<dt>${a}</dt><dd>${esc(b)}</dd>`).join('')}</dl></div></div>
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
    return `<div class="ejemplar" role="listitem"><button class="tapa" type="button" data-accion="tomo" data-n="${n}" data-foco="tapa-${n}" aria-label="Opciones del tomo ${n}">${portada(t, n, { decorativa: true })}</button>
      <div class="pie"><span class="numero">Tomo ${n}</span><button class="tomo-estado" type="button" data-accion="avanzar" data-n="${n}" data-estado="${estado}" data-foco="tomo-${n}" aria-label="Tomo ${n}: ${que}">${nombreEstado(estado)}</button></div></div>`;
  });
  const pc = ancho() >= 800; // en computador la sinopsis va junto a la portada
  const sinopsis = `<div class="serie-sinopsis"><h2>Sinopsis</h2><p class="sinopsis">${esc(t.sinopsis)}</p><p class="nota">Serie ficticia, de ejemplo. ${esc(t.generos.join(', '))}.</p></div>`;
  const opciones = (v) => Array.from({ length: t.tomos }, (_, i) => `<option ${i + 1 === v ? 'selected' : ''}>${i + 1}</option>`).join('');
  return `<article class="ficha"><div class="serie-tapa" style="background:${fondoDe(t)}">${volver}<div class="serie-fila">${portada(t, null, { decorativa: true })}<div><h1>${esc(t.titulo)}</h1><p>${esc(t.autor)}</p><p>Manga, ${plural(t.tomos, 'tomo', 'tomos')}</p>${puntaje(t, true)}${pc ? sinopsis : ''}</div></div></div>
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
  const [pantalla = '', dato = ''] = location.hash.replace(/^#\/?/, '').split('/');
  return { pantalla: pantalla || 'inicio', dato };
}

function dibujar({ nueva = false } = {}) {
  const { pantalla, dato } = ruta();
  const t = CATALOGO.get(dato);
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
}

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
async function aplicar(cambios, texto) {
  try {
    const r = await almacen.aplicar(cambios);
    biblioteca = r.biblioteca;
    dibujar();
    if (texto) avisar(texto, () => aplicar(r.inverso));
  } catch (e) { console.error(e); avisar(FALLA); }
}
async function reemplazar(nueva, texto) {
  const antes = biblioteca;
  try {
    await almacen.reemplazar(nueva);
    biblioteca = nueva;
    dibujar();
    if (texto) avisar(texto, () => reemplazar(antes));
  } catch (e) { console.error(e); avisar(FALLA); }
}
function cambiarEstado(clave, estado) {
  const { tituloId, tomo } = partesDe(clave);
  if (biblioteca.lecturas[clave]?.estado === estado) return; // tocar el mismo estado no borra la fecha
  aplicar({ [clave]: crearLectura(estado) }, `${nombreDe(CATALOGO.get(tituloId), tomo)}: ${nombreEstado(estado)}`);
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
  abrir(`<h2 id="ventana-titulo">${esc(t.titulo)}, tomo ${n}</h2>${botonesEstado(clave, l?.estado)}<div class="bajo-estado">${l ? bajoEstado(clave, l) : ''}</div><button class="boton" style="width:100%;margin-top:10px" type="button" data-accion="cerrar">Cerrar</button>`);
}

/* ---------- Acciones ---------- */
const acciones = {
  saltar(_, e) { e.preventDefault(); principal.focus(); },
  volver() { if (history.state?.interna) history.back(); else location.hash = '#/biblioteca'; },
  cerrar() { ventana.close(); },
  orden() { orden = orden === 'fecha' ? 'titulo' : 'fecha'; dibujar(); },
  estado(b) { ventana.close(); cambiarEstado(b.dataset.clave, b.dataset.estado); },
  avanzar(b) {
    const t = CATALOGO.get(ruta().dato);
    const sig = SIGUIENTE[b.dataset.estado];
    if (sig) cambiarEstado(claveDe(t.id, Number(b.dataset.n)), sig); else ventanaTomo(t, Number(b.dataset.n));
  },
  tomo(b) { ventanaTomo(CATALOGO.get(ruta().dato), Number(b.dataset.n)); },
  fecha(b) { ventanaFecha(b.dataset.clave); },
  'sin-fecha'(b) { ventana.close(); aplicar({ [b.dataset.clave]: crearLectura('leido', { fecha: null }) }, 'Quedó sin fecha'); },
  quitar(b) {
    ventana.close();
    const { tituloId, tomo } = partesDe(b.dataset.clave);
    aplicar({ [b.dataset.clave]: null }, `${nombreDe(CATALOGO.get(tituloId), tomo)}: fuera de tu biblioteca`);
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
  const fecha = f.elements.fecha.value || null;
  if (fecha !== null && (!fechaValida(fecha) || fecha > hoy())) { avisar('La fecha no puede ser futura.'); return; }
  if (f.dataset.accionForm === 'fecha') {
    ventana.close();
    aplicar({ [f.dataset.clave]: crearLectura('leido', { fecha }) }, fecha ? `Terminado el ${fechaLarga(fecha)}` : 'Quedó sin fecha');
    return;
  }
  const r = cambiosPorRango(biblioteca, CATALOGO.get(ruta().dato), rango.desde, rango.hasta, { fecha });
  const n = Object.keys(r.cambios).length;
  if (!n) { avisar('Esos tomos ya estaban leídos.'); return; }
  aplicar(r.cambios, `${n === 1 ? '1 tomo marcado como leído' : `${n} tomos marcados como leídos`}${r.yaLeidos ? `. ${r.yaLeidos} ya ${r.yaLeidos === 1 ? 'lo estaba' : 'lo estaban'}` : ''}`);
});

document.addEventListener('change', async (e) => {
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
  dibujar({ nueva: true });
  scrollTo(0, history.state?.alto ?? 0);
  principal.focus({ preventScroll: true });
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
dibujar({ nueva: true });
