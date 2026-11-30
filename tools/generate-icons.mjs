// Generador nativo de PNG (zlib + CRC32) para ChalaMedia. Sin dependencias.
// Logo: bocina/autoparlante cónico SIN mango, contorno oscuro, cuerpo acero/blanco, boca y ondas naranja.
import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const COL = {
  outline: hex('#090D12'), steel: hex('#CBD5E1'), white: hex('#FFFFFF'),
  orange: hex('#F97316'), bright: hex('#FB923C'), bg: hex('#0B0B0E'), bg2: hex('#121216'), surface: hex('#1C1C22')
};

// ---------- Geometría (lienzo 128×128) ----------
const CAP = [[14, 50], [34, 50], [34, 78], [14, 78]];
const CONE = [[34, 50], [78, 24], [78, 104], [34, 78]];
const RIM = [[76, 20], [90, 20], [90, 108], [76, 108]];
const WAVES = [
  { cx: 90, cy: 64, r: 20, half: 3.5, a: 0.62, color: COL.bright },
  { cx: 90, cy: 64, r: 34, half: 3.5, a: 0.62, color: COL.orange }
];

function segDist(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}
function inPoly(px, py, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > py) !== (yj > py) && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
function polyDist(px, py, poly) { // distancia con signo (negativa dentro)
  let d = Infinity;
  for (let i = 0; i < poly.length; i++) {
    const [ax, ay] = poly[i], [bx, by] = poly[(i + 1) % poly.length];
    d = Math.min(d, segDist(px, py, ax, ay, bx, by));
  }
  return inPoly(px, py, poly) ? -d : d;
}
function arcDist(px, py, w) {
  const ang = Math.atan2(py - w.cy, px - w.cx);
  const r = Math.hypot(px - w.cx, py - w.cy);
  if (Math.abs(ang) <= w.a) return Math.abs(r - w.r);
  const s = Math.sign(ang) || 1;
  const ex = w.cx + w.r * Math.cos(s * w.a), ey = w.cy + w.r * Math.sin(s * w.a);
  return Math.hypot(px - ex, py - ey);
}

/** Color en un punto del lienzo 128 (o null si transparente). `ow` = grosor del contorno. */
function sample(x, y, ow) {
  // De arriba a abajo: formas con contorno propio. Las ondas van encima del contorno del borde.
  for (const w of WAVES) if (arcDist(x, y, w) <= w.half) return w.color;
  if (polyDist(x, y, RIM) <= 0) return COL.orange;
  if (polyDist(x, y, CONE) <= 0) return y > 64 ? COL.steel : COL.white;
  if (polyDist(x, y, CAP) <= 0) return COL.steel;
  for (const w of WAVES) if (arcDist(x, y, w) <= w.half + ow * 0.7) return COL.outline;
  if (polyDist(x, y, RIM) <= ow || polyDist(x, y, CONE) <= ow || polyDist(x, y, CAP) <= ow) return COL.outline;
  return null;
}

/** Renderiza el logo a size×size RGBA con supersampling n×n. */
function renderLogo(size) {
  const px = new Uint8ClampedArray(size * size * 4);
  const n = size <= 48 ? 6 : 3;
  const scale = 128 / size;
  const ow = Math.max(4, scale * 0.9);
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let sy = 0; sy < n; sy++) {
        for (let sx = 0; sx < n; sx++) {
          const c = sample((i + (sx + 0.5) / n) * scale, (j + (sy + 0.5) / n) * scale, ow);
          if (c) { r += c[0]; g += c[1]; b += c[2]; a++; }
        }
      }
      const o = (j * size + i) * 4;
      if (a) { px[o] = r / a; px[o + 1] = g / a; px[o + 2] = b / a; px[o + 3] = (255 * a) / (n * n); }
    }
  }
  return px;
}

// ---------- PNG ----------
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function encodePng(w, h, rgba) {
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (w * 4 + 1)] = 0;
    Buffer.from(rgba.buffer, rgba.byteOffset + y * w * 4, w * 4).copy(raw, y * (w * 4 + 1) + 1);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; ihdr[9] = 6; // 8 bits, RGBA
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))
  ]);
}

// ---------- Piezas gráficas de tienda ----------
function renderTile(w, h, logoSize) {
  const px = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const t = (x / w + y / h) / 2;
      const o = (y * w + x) * 4;
      for (let k = 0; k < 3; k++) px[o + k] = COL.bg[k] + (COL.surface[k] - COL.bg[k]) * t;
      px[o + 3] = 255;
    }
  }
  // Franja naranja inferior
  for (let y = h - Math.max(6, Math.round(h * 0.03)); y < h; y++) {
    for (let x = 0; x < w; x++) {
      const o = (y * w + x) * 4;
      px[o] = COL.orange[0]; px[o + 1] = COL.orange[1]; px[o + 2] = COL.orange[2];
    }
  }
  const logo = renderLogo(logoSize);
  const ox = Math.round((w - logoSize) / 2), oy = Math.round((h - logoSize) / 2);
  for (let y = 0; y < logoSize; y++) {
    for (let x = 0; x < logoSize; x++) {
      const s = (y * logoSize + x) * 4, d = ((y + oy) * w + x + ox) * 4;
      const a = logo[s + 3] / 255;
      for (let k = 0; k < 3; k++) px[d + k] = logo[s + k] * a + px[d + k] * (1 - a);
    }
  }
  return px;
}

function write(rel, data) {
  const p = join(ROOT, rel);
  mkdirSync(dirname(p), { recursive: true });
  writeFileSync(p, data);
  console.log('✔', rel);
}

for (const s of [16, 32, 48, 128]) write(`src/icons/icon${s}.png`, encodePng(s, s, renderLogo(s)));
write('store/logo-300x300.png', encodePng(300, 300, renderLogo(300)));
write('store/promo-small-440x280.png', encodePng(440, 280, renderTile(440, 280, 180)));
write('store/promo-marquee-1400x560.png', encodePng(1400, 560, renderTile(1400, 560, 380)));
