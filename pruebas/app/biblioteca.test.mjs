// Pruebas de las reglas y del almacenamiento. Ejecutar: node --test pruebas/app/*.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import * as B from '../../app/js/biblioteca.js';
import { crearAlmacen } from '../../app/js/almacen.js';
import { TITULOS, CATALOGO, MUESTRA } from '../../app/js/catalogo.js';
import { portada, fondoDe, contraste } from '../../app/js/portadas.js';

const KURO = CATALOGO.get('ej-kuro');
const suma = (t) => Object.values(t).reduce((a, b) => a + b, 0);
const con = (cambios, b = B.bibliotecaVacia()) => B.aplicarCambios(b, cambios).biblioteca;
function deposito(inicial = {}) {
  const m = new Map(Object.entries(inicial));
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), m };
}
// Generador con semilla: la prueba al azar siempre repite el mismo recorrido.
function azar(semilla) { return () => ((semilla = (semilla * 1103515245 + 12345) % 2147483648) / 2147483648); }

test('hay 30 títulos de ejemplo, sin ids repetidos y con datos completos', () => {
  assert.equal(TITULOS.length, 30);
  assert.equal(CATALOGO.size, 30);
  for (const t of TITULOS) {
    assert.ok(t.titulo && t.autor && t.sinopsis && t.generos.length, t.id);
    assert.ok(!t.id.includes('#') && !t.id.includes('/'), t.id);
    assert.ok(t.puntaje === null || (t.puntaje >= 1 && t.puntaje <= 5), t.id);
    if (t.tipo === 'manga') assert.ok(t.tomos >= 1, t.id);
  }
  for (const [id, tomos] of MUESTRA) for (const n of tomos ?? []) assert.ok(n <= CATALOGO.get(id).tomos);
});

test('un libro y un tomo suman 1 cada uno en el mismo total', () => {
  const b = con({ 'ej-anden': B.crearLectura('leido'), 'ej-kuro#1': B.crearLectura('leido'), 'ej-kuro#2': B.crearLectura('leido'), 'ej-kuro#3': B.crearLectura('leyendo') });
  assert.deepEqual(B.totales(b), { leyendo: 1, porleer: 0, leido: 3, abandonado: 0 });
});

test('cambiar de estado mueve la lectura, no la duplica', () => {
  let b = B.bibliotecaVacia();
  for (const e of ['porleer', 'leyendo', 'abandonado', 'leido']) {
    b = con({ 'ej-anden': B.crearLectura(e) }, b);
    assert.equal(B.totales(b)[e], 1);
    assert.equal(suma(B.totales(b)), 1);
  }
  assert.equal(suma(B.totales(con({ 'ej-anden': null }, b))), 0);
});

test('los totales cuadran con las listas tras 3.000 cambios al azar', () => {
  const r = azar(2027);
  const uno = (x) => x[Math.floor(r() * x.length)];
  let b = B.bibliotecaVacia();
  const espejo = new Map(); // cuenta aparte, hecha de otra forma
  for (let i = 0; i < 3000; i++) {
    const t = uno(TITULOS);
    if (t.tipo === 'manga' && r() < 0.2) {
      const [x, y] = [1 + Math.floor(r() * t.tomos), 1 + Math.floor(r() * t.tomos)];
      b = con(B.cambiosPorRango(b, t, x, y).cambios, b);
      for (let n = Math.min(x, y); n <= Math.max(x, y); n++) espejo.set(`${t.id}#${n}`, 'leido');
    } else {
      const clave = t.tipo === 'manga' ? `${t.id}#${1 + Math.floor(r() * t.tomos)}` : t.id;
      if (r() < 0.15) { b = con({ [clave]: null }, b); espejo.delete(clave); }
      else { const e = uno(B.ESTADOS).id; b = con({ [clave]: B.crearLectura(e) }, b); espejo.set(clave, e); }
    }
    if (i % 50 === 0 || i === 2999) {
      const t2 = B.totales(b);
      assert.equal(suma(t2), espejo.size);
      for (const { id } of B.ESTADOS) {
        assert.equal(t2[id], [...espejo.values()].filter((e) => e === id).length);
        assert.equal(B.listarSeccion(b, CATALOGO, id).length, t2[id]);
        const porTitulo = TITULOS.reduce((n, x) => n + (x.tipo === 'manga' ? B.resumenSerie(b, x)[id] : Number(b.lecturas[x.id]?.estado === id)), 0);
        assert.equal(porTitulo, t2[id]);
      }
    }
  }
});

test('leído guarda la fecha de hoy del equipo; los demás estados no llevan fecha', () => {
  assert.equal(B.crearLectura('leido', { ahora: new Date(2027, 0, 1, 23, 30) }).fecha, '2027-01-01');
  assert.equal(B.crearLectura('leido', { fecha: '2026-06-28' }).fecha, '2026-06-28');
  assert.equal(B.crearLectura('leido', { fecha: null }).fecha, null);
  assert.equal(B.crearLectura('leyendo').fecha, null);
  assert.throws(() => B.crearLectura('leido', { fecha: '2026-02-30' }));
  assert.throws(() => B.crearLectura('otro'));
});

test('el rango marca lo pedido, conserva fechas previas y respeta los límites', () => {
  const antes = con({ 'ej-kuro#2': B.crearLectura('leido', { fecha: '2020-05-05' }), 'ej-kuro#3': B.crearLectura('leyendo') });
  const r = B.cambiosPorRango(antes, KURO, 4, 1, { fecha: '2026-12-31' });
  const b = con(r.cambios, antes);
  assert.equal(r.yaLeidos, 1);
  assert.equal(B.totales(b).leido, 4);
  assert.equal(B.totales(b).leyendo, 0);
  assert.equal(b.lecturas['ej-kuro#2'].fecha, '2020-05-05');
  assert.equal(b.lecturas['ej-kuro#3'].fecha, '2026-12-31');
  assert.equal(Object.keys(B.cambiosPorRango(B.bibliotecaVacia(), KURO, 0, 99).cambios).length, KURO.tomos);
});

test('deshacer deja todo como estaba', () => {
  const antes = con({ 'ej-kuro#1': B.crearLectura('porleer'), 'ej-pan': B.crearLectura('leido') });
  const { biblioteca, inverso } = B.aplicarCambios(antes, { ...B.cambiosPorRango(antes, KURO, 1, 6).cambios, 'ej-pan': null });
  assert.deepEqual(B.aplicarCambios(biblioteca, inverso).biblioteca, antes);
});

test('los leídos se ordenan por fecha y los sin fecha quedan al final', () => {
  const b = con({ 'ej-pan': B.crearLectura('leido', { fecha: null }), 'ej-pez': B.crearLectura('leido', { fecha: '2025-01-01' }), 'ej-anden': B.crearLectura('leido', { fecha: '2026-01-01' }) });
  assert.deepEqual(B.listarSeccion(b, CATALOGO, 'leido').map((x) => x.clave), ['ej-anden', 'ej-pez', 'ej-pan']);
});

test('exportar e importar devuelve la misma biblioteca', () => {
  const b = con({ ...B.cambiosPorRango(B.bibliotecaVacia(), KURO, 1, 5).cambios, 'ej-pan': B.crearLectura('abandonado') });
  assert.deepEqual(B.leerRespaldo(B.crearRespaldo(b), CATALOGO), { biblioteca: b, omitidas: 0 });
});

test('un respaldo ajeno se rechaza y las lecturas inválidas se omiten', () => {
  for (const malo of ['', 'hola', '[]', 'null', '{}', '{"app":"elobook"}', '{"app":"elobook","version":9,"lecturas":{}}', '{"app":"otra","version":1,"lecturas":{}}']) {
    assert.throws(() => B.leerRespaldo(malo, CATALOGO), /respaldo/, malo);
  }
  const ok = { estado: 'porleer', fecha: null, actualizado: 1 };
  const r = B.leerRespaldo(JSON.stringify({ app: 'elobook', version: 1, lecturas: {
    'ej-pan': ok, 'ej-kuro#6': ok, 'ej-kuro#7': ok, 'ej-kuro#0': ok, 'ej-kuro#01': ok, 'ej-kuro': ok, 'ej-pan#1': ok, desconocido: ok,
    'ej-pez': { estado: 'x' }, 'ej-anden': { estado: 'leido', fecha: '2026-13-01' }, 'ej-sal': null } }), CATALOGO);
  assert.deepEqual(Object.keys(r.biblioteca.lecturas), ['ej-pan', 'ej-kuro#6']);
  assert.equal(r.omitidas, 9);
});

test('el almacén conserva los datos al volver a abrir y suma cambios de dos pestañas', async () => {
  const d = deposito();
  const [a, b] = [crearAlmacen(CATALOGO, d), crearAlmacen(CATALOGO, d)];
  await a.aplicar({ 'ej-pan': B.crearLectura('leido') });
  await b.aplicar({ 'ej-pez': B.crearLectura('leyendo') });
  const { biblioteca } = await crearAlmacen(CATALOGO, d).leer();
  assert.deepEqual(B.totales(biblioteca), { leyendo: 1, porleer: 0, leido: 1, abandonado: 0 });
});

test('si lo guardado está dañado, la app parte vacía y conserva una copia', async () => {
  const d = deposito({ 'elobook:biblioteca': '{roto' });
  const r = await crearAlmacen(CATALOGO, d).leer();
  assert.equal(r.omitidas, 1);
  assert.equal(d.m.get('elobook:biblioteca-danada'), '{roto');
});

test('todas las portadas se dibujan y los textos se leen sobre el fondo teñido', () => {
  for (const t of TITULOS) {
    assert.match(portada(t, t.tipo === 'manga' ? 2 : null), /^<svg/);
    for (const c of ['#17211E', '#3C4643']) assert.ok(contraste(fondoDe(t), c) >= 4.5, `${t.id} ${c}`);
  }
});

test('la compra no depende del estado, se conserva y viaja en el respaldo', () => {
  const nueva = B.cambiarCompra(undefined, 'porcomprar');
  assert.deepEqual([nueva.estado, nueva.compra], ['porleer', 'porcomprar']);
  const leida = B.crearLectura('leido', { fecha: '2026-06-28', compra: 'porcomprar' });
  const comprada = B.cambiarCompra(leida, 'comprado');
  assert.deepEqual([comprada.estado, comprada.fecha, comprada.compra], ['leido', '2026-06-28', 'comprado']);
  assert.equal(B.cambiarCompra(comprada, 'comprado').compra, null);
  const b = con({ 'ej-kuro#1': nueva, 'ej-pan': comprada });
  assert.equal(B.cambiosPorRango(b, KURO, 1, 2).cambios['ej-kuro#1'].compra, 'porcomprar');
  assert.deepEqual(B.leerRespaldo(B.crearRespaldo(b), CATALOGO).biblioteca, b);
  const viejo = B.revisarBiblioteca({ version: 1, lecturas: { 'ej-pan': { estado: 'porleer', fecha: null, actualizado: 1 }, 'ej-pez': { estado: 'porleer', compra: 'x' } } }, CATALOGO);
  assert.equal(viejo.omitidas, 0);
  assert.ok(Object.values(viejo.biblioteca.lecturas).every((l) => l.compra === null));
});

test('la biblioteca se puede ordenar por autor y, dentro de cada uno, por título', () => {
  const b = con(Object.fromEntries(TITULOS.filter((t) => t.tipo === 'libro').map((t) => [t.id, B.crearLectura('leido')])));
  const r = B.listarSeccion(b, CATALOGO, 'leido', 'autor').map((x) => x.titulo);
  for (let i = 1; i < r.length; i++) {
    const d = r[i - 1].autor.localeCompare(r[i].autor, 'es');
    assert.ok(d < 0 || (d === 0 && r[i - 1].titulo.localeCompare(r[i].titulo, 'es') <= 0));
  }
});
