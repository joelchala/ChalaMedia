// Compilador de ChalaMedia: genera dist/build/ChalaMedia.{chromium,firefox}/ y los ZIP de tienda. Sin dependencias.
// Uso: node tools/make-mv3.mjs [--clean]
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { deflateRawSync } from 'node:zlib';
import { dirname, join, posix, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(ROOT, 'src');
const BUILD = join(ROOT, 'dist', 'build');
const PACKS = join(ROOT, 'store', 'paquetes');
const GECKO_ID = 'chalamedia@chaladev.site';
const EXCLUDE = new Set(['icons/icon.svg']);

export function clean() {
  rmSync(BUILD, { recursive: true, force: true });
  rmSync(PACKS, { recursive: true, force: true });
}

function listFiles(dir) {
  const out = [];
  for (const name of readdirSync(dir).sort()) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...listFiles(p)); else out.push(p);
  }
  return out;
}

// ---------- ZIP (store/deflate) ----------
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

export function makeZip(entries) { // entries: [{ name, data: Buffer }]
  const DOS_TIME = 0, DOS_DATE = ((2026 - 1980) << 9) | (1 << 5) | 1; // fecha fija → ZIP reproducible
  const locals = [], centrals = [];
  let offset = 0;
  for (const { name, data } of entries) {
    const nameBuf = Buffer.from(name, 'utf8');
    const comp = deflateRawSync(data, { level: 9 });
    const crc = crc32(data);
    const lh = Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(0x0800, 6);
    lh.writeUInt16LE(8, 8); lh.writeUInt16LE(DOS_TIME, 10); lh.writeUInt16LE(DOS_DATE, 12);
    lh.writeUInt32LE(crc, 14); lh.writeUInt32LE(comp.length, 18); lh.writeUInt32LE(data.length, 22);
    lh.writeUInt16LE(nameBuf.length, 26); lh.writeUInt16LE(0, 28);
    locals.push(lh, nameBuf, comp);

    const ch = Buffer.alloc(46);
    ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6); ch.writeUInt16LE(0x0800, 8);
    ch.writeUInt16LE(8, 10); ch.writeUInt16LE(DOS_TIME, 12); ch.writeUInt16LE(DOS_DATE, 14);
    ch.writeUInt32LE(crc, 16); ch.writeUInt32LE(comp.length, 20); ch.writeUInt32LE(data.length, 24);
    ch.writeUInt16LE(nameBuf.length, 28); ch.writeUInt32LE(offset, 42);
    centrals.push(ch, nameBuf);
    offset += lh.length + nameBuf.length + comp.length;
  }
  const centralBuf = Buffer.concat(centrals);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(entries.length, 8); eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralBuf.length, 12); eocd.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, centralBuf, eocd]);
}

// ---------- Manifests por navegador ----------
export function chromiumManifest(base, version) {
  return { ...base, version };
}
export function firefoxManifest(base, version) {
  const m = { ...base, version };
  delete m.background;
  delete m.minimum_chrome_version;
  // Firefox MV3 usa scripts de fondo; config.js se carga antes que background.js.
  m.background = { scripts: ['config.js', 'background.js'] };
  m.browser_specific_settings = {
    gecko: {
      id: GECKO_ID,
      strict_min_version: '113.0',
      data_collection_permissions: { required: ['none'] }
    }
  };
  return m;
}

function emit(dirName, manifest) {
  const out = join(BUILD, dirName);
  rmSync(out, { recursive: true, force: true });
  cpSync(SRC, out, {
    recursive: true,
    filter: (p) => !EXCLUDE.has(relative(SRC, p).split(sep).join('/'))
  });
  writeFileSync(join(out, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
  return out;
}

function zipDir(dir, file) {
  const entries = listFiles(dir).map((p) => ({
    name: relative(dir, p).split(sep).join(posix.sep),
    data: readFileSync(p)
  }));
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, makeZip(entries));
  console.log('✔', relative(ROOT, file), `(${entries.length} archivos)`);
}

export function build() {
  const version = readFileSync(join(ROOT, 'dist', 'version'), 'utf8').trim();
  if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error(`dist/version inválida: "${version}"`);
  const base = JSON.parse(readFileSync(join(SRC, 'manifest.json'), 'utf8'));
  clean();

  const chromiumDir = emit('ChalaMedia.chromium', chromiumManifest(base, version));
  const firefoxDir = emit('ChalaMedia.firefox', firefoxManifest(base, version));

  zipDir(chromiumDir, join(PACKS, `ChalaMedia_${version}.chromium.zip`));
  zipDir(chromiumDir, join(PACKS, `ChalaMedia_${version}.edge.zip`));
  zipDir(firefoxDir, join(PACKS, `ChalaMedia_${version}.firefox.zip`));
  return version;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  if (process.argv.includes('--clean')) { clean(); console.log('✔ dist/build y store/paquetes limpiados'); }
  else {
    if (!existsSync(join(SRC, 'icons', 'icon128.png'))) {
      console.error('Faltan iconos PNG: ejecuta "npm run icons" primero.');
      process.exit(1);
    }
    console.log(`ChalaMedia v${build()} compilado.`);
  }
}
