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

// Colores y dibujo de un título real sin portada: siempre los mismos para el mismo título.
const PARES = [['#1B5272', '#F2D6A2'], ['#8C2F45', '#F4B9A7'], ['#1F4A3D', '#F06543'], ['#F6C32C', '#17211E'], ['#54625D', '#DCE9E4'], ['#3D3A78', '#F3B8C8'], ['#E4472B', '#FBE9D7'], ['#2E9C86', '#FFFFFF']];
function conDibujo(t) {
  if (t.dibujo) return t;
  let n = 7;
  for (const c of t.titulo + t.autor) n = (n * 31 + c.codePointAt(0)) >>> 0;
  const [color, acento] = PARES[n % PARES.length];
  return { ...t, color, acento, dibujo: Object.keys(dibujos)[(n >>> 4) % 8], alto: 1.5 };
}

// Fondo teñido de las fichas: el color de la portada, muy aclarado. Gris si aún no se conoce.
export function fondoDe(t) {
  const color = t.color ?? (t.portada ? null : conDibujo(t).color);
  return color ? mezcla(color, '#FFFFFF', luminancia(color) > 0.4 ? 0.35 : 0.22) : '#EEF3F1';
}

// Color principal de una portada real: el promedio, con más peso a lo más vivo.
export async function colorDePortada(url) {
  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.src = url; // la misma que ya se muestra, para no bajar otra
  await img.decode();
  const c = Object.assign(document.createElement('canvas'), { width: 20, height: 30 }).getContext('2d', { willReadFrequently: true });
  c.drawImage(img, 0, 0, 20, 30);
  const d = c.getImageData(0, 0, 20, 30).data;
  const suma = [0, 0, 0];
  let total = 0;
  for (let i = 0; i < d.length; i += 4) {
    const peso = 8 + Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2]);
    for (let k = 0; k < 3; k++) suma[k] += d[i + k] * peso;
    total += peso;
  }
  return aHex(suma.map((v) => v / total));
}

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

// La misma portada en grande, para la ficha.
export const enGrande = (url) => url.replace('-M.jpg', '-L.jpg').replace('/400x400bb.jpg', '/1000x1000bb.jpg');

// decorativa: cuando el texto de al lado ya nombra el título.
export function portada(t, tomo = null, { decorativa = false, grande = false } = {}) {
  const nombre = decorativa ? '' : `Portada de ${t.titulo}${tomo ? `, tomo ${tomo}` : ''}`;
  // Mientras baja se ve el título y, en las fichas, la versión chica que ya se tenía.
  const filasEspera = renglones(t.titulo, 13).slice(0, 7).map((f, i) => `<tspan x="14" y="${40 + i * 27}">${esc(f)}</tspan>`).join('');
  const espera = `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 300"><text font-family="system-ui,sans-serif" font-size="22" font-weight="700" fill="#54625D">${filasEspera}</text></svg>`).replace(/'/g, '%27')}")`;
  const detras = grande ? `url("${t.portada}"),${espera}` : espera;
  // Si la imagen no carga, app.js la cambia por la dibujada.
  if (t.portada) return `<img class="portada" src="${esc(grande ? enGrande(t.portada) : t.portada)}" alt="${esc(nombre)}" data-id="${esc(t.id)}"${t.id ? '' : ` data-titulo="${esc(t.titulo)}" data-autor="${esc(t.autor)}"`}${tomo === null ? '' : ` data-tomo="${tomo}"`} style="background-image:${esc(detras)}" draggable="false" ${grande ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async">`;
  t = conDibujo(t);
  const h = Math.round(200 * t.alto);
  // En los tomos pares se invierten los colores, para distinguirlos en la repisa.
  const invertir = tomo !== null && tomo % 2 === 0;
  const fondo = invertir ? t.acento : t.color;
  const dibujo = invertir ? t.color : t.acento;
  const tinta = contraste(fondo, '#FFFFFF') >= contraste(fondo, '#17211E') ? '#FFFFFF' : '#17211E';
  const filas = renglones(t.titulo, 12);
  const cuerpo = filas.length > 3 || filas.some((f) => f.length > 11) ? 23 : 27;
  if (filas.length > 7) filas.splice(7, filas.length, '…');
  const textos = filas.map((f, i) => `<tspan x="14" y="${36 + i * (cuerpo + 2)}">${esc(f)}</tspan>`).join('');
  const numero = tomo === null ? '' : `<rect x="138" y="${h - 58}" width="62" height="58" fill="${tinta}"/><text x="169" y="${h - 17}" text-anchor="middle" font-size="34" font-weight="800" fill="${fondo}">${tomo}</text>`;
  const acceso = decorativa ? 'aria-hidden="true"' : `role="img" aria-label="${esc(nombre)}"`;
  return `<svg class="portada" viewBox="0 0 200 ${h}" ${acceso} style="--f:${fondo}"><rect width="200" height="${h}" fill="${fondo}"/>${dibujos[t.dibujo](h, dibujo)}<text font-size="${cuerpo}" font-weight="800" letter-spacing="-.5" fill="${tinta}">${textos}</text>${numero}</svg>`;
}
