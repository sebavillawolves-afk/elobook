// Portadas: la imagen real si existe; si no, una dibujada con el título.
// En un tomo sin portada propia se usa la de la serie con el número de tomo.

export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const canales = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const aHex = (c) => '#' + c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('').toUpperCase();
const mezcla = (hex, con, parte) => aHex(canales(hex).map((v, i) => v * parte + canales(con)[i] * (1 - parte)));

export function luminancia(hex) {
  const [r, g, b] = canales(hex).map((v) => (v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export const contraste = (a, b) => {
  const [x, y] = [luminancia(a), luminancia(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
};

// Fondo teñido de las fichas: el color de la portada, muy aclarado.
export const fondoDe = (t) => mezcla(t.color, '#FFFFFF', luminancia(t.color) > 0.4 ? 0.35 : 0.22);

const dibujos = {
  olas: (h, c) => [0, 1, 2, 3].map((i) => `<path d="M-10 ${h * 0.56 + i * 26} q27 -24 55 0 t55 0 t55 0 t55 0" fill="none" stroke="${c}" stroke-width="${9 - i * 2}"/>`).join(''),
  sol: (h, c) => `<circle cx="100" cy="${h * 0.66}" r="52" fill="${c}"/><path d="M0 ${h * 0.66 + 26} H200 M0 ${h * 0.66 + 40} H200" stroke="var(--f)" stroke-width="5"/>`,
  luna: (h, c) => `<circle cx="120" cy="${h * 0.64}" r="48" fill="${c}"/><circle cx="98" cy="${h * 0.6}" r="44" fill="var(--f)"/><circle cx="46" cy="${h * 0.82}" r="4" fill="${c}"/><circle cx="76" cy="${h * 0.9}" r="3" fill="${c}"/>`,
  montes: (h, c) => `<path d="M-10 ${h} L62 ${h * 0.56} L112 ${h * 0.8} L146 ${h * 0.64} L215 ${h} Z" fill="${c}"/><path d="M62 ${h * 0.56} L112 ${h} H-10 Z" fill="var(--f)" opacity=".35"/>`,
  hojas: (h, c) => [[100, 0], [64, -34], [136, 34], [76, -66], [124, 66]].map(([x, g]) => `<path d="M100 ${h * 0.94} q-26 -46 0 -92 q26 46 0 92" transform="rotate(${g} 100 ${h * 0.94})" fill="${c}"/>`).join(''),
  puntos: (h, c) => Array.from({ length: 20 }, (_, i) => `<circle cx="${28 + (i % 5) * 36}" cy="${h * 0.56 + Math.floor(i / 5) * 30}" r="${4 + ((i * 7) % 5) * 2}" fill="${c}"/>`).join(''),
  rieles: (h, c) => `<path d="M76 ${h * 0.52} L24 ${h} M124 ${h * 0.52} L176 ${h}" stroke="${c}" stroke-width="7"/>` + [0.58, 0.67, 0.78, 0.92].map((y, i) => `<path d="M${66 - i * 14} ${h * y} H${134 + i * 14}" stroke="${c}" stroke-width="${4 + i * 1.5}"/>`).join(''),
  arcos: (h, c) => [70, 48, 26].map((r, i) => `<path d="M${100 - r} ${h} V${h * 0.74} a${r} ${r} 0 0 1 ${2 * r} 0 V${h} Z" fill="${i === 1 ? 'var(--f)' : c}"/>`).join(''),
};

function renglones(texto, largo) {
  const filas = [''];
  for (const p of texto.split(' ')) {
    const u = filas.length - 1;
    if (filas[u] && (filas[u] + ' ' + p).length > largo) filas.push(p);
    else filas[u] = (filas[u] + ' ' + p).trim();
  }
  return filas;
}

// decorativa: cuando el texto de al lado ya nombra el título.
export function portada(t, tomo = null, { decorativa = false } = {}) {
  const nombre = decorativa ? '' : `Portada de ${t.titulo}${tomo ? `, tomo ${tomo}` : ''}`;
  if (t.portada) return `<img class="portada" src="${esc(t.portada)}" alt="${esc(nombre)}" loading="lazy">`;
  const h = Math.round(200 * t.alto);
  // En los tomos pares se invierten los colores, para distinguirlos en la repisa.
  const invertir = tomo !== null && tomo % 2 === 0;
  const fondo = invertir ? t.acento : t.color;
  const dibujo = invertir ? t.color : t.acento;
  const tinta = contraste(fondo, '#FFFFFF') >= contraste(fondo, '#17211E') ? '#FFFFFF' : '#17211E';
  const filas = renglones(t.titulo, 12);
  const cuerpo = filas.length > 3 || filas.some((f) => f.length > 11) ? 23 : 27;
  const textos = filas.map((f, i) => `<tspan x="14" y="${36 + i * (cuerpo + 2)}">${esc(f)}</tspan>`).join('');
  const numero = tomo === null ? '' : `<rect x="138" y="${h - 58}" width="62" height="58" fill="${tinta}"/><text x="169" y="${h - 17}" text-anchor="middle" font-size="34" font-weight="800" fill="${fondo}">${tomo}</text>`;
  const acceso = decorativa ? 'aria-hidden="true"' : `role="img" aria-label="${esc(nombre)}"`;
  return `<svg class="portada" viewBox="0 0 200 ${h}" ${acceso} style="--f:${fondo}"><rect width="200" height="${h}" fill="${fondo}"/>${dibujos[t.dibujo](h, dibujo)}<text font-size="${cuerpo}" font-weight="800" letter-spacing="-.5" fill="${tinta}">${textos}</text>${numero}</svg>`;
}
