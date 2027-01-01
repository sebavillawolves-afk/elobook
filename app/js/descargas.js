// Portadas descargadas en el equipo. sw.js guarda las que se ven (las últimas 600) y este
// módulo guarda aparte, sin límite, las de la biblioteca.

import { enGrande } from './portadas.js';

const GUARDADAS = 'elobook-portadas-guardadas';
const hay = () => 'caches' in globalThis;
const tamanos = (u) => [u, enGrande(u)]; // lista y ficha

export async function prepararDescargas() {
  if (!('serviceWorker' in navigator)) return;
  try { await navigator.serviceWorker.register('sw.js'); } catch (e) { console.warn('Sin descargas', e); }
}

// fichas: las de la biblioteca. Descarga lo que falta y borra lo que ya no se usa.
let turno = Promise.resolve();
export function descargarPortadas(fichas) {
  const urls = new Set(fichas.filter((f) => f.portada?.startsWith('https:')).flatMap((f) => tamanos(f.portada)));
  turno = turno.then(async () => {
    if (!hay()) return;
    const c = await caches.open(GUARDADAS);
    const ya = new Set((await c.keys()).map((r) => r.url));
    for (const u of ya) if (!urls.has(u)) await c.delete(u);
    for (const u of urls) {
      if (ya.has(u)) continue;
      const r = await caches.match(u) ?? await fetch(u, { mode: 'cors' }).catch(() => null);
      if (r?.ok) await c.put(u, r);
    }
  }).catch((e) => console.warn('No se pudo descargar una portada', e));
  return turno;
}

// Pide al navegador que no borre los datos por falta de espacio.
export const conservar = () => navigator.storage?.persist?.().catch(() => false);
