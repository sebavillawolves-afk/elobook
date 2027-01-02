// Portadas: una vez descargadas, se muestran desde el equipo.
// App: siempre la versión más nueva; sin conexión, la última que se abrió.
const VISTAS = 'elobook-portadas-vistas';
const APP = 'elobook-app';
const MAXIMO = 600;

// Todo lo que la app necesita para abrir sin conexión. Una prueba revisa que no falte nada.
const ARCHIVOS = ['./', 'estilos.css', 'app.webmanifest', 'icono.svg', 'icono-180.png', 'fuentes/schibsted-grotesk-latin.woff2', 'fuentes/schibsted-grotesk-latin-ext.woff2', 'datos/mangas.json',
  ...['almacen', 'app', 'biblioteca', 'buscador', 'catalogo', 'descargas', 'espanol', 'openlibrary', 'portadas', 'red', 'sagas', 'texto', 'traductor'].map((x) => `js/${x}.js`)];

self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(APP).then((c) => c.addAll(ARCHIVOS)));
});
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

let recorte = Promise.resolve();
const recortar = (c) => (recorte = recorte.then(async () => {
  const k = await c.keys();
  for (const x of k.slice(0, Math.max(0, k.length - MAXIMO))) await c.delete(x);
}).catch(() => {}));

async function portada(e) {
  const url = e.request.url;
  const previa = await caches.match(url);
  if (previa) return previa;
  const r = await fetch(url, { mode: 'cors', credentials: 'omit' });
  if (r.ok) {
    const copia = r.clone();
    e.waitUntil(caches.open(VISTAS).then(async (c) => { await c.put(url, copia); await recortar(c); }).catch(() => {}));
  }
  return r;
}
async function propio(e) {
  const clave = e.request.url.split(/[?#]/)[0];
  try {
    const r = await fetch(e.request);
    if (r.ok && r.status === 200) {
      const copia = r.clone();
      e.waitUntil(caches.open(APP).then((c) => c.put(clave, copia)).catch(() => {}));
    }
    return r;
  } catch (error) {
    const previa = await caches.match(clave);
    if (previa) return previa;
    throw error;
  }
}
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  const u = new URL(e.request.url);
  if (u.hostname === 'covers.openlibrary.org' || /^is\d+-ssl\.mzstatic\.com$/.test(u.hostname)) e.respondWith(portada(e));
  else if (u.origin === location.origin && u.href.startsWith(self.registration.scope)) e.respondWith(propio(e));
});
