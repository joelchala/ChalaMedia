/* ChalaMedia — controlador de <video>/<audio>. IIFE idempotente: inyectar varias veces no duplica nada. */
(() => {
  'use strict';

  const KEY = '__chalaMediaController';
  if (globalThis[KEY] && globalThis[KEY].version === 1) return;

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

  function score(el) {
    const playing = !el.paused && !el.ended;
    const usable = el.readyState > 0 || Boolean(el.currentSrc) || Boolean(el.src);
    return (playing ? 1e9 : 0) + (usable ? 1e6 : 0) + Math.min(area(el), 1e6) + (el.duration > 0 ? 1 : 0);
  }

  function pickActive() {
    const list = findMedia();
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

  async function run(action, value) {
    const el = pickActive();
    if (!el) return { hasMedia: false, score: -1 };
    let error = null;
    try {
      switch (action) {
        case 'state':
          break;
        case 'toggle':
          if (el.paused) await el.play(); else el.pause();
          break;
        case 'seek': {
          const delta = Number(value) || 0;
          const max = Number.isFinite(el.duration) ? el.duration : Infinity;
          el.currentTime = Math.min(max, Math.max(0, el.currentTime + delta));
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
      error = (err && err.name) || 'failed';
    }
    const snap = snapshot(el);
    if (error) snap.error = error;
    return snap;
  }

  globalThis[KEY] = Object.freeze({ version: 1, run });
})();
