/* ChalaMedia — service worker (Chromium) / background script (Firefox). */
if (typeof importScripts === 'function') importScripts('config.js');

(() => {
  'use strict';

  const C = globalThis.ChalaConfig;
  const api = globalThis.chrome;

  // ---------- Almacenamiento ----------
  async function getSettings() {
    const k = C.STORAGE_KEYS.settings;
    const res = await api.storage.local.get(k);
    return { ...C.DEFAULT_SETTINGS, ...(res[k] || {}) };
  }

  async function setSettings(patch) {
    const next = { ...(await getSettings()), ...patch };
    await api.storage.local.set({ [C.STORAGE_KEYS.settings]: next });
    return next;
  }

  async function getRate(host) {
    if (!host) return null;
    const k = C.STORAGE_KEYS.rates;
    const res = await api.storage.local.get(k);
    const v = (res[k] || {})[host];
    return typeof v === 'number' ? v : null;
  }

  async function saveRate(host, rate) {
    if (!host) return;
    const k = C.STORAGE_KEYS.rates;
    const res = await api.storage.local.get(k);
    const rates = { ...(res[k] || {}) };
    if (rate === 1) delete rates[host]; else rates[host] = rate;
    await api.storage.local.set({ [k]: rates });
  }

  // ---------- Pestañas ----------
  function describeTab(t) {
    return {
      id: t.id,
      windowId: t.windowId,
      title: t.title || t.url || '',
      host: C.hostOf(t.url || ''),
      favIconUrl: t.favIconUrl || '',
      audible: Boolean(t.audible),
      muted: Boolean(t.mutedInfo && t.mutedInfo.muted),
      active: Boolean(t.active),
      restricted: C.isRestrictedUrl(t.url || '')
    };
  }

  async function listMediaTabs() {
    const tabs = await api.tabs.query({});
    return tabs
      .filter((t) => t.audible || (t.mutedInfo && t.mutedInfo.muted))
      .map(describeTab);
  }

  async function activeTab() {
    const [t] = await api.tabs.query({ active: true, currentWindow: true });
    return t || null;
  }

  async function focusTab(tabId) {
    const t = await api.tabs.update(tabId, { active: true });
    if (t && t.windowId != null) await api.windows.update(t.windowId, { focused: true });
  }

  async function toggleMute(tabId) {
    const t = await api.tabs.get(tabId);
    const muted = !(t.mutedInfo && t.mutedInfo.muted);
    await api.tabs.update(tabId, { muted });
    return muted;
  }

  // Silencia todas las pestañas con sonido salvo `exceptTabId`; si ya no queda ninguna, reactiva las silenciadas.
  async function muteOthers(exceptTabId) {
    const tabs = (await api.tabs.query({})).filter((t) => t.id !== exceptTabId);
    const toMute = tabs.filter((t) => t.audible && !(t.mutedInfo && t.mutedInfo.muted));
    const mute = toMute.length > 0;
    const targets = mute ? toMute : tabs.filter((t) => t.mutedInfo && t.mutedInfo.muted);
    await Promise.all(targets.map((t) => api.tabs.update(t.id, { muted: mute })));
    return { muted: mute, count: targets.length };
  }

  // ---------- Control de media (inyección idempotente) ----------
  async function ensureInjected(tabId) {
    await api.scripting.executeScript({
      target: { tabId, allFrames: true },
      files: ['content/media-controller.js']
    });
  }

  function runInPage(action, value) {
    const ctl = globalThis.__chalaMediaController;
    return ctl ? ctl.run(action, value) : { hasMedia: false, score: -1 };
  }

  async function mediaCommand(tabId, action, value, applyRemembered) {
    const tab = await api.tabs.get(tabId);
    if (C.isRestrictedUrl(tab.url || '')) return { ok: false, error: 'restricted' };
    try {
      await ensureInjected(tabId);
      const probes = await api.scripting.executeScript({
        target: { tabId, allFrames: true },
        func: runInPage,
        args: ['state']
      });
      const best = probes
        .filter((r) => r && r.result && r.result.hasMedia)
        .sort((a, b) => b.result.score - a.result.score)[0];
      if (!best) return { ok: false, error: 'no-media' };

      const host = C.hostOf(tab.url || '');
      const settings = await getSettings();
      let act = action;
      let val = value;

      if (applyRemembered && action === 'state' && settings.rememberRate) {
        const saved = await getRate(host);
        if (saved !== null && saved !== best.result.rate) { act = 'rate'; val = saved; }
      }

      let state = best.result;
      if (act !== 'state') {
        const [res] = await api.scripting.executeScript({
          target: { tabId, frameIds: [best.frameId] },
          func: runInPage,
          args: [act, val]
        });
        state = (res && res.result) || state;
        if (state.error) return { ok: false, error: state.error, state };
        if (act === 'rate' && action === 'rate' && settings.rememberRate) {
          await saveRate(host, C.clampRate(val));
        }
      }
      return { ok: true, state, host, remembered: settings.rememberRate };
    } catch (err) {
      return { ok: false, error: 'failed', detail: String((err && err.message) || err) };
    }
  }

  // ---------- Mensajería con el popup ----------
  async function handle(msg) {
    switch (msg && msg.type) {
      case 'listTabs': {
        const [tabs, active, settings] = await Promise.all([listMediaTabs(), activeTab(), getSettings()]);
        return { ok: true, tabs, activeId: active ? active.id : null, activeTab: active ? describeTab(active) : null, settings };
      }
      case 'focus':
        await focusTab(msg.tabId);
        return { ok: true };
      case 'toggleMute':
        return { ok: true, muted: await toggleMute(msg.tabId) };
      case 'muteOthers':
        return { ok: true, ...(await muteOthers(msg.exceptTabId)) };
      case 'media':
        return mediaCommand(msg.tabId, msg.action, msg.value, Boolean(msg.applyRemembered));
      case 'setSettings':
        return { ok: true, settings: await setSettings(msg.patch || {}) };
      default:
        return { ok: false, error: 'unknown-message' };
    }
  }

  api.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    handle(msg).then(sendResponse, (err) => sendResponse({ ok: false, error: 'failed', detail: String((err && err.message) || err) }));
    return true;
  });

  // ---------- Atajos de teclado ----------
  async function onCommand(command) {
    const active = await activeTab();
    if (!active) return;
    if (command === 'toggle-play') {
      const r = await mediaCommand(active.id, 'toggle');
      if (!r.ok && r.error === 'no-media') {
        const audible = (await listMediaTabs()).find((t) => t.audible && !t.restricted);
        if (audible) await mediaCommand(audible.id, 'toggle');
      }
    } else if (command === 'toggle-pip') {
      await mediaCommand(active.id, 'pip');
    } else if (command === 'mute-others') {
      await muteOthers(active.id);
    }
  }

  api.commands.onCommand.addListener((command) => {
    onCommand(command).catch(() => { /* página restringida o sin media: sin efecto */ });
  });
})();
