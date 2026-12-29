// Suite integral de ChalaMedia (node:assert, sin dependencias). Uso: npm test
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { inflateRawSync } from 'node:zlib';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const p = (...a) => join(ROOT, ...a);
const read = (...a) => readFileSync(p(...a), 'utf8');
const json = (...a) => JSON.parse(read(...a));

let passed = 0, failed = 0;
const pending = [];
function test(name, fn) { pending.push({ name, fn }); }

function walk(dir, acc = []) {
  for (const n of readdirSync(dir)) {
    if (['node_modules', '.git', 'build', 'paquetes'].includes(n)) continue;
    const f = join(dir, n);
    statSync(f).isDirectory() ? walk(f, acc) : acc.push(f);
  }
  return acc;
}

// ---------- Estructura ----------
const REQUIRED = [
  '.github/workflows/build.yml', 'dist/README.md', 'dist/version', 'docs/README.md', 'docs/index.html',
  'src/manifest.json', 'src/background.js', 'src/config.js', 'src/_locales/es/messages.json', 'src/_locales/en/messages.json',
  'src/icons/icon.svg', 'src/icons/icon16.png', 'src/icons/icon32.png', 'src/icons/icon48.png', 'src/icons/icon128.png',
  'src/content/media-controller.js', 'src/popup/index.html', 'src/popup/styles.css', 'src/popup/app.js',
  'store/ficha-tienda.md', 'store/ficha-chrome-web-store.md', 'store/ficha-firefox-amo.md', 'store/README-activos.md',
  'store/logo-300x300.png', 'tests/verify.mjs', 'tools/generate-icons.mjs', 'tools/make-mv3.mjs', 'tools/make-mv3.sh',
  'tools/make-clean.sh', '.gitignore', 'LICENSE.txt', 'package.json', 'PRIVACY.md', 'README.md'
];
test('estructura: todos los archivos requeridos existen', () => {
  for (const f of REQUIRED) assert.ok(existsSync(p(f)), `falta ${f}`);
});

test('package.json: scripts, engines, 0 dependencias', () => {
  const pkg = json('package.json');
  assert.equal(pkg.type, 'module');
  assert.match(pkg.engines.node, />=\s*22/);
  for (const s of ['build', 'icons', 'test', 'clean']) assert.ok(pkg.scripts[s], `script ${s}`);
  assert.equal(pkg.dependencies, undefined);
  assert.equal(pkg.devDependencies, undefined);
});

test('versión única: dist/version == manifest == package.json', () => {
  const v = read('dist', 'version').trim();
  assert.equal(v, '1.0.1');
  assert.equal(json('src/manifest.json').version, v);
  assert.equal(json('package.json').version, v);
});

test('.gitignore cubre artefactos y secretos', () => {
  const g = read('.gitignore');
  for (const e of ['/dist/build/', '/store/paquetes/', '.env', '*.pem', '*.key', 'credentials*.json']) assert.ok(g.includes(e), e);
});

// ---------- Sintaxis ----------
test('sintaxis: node --check en todos los .js/.mjs', () => {
  const files = walk(ROOT).filter((f) => /\.(m?js)$/.test(f));
  assert.ok(files.length >= 7);
  for (const f of files) {
    const r = spawnSync(process.execPath, ['--check', f], { encoding: 'utf8' });
    assert.equal(r.status, 0, `${relative(ROOT, f)}: ${r.stderr}`);
  }
});

test('sin dependencias externas en código (imports solo node:/relativos)', () => {
  for (const f of walk(ROOT).filter((x) => x.endsWith('.mjs'))) {
    for (const m of readFileSync(f, 'utf8').matchAll(/from\s+'([^']+)'/g)) {
      assert.ok(m[1].startsWith('node:') || m[1].startsWith('.'), `${relative(ROOT, f)} importa ${m[1]}`);
    }
  }
});

// ---------- i18n ----------
test('i18n: mismas claves ES/EN, descripciones <= 132', () => {
  const es = json('src/_locales/es/messages.json'), en = json('src/_locales/en/messages.json');
  assert.deepEqual(Object.keys(es).sort(), Object.keys(en).sort());
  for (const [lang, m] of [['es', es], ['en', en]]) {
    assert.ok(m.extDescription.message.length <= 132, `${lang} descripción ${m.extDescription.message.length}`);
    assert.ok(m.extName.message.length <= 45);
    for (const [k, v] of Object.entries(m)) assert.ok(v.message && v.message.trim(), `${lang}.${k} vacío`);
  }
});

test('i18n: toda clave usada existe', () => {
  const keys = new Set(Object.keys(json('src/_locales/es/messages.json')));
  const used = new Set();
  const html = read('src/popup/index.html');
  for (const m of html.matchAll(/data-i18n(?:-title)?="(\w+)"/g)) used.add(m[1]);
  for (const m of read('src/popup/app.js').matchAll(/\bt\('(\w+)'\)|showStatus\('(\w+)'\)/g)) used.add(m[1] || m[2]);
  for (const m of read('src/manifest.json').matchAll(/__MSG_(\w+)__/g)) used.add(m[1]);
  for (const k of [
    'errNoMedia', 'errRestricted', 'errPipUnsupported', 'errPipGesture',
    'errPlayBlocked', 'errPlayAborted', 'errMediaUnsupported', 'errGeneric',
    'statusPaused', 'statusSilent'
  ]) used.add(k);
  for (const k of used) assert.ok(keys.has(k), `clave i18n inexistente: ${k}`);
});

// ---------- Manifest ----------
test('manifest MV3: permisos, popup, commands, locale', () => {
  const m = json('src/manifest.json');
  assert.equal(m.manifest_version, 3);
  assert.deepEqual([...m.permissions].sort(), ['scripting', 'storage', 'tabs']);
  assert.equal(m.default_locale, 'es');
  assert.equal(m.action.default_popup, 'popup/index.html');
  assert.equal(m.background.service_worker, 'background.js');
  for (const c of ['toggle-play', 'toggle-pip', 'mute-others']) assert.ok(m.commands[c]?.description, c);
  assert.equal(Object.keys(m.commands).length <= 4, true);
  const refs = [m.background.service_worker, m.action.default_popup, ...Object.values(m.icons), ...Object.values(m.action.default_icon)];
  for (const r of refs) assert.ok(existsSync(p('src', r)), `referencia rota: ${r}`);
});

test('popup: HTML referencia scripts/estilos existentes y sin innerHTML', () => {
  const html = read('src/popup/index.html');
  for (const m of html.matchAll(/(?:src|href)="([^"]+)"/g)) assert.ok(existsSync(p('src/popup', m[1])), m[1]);
  assert.ok(!/innerHTML|eval\(|new Function/.test(read('src/popup/app.js') + read('src/background.js')));
  assert.ok(!/<script>[^<]/.test(html), 'sin scripts inline');
  assert.ok(!/https?:\/\/[^"' ]+\.(js|css)/.test(html), 'sin recursos remotos');
});

test('paleta: CSS y config usan los colores de marca', () => {
  const css = read('src/popup/styles.css').toUpperCase();
  for (const c of ['#0B0B0E', '#121216', '#1C1C22', '#2A2A32', '#3F3F46', '#A1A1AA', '#F97316', '#EA580C', '#FB923C', '#FFFFFF', '#F4F4F5']) {
    assert.ok(css.includes(c), `CSS sin ${c}`);
  }
  assert.ok(read('src/popup/styles.css').includes('width: 360px'));
});

test('iconos PNG: firma y dimensiones correctas', () => {
  for (const s of [16, 32, 48, 128]) {
    const b = readFileSync(p(`src/icons/icon${s}.png`));
    assert.equal(b.subarray(1, 4).toString(), 'PNG');
    assert.equal(b.readUInt32BE(16), s);
    assert.equal(b.readUInt32BE(20), s);
  }
  const l = readFileSync(p('store/logo-300x300.png'));
  assert.equal(l.readUInt32BE(16), 300);
  assert.ok(read('src/icons/icon.svg').includes('#F97316'));
});

// ---------- config.js ----------
function loadConfig() {
  const ctx = { URL };
  ctx.globalThis = ctx;
  vm.runInNewContext(read('src/config.js'), ctx);
  return ctx.ChalaConfig;
}
test('config: isRestrictedUrl, clampRate, presets', () => {
  const C = loadConfig();
  for (const u of ['chrome://extensions', 'edge://settings', 'about:blank', 'moz-extension://x', 'https://chromewebstore.google.com/x', '', undefined]) {
    assert.equal(C.isRestrictedUrl(u), true, String(u));
  }
  for (const u of ['https://example.com', 'http://localhost:3000/a']) assert.equal(C.isRestrictedUrl(u), false, u);
  assert.equal(C.clampRate(9), 3);
  assert.equal(C.clampRate(0.1), 0.5);
  assert.equal(C.clampRate('abc'), 1);
  assert.deepEqual([...C.SPEED_PRESETS], [1, 1.25, 1.5, 2]);
  assert.deepEqual([...C.SEEK_STEPS], [5, 10]);
  assert.equal(C.SUITE.length, 8);
  assert.equal(C.hostOf('https://a.b.com/x'), 'a.b.com');
});

// ---------- Control de media (DOM simulado) ----------
function fakeMedia(tag, o = {}) {
  const el = {
    tagName: tag, paused: true, ended: false, muted: false, volume: 1,
    readyState: 4, currentSrc: 'x', src: 'x', srcObject: null, currentTime: 20, duration: 100,
    playbackRate: 1, shadowRoot: null, disablePictureInPicture: false, w: 640, h: 360, style: {}, ...o,
    getBoundingClientRect() { return { width: this.w, height: this.h }; },
    querySelector() { return null; },
    async play() {
      if (this.playError) {
        const e = new Error(this.playErrorMessage || 'play failed');
        e.name = this.playError;
        throw e;
      }
      this.paused = false;
      this.ended = false;
    },
    pause() { this.paused = true; },
    async requestPictureInPicture() { if (this.pipError) { const e = new Error('x'); e.name = this.pipError; throw e; } doc.pictureInPictureElement = this; }
  };
  return el;
}
let doc;
function loadController(elements, extra = {}) {
  doc = {
    pictureInPictureEnabled: true, pictureInPictureElement: null,
    querySelectorAll: () => elements,
    async exitPictureInPicture() { doc.pictureInPictureElement = null; }, ...extra
  };
  const ctx = {
    document: doc,
    getComputedStyle: (el) => ({
      display: (el.style && el.style.display) || 'block',
      visibility: (el.style && el.style.visibility) || 'visible',
      opacity: (el.style && el.style.opacity != null) ? String(el.style.opacity) : '1'
    })
  };
  ctx.globalThis = ctx;
  const code = read('src/content/media-controller.js');
  vm.runInNewContext(code, ctx);
  return { ctx, code };
}

test('media-controller: idempotente y sin media', async () => {
  const { ctx, code } = loadController([]);
  const first = ctx.__chalaMediaController;
  vm.runInNewContext(code, ctx);
  assert.equal(ctx.__chalaMediaController, first, 're-inyección no reemplaza el controlador');
  assert.equal((await first.run('state')).hasMedia, false);
});

test('media-controller: play/pausa, seek, velocidad, selección del reproductor activo', async () => {
  const small = fakeMedia('VIDEO', { w: 100, h: 50 });
  const big = fakeMedia('VIDEO');
  const { ctx } = loadController([small, big]);
  const c = ctx.__chalaMediaController;
  let s = await c.run('state');
  assert.equal(s.kind, 'video');
  assert.equal(s.score > 0, true);
  await c.run('toggle');
  assert.equal(big.paused, false, 'actúa sobre el video más grande');
  assert.equal(small.paused, true);
  big.paused = true;
  const playingSmall = fakeMedia('AUDIO');
  playingSmall.paused = false;
  const { ctx: ctx2 } = loadController([big, playingSmall]);
  assert.equal((await ctx2.__chalaMediaController.run('state')).kind, 'audio', 'prefiere el que está sonando');

  big.paused = true;
  s = await c.run('seek', 10); assert.equal(big.currentTime, 30);
  await c.run('seek', -5); assert.equal(big.currentTime, 25);
  await c.run('seek', -999); assert.equal(big.currentTime, 0);
  await c.run('seek', 9999); assert.equal(big.currentTime, 100);
  s = await c.run('rate', 1.5); assert.equal(big.playbackRate, 1.5); assert.equal(s.rate, 1.5);
  await c.run('rate', 10); assert.equal(big.playbackRate, 3);
  await c.run('rate', 0.1); assert.equal(big.playbackRate, 0.5);
});

test('media-controller: Picture-in-Picture seguro (entrar, salir, sin soporte, sin gesto)', async () => {
  const v = fakeMedia('VIDEO');
  const { ctx } = loadController([v]);
  const c = ctx.__chalaMediaController;
  let s = await c.run('pip'); assert.equal(s.pipActive, true); assert.equal(s.error, undefined);
  s = await c.run('pip'); assert.equal(s.pipActive, false);

  const noPip = fakeMedia('VIDEO', { disablePictureInPicture: true });
  s = await loadController([noPip]).ctx.__chalaMediaController.run('pip');
  assert.equal(s.error, 'pip-unsupported');

  const audio = fakeMedia('AUDIO');
  s = await loadController([audio]).ctx.__chalaMediaController.run('pip');
  assert.equal(s.error, 'pip-unsupported');

  const gesture = fakeMedia('VIDEO', { pipError: 'NotAllowedError' });
  s = await loadController([gesture]).ctx.__chalaMediaController.run('pip');
  assert.equal(s.error, 'pip-gesture');
});

test('media-controller: recorre Shadow Roots abiertos', async () => {
  const inner = fakeMedia('VIDEO');
  const host = { tagName: 'DIV', shadowRoot: { querySelectorAll: () => [inner] } };
  const { ctx } = loadController([host]);
  assert.equal((await ctx.__chalaMediaController.run('state')).hasMedia, true);
});

test('media-controller: ignora vacíos/ocultos, prioriza audio/tamaño, acciones y errores', async () => {
  const empty = fakeMedia('VIDEO', { readyState: 0, currentSrc: '', src: '' });
  assert.equal((await loadController([empty]).ctx.__chalaMediaController.run('state')).hasMedia, false);

  const hidden = fakeMedia('VIDEO', { paused: false, w: 1280, h: 720, style: { display: 'none' } });
  const zeroArea = fakeMedia('VIDEO', { paused: false, w: 0, h: 0 });
  const visible = fakeMedia('VIDEO', { paused: true, w: 640, h: 360 });
  const { ctx: cVis } = loadController([hidden, zeroArea, visible]);
  await cVis.__chalaMediaController.run('play');
  assert.equal(visible.paused, false);
  assert.equal(hidden.paused, false);
  await cVis.__chalaMediaController.run('pause');
  assert.equal(visible.paused, true);

  const mutedPlaying = fakeMedia('VIDEO', { paused: false, muted: true, w: 1920, h: 1080 });
  const audiblePlaying = fakeMedia('VIDEO', { paused: false, muted: false, w: 640, h: 360 });
  const { ctx: cAud } = loadController([mutedPlaying, audiblePlaying]);
  assert.equal((await cAud.__chalaMediaController.run('state')).muted, false);

  const hd = fakeMedia('VIDEO', { w: 1280, h: 720, playbackRate: 1.25 });
  const fhd = fakeMedia('VIDEO', { w: 1920, h: 1080, playbackRate: 1.5 });
  const { ctx: cRes } = loadController([hd, fhd]);
  assert.equal((await cRes.__chalaMediaController.run('state')).rate, 1.5);

  const ended = fakeMedia('VIDEO', { paused: false, ended: true });
  await loadController([ended]).ctx.__chalaMediaController.run('toggle');
  assert.equal(ended.ended, false);
  assert.equal(ended.paused, false);

  const nanSeek = fakeMedia('VIDEO', { currentTime: Number.NaN });
  await loadController([nanSeek]).ctx.__chalaMediaController.run('seek', 5);
  assert.equal(nanSeek.currentTime, 5);

  for (const [name, expected] of [
    ['NotAllowedError', 'play-blocked'],
    ['AbortError', 'play-aborted'],
    ['NotSupportedError', 'media-unsupported']
  ]) {
    const blocked = fakeMedia('VIDEO', { playError: name, playErrorMessage: `msg:${name}` });
    const res = await loadController([blocked]).ctx.__chalaMediaController.run('toggle');
    assert.equal(res.error, expected);
    assert.equal(res.detail, `msg:${name}`);
  }
});

test('background.js: sin undefined en executeScript, radar con media en pausa y tab-closed', async () => {
  const tabsData = [
    { id: 1, windowId: 10, url: 'https://video.example/watch', title: 'Video', active: true, audible: false, mutedInfo: { muted: false } },
    { id: 2, windowId: 10, url: 'https://docs.example/', title: 'Docs', active: false, audible: false, mutedInfo: { muted: false } }
  ];
  const videoEl = fakeMedia('VIDEO', { paused: false });
  const { ctx: pageCtx } = loadController([videoEl]);
  const storageData = {};
  let msgHandler = null;
  let cmdHandler = null;
  let failAllFramesOnce = true;

  const chromeMock = {
    storage: {
      local: {
        async get(k) { return { [k]: storageData[k] }; },
        async set(obj) { Object.assign(storageData, obj); }
      }
    },
    tabs: {
      async query(q) {
        if (q && q.active) return tabsData.filter((t) => t.active);
        return tabsData;
      },
      async get(id) {
        const found = tabsData.find((t) => t.id === id);
        if (!found) throw new Error('No tab with id');
        return found;
      },
      async update(id, patch) {
        const found = tabsData.find((t) => t.id === id);
        if (!found) throw new Error('No tab with id');
        if (patch.muted != null) found.mutedInfo = { muted: patch.muted };
        return found;
      }
    },
    windows: { async update() {} },
    scripting: {
      async executeScript(opts) {
        if (opts.args) {
          for (const a of opts.args) {
            assert.notEqual(a, undefined, 'executeScript args no debe contener undefined');
          }
        }
        if (opts.target.allFrames && failAllFramesOnce) {
          failAllFramesOnce = false;
          throw new Error('Cannot access contents of frame');
        }
        if (opts.target.tabId !== 1) return [{ frameId: 0, result: { hasMedia: false, score: -1 } }];
        if (opts.files) return [{ frameId: 0, result: null }];
        pageCtx.__execArgs = opts.args || [];
        const fn = vm.runInNewContext(`(${opts.func.toString()})`, pageCtx);
        const res = await fn(...pageCtx.__execArgs);
        return [{ frameId: 0, result: res }];
      }
    },
    runtime: {
      onMessage: { addListener(fn) { msgHandler = fn; } }
    },
    commands: {
      onCommand: { addListener(fn) { cmdHandler = fn; } }
    }
  };

  const bgCtx = { URL, chrome: chromeMock };
  bgCtx.globalThis = bgCtx;
  vm.runInNewContext(read('src/config.js'), bgCtx);
  vm.runInNewContext(read('src/background.js'), bgCtx);

  const sendMsg = (msg) => new Promise((resolve) => msgHandler(msg, {}, resolve));

  let res = await sendMsg({ type: 'media', tabId: 1, action: 'toggle' });
  assert.equal(res.ok, true);
  assert.equal(res.state.paused, true);

  res = await sendMsg({ type: 'media', tabId: 1, action: 'pip' });
  assert.equal(res.ok, true);
  assert.equal(res.state.pipActive, true);

  const list = await sendMsg({ type: 'listTabs', targetId: 1 });
  assert.equal(list.ok, true);
  assert.equal(list.tabs.some((t) => t.id === 1 && t.paused === true && t.hasMedia === true), true);
  assert.equal(list.tabs.some((t) => t.id === 2), false);

  cmdHandler('toggle-play');
  await new Promise((r) => setTimeout(r, 15));
  assert.equal(videoEl.paused, false);

  const closed = await sendMsg({ type: 'media', tabId: 999, action: 'state' });
  assert.equal(closed.ok, false);
  assert.equal(closed.error, 'tab-closed');
});

test('background.js: lógica de mensajería, atajos e inyección idempotente', () => {
  const src = read('src/background.js');
  for (const k of ['isRestrictedUrl', 'content/media-controller.js', 'onCommand', 'toggle-play', 'toggle-pip', 'mute-others', 'allFrames', 'listTabs', 'muteOthers']) {
    assert.ok(src.includes(k), `background.js sin ${k}`);
  }
});

// ---------- Paquetes ----------
function readZip(file) {
  const buf = readFileSync(file);
  let e = buf.length - 22;
  while (e >= 0 && buf.readUInt32LE(e) !== 0x06054b50) e--;
  assert.ok(e >= 0, 'EOCD no encontrado');
  const total = buf.readUInt16LE(e + 10);
  let off = buf.readUInt32LE(e + 16);
  const out = new Map();
  for (let i = 0; i < total; i++) {
    assert.equal(buf.readUInt32LE(off), 0x02014b50);
    const method = buf.readUInt16LE(off + 10), crc = buf.readUInt32LE(off + 16), csize = buf.readUInt32LE(off + 20);
    const nlen = buf.readUInt16LE(off + 28), xlen = buf.readUInt16LE(off + 30), clen = buf.readUInt16LE(off + 32);
    const lho = buf.readUInt32LE(off + 42);
    const name = buf.subarray(off + 46, off + 46 + nlen).toString('utf8');
    const ds = lho + 30 + buf.readUInt16LE(lho + 26) + buf.readUInt16LE(lho + 28);
    const raw = buf.subarray(ds, ds + csize);
    const data = method === 8 ? inflateRawSync(raw) : raw;
    out.set(name, { data, crc });
    off += 46 + nlen + xlen + clen;
  }
  return out;
}

const MOJIBAKE_RE = /\u00C3|\u00C2|\u00F0\u0178|\u00E2\u0153|\u00E2\u20AC|\u00E2\u2013|\uFFFD/;

test('codificación UTF-8: sin BOM ni secuencias mojibake', () => {
  for (const f of walk(ROOT).filter((x) => !x.endsWith('.png'))) {
    const buf = readFileSync(f);
    assert.ok(!(buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf), `BOM UTF-8 en ${relative(ROOT, f)}`);
    const text = buf.toString('utf8');
    assert.ok(!MOJIBAKE_RE.test(text), `mojibake detectado en ${relative(ROOT, f)}`);
  }
});

test('build: genera los 3 ZIP con manifests correctos', () => {
  const r = spawnSync(process.execPath, [p('tools/make-mv3.mjs')], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const v = read('dist/version').trim();
  const must = ['manifest.json', 'background.js', 'config.js', 'content/media-controller.js', 'popup/index.html', 'popup/app.js',
    'popup/styles.css', '_locales/es/messages.json', '_locales/en/messages.json', 'icons/icon16.png', 'icons/icon128.png'];

  for (const kind of ['chromium', 'edge', 'firefox']) {
    const file = p('store/paquetes', `ChalaMedia_${v}.${kind}.zip`);
    assert.ok(existsSync(file), `falta ${kind}.zip`);
    const z = readZip(file);
    for (const m of must) assert.ok(z.has(m), `${kind}: falta ${m}`);
    assert.ok(!z.has('icons/icon.svg'));
    for (const [n, e] of z) {
      assert.ok(!n.includes('\\') && !n.startsWith('/'), n);
      if (!n.endsWith('.png')) {
        assert.ok(!MOJIBAKE_RE.test(e.data.toString('utf8')), `${kind}: mojibake en ${n}`);
      }
    }
    const manifest = JSON.parse(z.get('manifest.json').data.toString('utf8'));
    assert.equal(manifest.version, v);
    if (kind === 'firefox') {
      assert.equal(manifest.browser_specific_settings.gecko.id, 'chalamedia@chaladev.site');
      assert.equal(manifest.browser_specific_settings.gecko.strict_min_version, '113.0');
      assert.ok(manifest.background.scripts.includes('background.js'));
      assert.equal(manifest.background.scripts.at(-1), 'background.js');
      assert.equal(manifest.background.service_worker, undefined);
      assert.equal(manifest.action.default_popup, 'popup/index.html');
    } else {
      assert.equal(manifest.background.service_worker, 'background.js');
      assert.equal(manifest.browser_specific_settings, undefined);
    }
  }
  assert.ok(existsSync(p('dist/build/ChalaMedia.chromium/manifest.json')));
});

// ---------- Ejecución ----------
for (const { name, fn } of pending) {
  try { await fn(); passed++; console.log(`  ✔ ${name}`); }
  catch (err) { failed++; console.error(`  ✘ ${name}\n    ${err.message}`); }
}
console.log(`\n${passed} OK, ${failed} fallos`);
process.exit(failed ? 1 : 0);
