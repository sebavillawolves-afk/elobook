// Prueba el buscador de la app con los 18 libros de casos.json y las fuentes reales.
// Uso: node pruebas/buscador/casos.mjs   (necesita conexión)
import { readFileSync, writeFileSync } from 'node:fs';
import { pedirJSON } from '../../app/js/red.js';
import { sugerencias, libroDeArticulo, buscar, quizas, tambien } from '../../app/js/buscador.js';
import { claveTitulo, norm } from '../../app/js/texto.js';

pedirJSON.opciones = { headers: { 'User-Agent': 'Elobook-prueba/0.2 (https://github.com/sebavillawolves-afk/elobook)' } };
const aqui = new URL('.', import.meta.url);
const casos = JSON.parse(readFileSync(new URL('casos.json', aqui)));
const acierta = (c, l) => Boolean(l) && (l.id === `ol-${c.clave}` || norm(l.titulo).startsWith(norm(c.titulo)) || claveTitulo(l.titulo) === claveTitulo(c.titulo) || (c.titulo === 'Sapiens' && /animales a dioses|sapiens/.test(norm(l.titulo))));
const filas = [];
for (const c of casos) {
  const f = { titulo: c.titulo };
  const t0 = Date.now();
  const s = await sugerencias(c.parcial).catch((e) => { f.error0 = e.message; return []; });
  f.sugerencia = s.findIndex((x) => x.tipo === 'obra' && norm(x.titulo).startsWith(norm(c.titulo))) + 1;
  f.ms = Date.now() - t0;
  if (f.sugerencia) { const l = await libroDeArticulo(s[f.sugerencia - 1]).catch(() => null); f.abre = l ? `${l.titulo} | ${l.autor} | ${l.id}` : 'no'; }
  const consulta = async (texto) => {
    const t = Date.now();
    const r = await buscar(texto);
    const pos = r.libros.findIndex((l) => acierta(c, l)) + 1;
    const x = { texto, resultados: r.libros.length, posicion: pos, falla: r.falla, primero: r.libros[0] && `${r.libros[0].titulo} | ${r.libros[0].autor} | ${r.libros[0].lectores}` };
    if (!r.libros.length) { const q = r.falla ? null : await quizas(texto, r.dudosos); x.quizas = q ? `${q.libro.titulo} | ${q.libro.autor}` : null; x.bien = acierta(c, q?.libro); } else { x.bien = pos > 0 && pos <= 5; if (!x.bien) { const o = await tambien(texto, r.libros); x.quizas = o?.titulo; x.bien = acierta(c, o); } }
    x.ms = Date.now() - t;
    return x;
  };
  f.exacto = await consulta(c.titulo);
  f.conError = await consulta(c.error);
  f.conAutor = await consulta(c.conAutor.join(' '));
  filas.push(f);
  console.log(JSON.stringify(f, null, 1));
}
const n = (v) => filas.filter(v).length;
const mal = (k) => filas.filter((f) => !f[k].bien).map((f) => `${f.titulo}: ${f[k].quizas ?? f[k].primero ?? 'sin sugerencia'}`).join('; ') || 'ninguno';
const med = (k) => filas.map((f) => f[k].ms).sort((a, b) => a - b)[filas.length >> 1];
const md = `# Buscador de la app con los casos de prueba

${new Date().toISOString()}. ${filas.length} libros, con las fuentes reales.

| Situación | Aciertos | Mediana | No acertó |
|---|---|---|---|
| A medio escribir: aparece en las sugerencias | ${n((f) => f.sugerencia)} | ${filas.map((f) => f.ms).sort((a, b) => a - b)[filas.length >> 1]} ms | ${filas.filter((f) => !f.sugerencia).map((f) => f.titulo).join(', ')} |
| Título bien escrito: entre los 5 primeros | ${n((f) => f.exacto.bien)} | ${med('exacto')} ms | ${mal('exacto')} |
| Título con errores: resultado o "Quizás quisiste decir" | ${n((f) => f.conError.bien)} | ${med('conError')} ms | ${mal('conError')} |
| Autor y título con errores: resultado o "Quizás quisiste decir" | ${n((f) => f.conAutor.bien)} | ${med('conAutor')} ms | ${mal('conAutor')} |
`;
writeFileSync(new URL('resultados-app.md', aqui), md);
console.log(md);
