/* ChalaMedia — controlador de <video>/<audio>. IIFE idempotente: inyectar varias veces no duplica nada. */
(() => {
  'use strict';

  const KEY = '__chalaMediaController';
  const VERSION = 2;
  if (globalThis[KEY] && globalThis[KEY].version === VERSION) return;

  const RATE_MIN = 0.5;
  const RATE_MAX = 3;

  function collect(root, out, seen) {
    if (!root || seen.has(root)) return;
    seen.add(root);
    let nodes;
    try { nodes = root.querySelectorAll('*'); } catch { return; }
    for (const node of nodes) {
      const tag = node.tagName;
      if (tag === 'VIDEO' || tag === 'AUDIO') out.push(node);
      // Solo Shadow Roots abiertos (los cerrados no son accesibles).
      if (node.shadowRoot) collect(node.shadowRoot, out, seen);
    }
  }

  function findMedia() {
    const out = [];
    collect(document, out, new Set());
    return out;
  }

  function area(el) {
    try {
      const r = el.getBoundingClientRect();
      return Math.max(0, r.width) * Math.max(0, r.height);
    } catch { return 0; }
  }

  function hasSource(el) {
    if (el.readyState > 0 || Boolean(el.currentSrc) || Boolean(el.src) || Boolean(el.srcObject)) return true;
    try {
      return Boolean(el.querySelector && el.querySelector('source[src]'));
    } catch {
      return false;
    }
  }

  function isVisible(el) {
    if (el.tagName === 'AUDIO') return true;
    if (area(el) <= 0) return false;
    if (typeof globalThis.getComputedStyle === 'function') {
      try {
        const cs = globalThis.getComputedStyle(el);
        if (cs && (cs.display === 'none' || cs.visibility === 'hidden' || cs.visibility === 'collapse' || Number(cs.opacity) === 0)) {
          return false;
        }
      } catch { /* sin estilo accesible */ }
    }
    return true;
  }

  function score(el) {
    const playing = !el.paused && !el.ended;
    const visible = isVisible(el);
    const audible = playing && !el.muted && (el.volume === undefined || el.volume > 0);
    const hasDur = Number.isFinite(el.duration) && el.duration > 0;
    const px = Math.min(Math.round(area(el)), 9e6);
    return (visible ? 1e12 : 0) +
      (audible ? 1e11 : 0) +
      (playing ? 1e10 : 0) +
      (el.readyState > 0 ? 1e8 : 0) +
      (hasDur ? 1e7 : 0) +
      px;
  }

  function pickActive() {
    const list = findMedia().filter(hasSource);
    if (list.length === 0) return null;
    return list.reduce((best, el) => (score(el) > score(best) ? el : best));
  }

  function snapshot(el) {
    if (!el) return { hasMedia: false, score: -1 };
    const isVideo = el.tagName === 'VIDEO';
    const pipSupported = Boolean(
      isVideo && document.pictureInPictureEnabled && !el.disablePictureInPicture &&
      typeof el.requestPictureInPicture === 'function'
    );
    return {
      hasMedia: true,
      score: score(el),
      kind: isVideo ? 'video' : 'audio',
      paused: Boolean(el.paused),
      muted: Boolean(el.muted),
      ended: Boolean(el.ended),
      currentTime: Number.isFinite(el.currentTime) ? el.currentTime : 0,
      duration: Number.isFinite(el.duration) ? el.duration : null,
      rate: el.playbackRate,
      pipSupported,
      pipActive: document.pictureInPictureElement === el
    };
  }

  function clampRate(v) {
    const n = Number(v);
    if (!Number.isFinite(n)) return 1;
    return Math.round(Math.min(RATE_MAX, Math.max(RATE_MIN, n)) * 100) / 100;
  }

  async function togglePip(el) {
    if (document.pictureInPictureElement === el) {
      await document.exitPictureInPicture();
      return null;
    }
    if (el.tagName !== 'VIDEO' || !document.pictureInPictureEnabled ||
        el.disablePictureInPicture || typeof el.requestPictureInPicture !== 'function') {
      return 'pip-unsupported';
    }
    try {
      await el.requestPictureInPicture();
      return null;
    } catch (err) {
      return err && err.name === 'NotAllowedError' ? 'pip-gesture' : 'pip-unsupported';
    }
  }

  function mapPlayError(err) {
    const name = err && err.name;
    if (name === 'NotAllowedError') return 'play-blocked';
    if (name === 'AbortError') return 'play-aborted';
    if (name === 'NotSupportedError') return 'media-unsupported';
    return name || 'failed';
  }

  async function run(action, value) {
    const el = pickActive();
    if (!el) return { hasMedia: false, score: -1 };
    let error = null;
    let detail = '';
    try {
      switch (action) {
        case 'state':
          break;
        case 'play':
          await el.play();
          break;
        case 'pause':
          el.pause();
          break;
        case 'toggle':
          if (el.paused || el.ended) await el.play(); else el.pause();
          break;
        case 'seek': {
          const delta = Number(value) || 0;
          const cur = Number.isFinite(el.currentTime) ? el.currentTime : 0;
          const max = Number.isFinite(el.duration) ? el.duration : Infinity;
          el.currentTime = Math.min(max, Math.max(0, cur + delta));
          break;
        }
        case 'rate':
          el.playbackRate = clampRate(value);
          break;
        case 'pip':
          error = await togglePip(el);
          break;
        default:
          error = 'unknown-action';
      }
    } catch (err) {
      error = (action === 'toggle' || action === 'play') ? mapPlayError(err) : ((err && err.name) || 'failed');
      detail = err && err.message ? String(err.message) : '';
    }
    const snap = snapshot(el);
    if (error) {
      snap.error = error;
      if (detail) snap.detail = detail;
    }
    return snap;
  }

  globalThis[KEY] = Object.freeze({ version: VERSION, run });
})();
