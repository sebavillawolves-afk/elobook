// Traducción al español con MyMemory, desde el navegador y sin clave.
// Permite 5.000 caracteres al día y 500 bytes por consulta. Sus condiciones piden
// no mandar más de un párrafo a la vez. Cada trozo traducido se guarda para siempre.

import { enTrozos, huella, sinEntidades } from './texto.js';
import { ErrorDeFuente, guardarCache, leerCache, pedirJSON } from './red.js';

const PAUSA = 'mymemory:agotado';

export async function traducirTrozo(trozo, idioma) {
  const clave = `tr:${idioma}:${huella(trozo)}:${trozo.length}`;
  const previo = await leerCache(clave);
  if (previo !== undefined) return previo;
  if (await leerCache(PAUSA)) throw new ErrorDeFuente('Se agotó la cuota de traducción de hoy', 429);
  let j;
  try {
    j = await pedirJSON(`https://api.mymemory.translated.net/get?${new URLSearchParams({ q: trozo, langpair: `${idioma}|es` })}`, { intentos: 1 });
  } catch (e) {
    if (e.estado === 429 || e.estado === 403) await guardarCache(PAUSA, true, 0.25);
    throw e;
  }
  const texto = j?.responseData?.translatedText;
  // Al agotarse la cuota, el aviso llega dentro del texto traducido.
  if (j?.quotaFinished || Number(j?.responseStatus) === 429 || /^\s*MYMEMORY WARNING/i.test(texto ?? '')) {
    await guardarCache(PAUSA, true, 0.25); // se vuelve a probar en 6 horas
    throw new ErrorDeFuente('Se agotó la cuota de traducción de hoy', 429);
  }
  if (Number(j?.responseStatus) !== 200 || !texto?.trim()) throw new ErrorDeFuente(`MyMemory: ${j?.responseDetails || 'sin traducción'}`);
  const limpio = sinEntidades(texto).trim();
  await guardarCache(clave, limpio);
  return limpio;
}

// Traduce todo o lanza un error: la app muestra entonces el original completo,
// nunca una mezcla. Lo ya traducido queda guardado y el próximo intento sigue desde ahí.
export async function traducir(texto, idioma) {
  const parrafos = [];
  for (const p of texto.split('\n\n')) {
    const partes = [];
    for (const t of enTrozos(p)) partes.push(await traducirTrozo(t, idioma ?? 'Autodetect'));
    parrafos.push(partes.join(' '));
  }
  return parrafos.join('\n\n');
}
