// Único lugar donde se guarda la biblioteca: el navegador de este equipo.
// Las pantallas solo usan estas cuatro funciones, por si algún día cambia dónde se guarda.
//
//   leer()                 -> Promise<{ biblioteca, omitidas }>
//   aplicar(cambios, fichas) -> Promise<{ biblioteca, inverso, fichas }>   cambios: { clave: lectura | null }
//   reemplazar(biblioteca) -> Promise<void>
//   escuchar(funcion)      avisa cuando la biblioteca cambia en otra pestaña o equipo

import { aplicarCambios, bibliotecaVacia, revisarBiblioteca } from './biblioteca.js';

const LLAVE = 'elobook:biblioteca';
const LLAVE_DANADA = 'elobook:biblioteca-danada';

export function crearAlmacen(catalogo, deposito = globalThis.localStorage) {
  const cargar = () => {
    const texto = deposito.getItem(LLAVE);
    if (texto === null) return { biblioteca: bibliotecaVacia(), omitidas: 0 };
    try {
      const r = revisarBiblioteca(JSON.parse(texto), catalogo);
      if (r.omitidas) deposito.setItem(LLAVE_DANADA, texto);
      return r;
    } catch {
      deposito.setItem(LLAVE_DANADA, texto); // no perder lo que había, aunque no se pueda leer
      return { biblioteca: bibliotecaVacia(), omitidas: 1 };
    }
  };
  const guardar = (b) => deposito.setItem(LLAVE, JSON.stringify(b));

  return {
    async leer() { return cargar(); },
    async aplicar(cambios, fichas) {
      // Se parte de lo guardado, no de lo que hay en pantalla, por si otra pestaña lo cambió.
      const r = aplicarCambios(cargar().biblioteca, cambios, fichas);
      guardar(r.biblioteca);
      return r;
    },
    async reemplazar(biblioteca) { guardar(biblioteca); },
    escuchar(funcion) {
      globalThis.addEventListener?.('storage', (e) => {
        if (e.key === LLAVE || e.key === null) funcion(cargar().biblioteca);
      });
    },
  };
}
