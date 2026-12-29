/* ChalaMedia — popup. DOM seguro: todo se construye con createElement/textContent. */
(() => {
  'use strict';

  const C = globalThis.ChalaConfig;
  const api = globalThis.chrome;
  const $ = (id) => document.getElementById(id);
  const t = (key) => api.i18n.getMessage(key) || key;

  const state = {
    targetId: null,
    tabs: [],
    activeId: null,
    activeTab: null,
    applied: false,
    busy: false,
    draggingRate: false,
    actionErrorUntil: 0
  };
  let mediaSeq = 0;

  const send = (msg) => api.runtime.sendMessage(msg);

  function localize() {
    document.documentElement.lang = api.i18n.getUILanguage().startsWith('en') ? 'en' : 'es';
    for (const el of document.querySelectorAll('[data-i18n]')) el.textContent = t(el.dataset.i18n);
    for (const el of document.querySelectorAll('[data-i18n-title]')) el.title = t(el.dataset.i18nTitle);
    const playBtn = $('play');
    if (playBtn) playBtn.setAttribute('aria-label', t('playPause'));
  }

  function showStatus(key) {
    const el = $('status');
    el.hidden = !key;
    el.textContent = key ? t(key) : '';
  }

  const fmtRate = (r) => `${Number(r).toFixed(2)}x`;
  const errKey = (e) => ({
    'no-media': 'errNoMedia',
    restricted: 'errRestricted',
    'pip-unsupported': 'errPipUnsupported',
    'pip-gesture': 'errPipGesture',
    'play-blocked': 'errPlayBlocked',
    NotAllowedError: 'errPlayBlocked',
    'play-aborted': 'errPlayAborted',
    AbortError: 'errPlayAborted',
    'media-unsupported': 'errMediaUnsupported',
    NotSupportedError: 'errMediaUnsupported'
  })[e] || 'errGeneric';

  // ---------- Lista de pestañas ----------
  function favicon(tab) {
    if (tab.favIconUrl && /^(https?:|data:)/.test(tab.favIconUrl)) {
      const img = document.createElement('img');
      img.className = 'fav';
      img.alt = '';
      img.src = tab.favIconUrl;
      img.addEventListener('error', () => img.replaceWith(placeholder(tab)), { once: true });
      return img;
    }
    return placeholder(tab);
  }

  function placeholder(tab) {
    const d = document.createElement('div');
    d.className = 'fav ph';
    d.textContent = (tab.host || '?').charAt(0).toUpperCase();
    return d;
  }

  function renderTabs() {
    const ul = $('tabs');
    ul.replaceChildren();
    $('empty').hidden = state.tabs.length > 0;

    for (const tab of state.tabs) {
      const li = document.createElement('li');
      li.className = 'tab' + (tab.id === state.targetId ? ' selected' : '');

      const info = document.createElement('button');
      info.type = 'button';
      info.className = 'info';
      info.title = t('focusTab');
      const name = document.createElement('span');
      name.className = 'name';
      name.textContent = tab.title;
      const meta = document.createElement('span');
      meta.className = 'meta';
      const host = document.createElement('span');
      host.textContent = tab.host;
      const badge = document.createElement('span');
      if (tab.muted) {
        badge.className = 'badge';
        badge.textContent = t('statusMuted');
      } else if (tab.audible) {
        badge.className = 'badge on';
        badge.textContent = t('statusAudible');
      } else if (tab.paused === false) {
        badge.className = 'badge on';
        badge.textContent = t('statusSilent');
      } else {
        badge.className = 'badge';
        badge.textContent = t('statusPaused');
      }
      meta.append(host, badge);
      info.append(name, meta);
      info.addEventListener('click', () => send({ type: 'focus', tabId: tab.id }).then(() => window.close()));

      const mute = document.createElement('button');
      mute.type = 'button';
      mute.className = 'btn';
      mute.textContent = tab.muted ? '🔇' : '🔊';
      mute.title = tab.muted ? t('unmuteTab') : t('muteTab');
      mute.addEventListener('click', async () => { await send({ type: 'toggleMute', tabId: tab.id }); refresh(false); });

      const ctl = document.createElement('button');
      ctl.type = 'button';
      ctl.className = 'btn' + (tab.id === state.targetId ? ' active' : '');
      ctl.textContent = '🎛';
      ctl.title = t('controlTab');
      ctl.disabled = tab.restricted;
      ctl.addEventListener('click', () => selectTarget(tab.id));

      li.append(favicon(tab), info, mute, ctl);
      ul.append(li);
    }

    const refId = state.targetId != null ? state.targetId : state.activeId;
    const others = state.tabs.filter((x) => x.id !== refId);
    const hasAudibleOthers = others.some((x) => x.audible && !x.muted);
    const hasMutedOthers = others.some((x) => x.muted);
    const muteOthersBtn = $('mute-others');
    muteOthersBtn.textContent = (!hasAudibleOthers && hasMutedOthers) ? t('unmuteOthers') : t('muteOthers');
    muteOthersBtn.disabled = !hasAudibleOthers && !hasMutedOthers;
  }

  // ---------- Reproductor ----------
  function targetTab() {
    const found = state.tabs.find((x) => x.id === state.targetId);
    if (found) return found;
    if (state.activeTab && state.activeTab.id === state.targetId) return state.activeTab;
    return null;
  }

  function renderPlayer(s) {
    const player = $('player');
    const tab = targetTab();
    $('target').textContent = tab ? tab.host : (state.targetId != null ? '' : t('noTarget'));
    player.classList.toggle('disabled', !s || !s.hasMedia);
    if (!s || !s.hasMedia) return;
    $('play').textContent = s.paused ? '▶' : '⏸';
    if (!state.draggingRate) {
      $('rate').value = String(s.rate);
      $('rate-out').textContent = fmtRate(s.rate);
    }
    for (const b of $('presets').children) b.classList.toggle('active', Math.abs(Number(b.dataset.rate) - s.rate) < 0.001);
    $('pip').classList.toggle('active', Boolean(s.pipActive));
    $('pip').disabled = !s.pipSupported && !s.pipActive;
  }

  async function media(action, value, opts = {}) {
    const { applyRemembered = false, poll = false } = typeof opts === 'boolean' ? { applyRemembered: opts } : opts;
    if (state.targetId == null) { showStatus('noTarget'); renderPlayer(null); return; }
    if (!poll) state.actionErrorUntil = 0;
    const seq = ++mediaSeq;
    const res = await send({ type: 'media', tabId: state.targetId, action, value, applyRemembered });
    if (seq !== mediaSeq) return;

    if (res && res.error === 'tab-closed') {
      state.targetId = null;
      state.applied = false;
      if (!poll) refresh(false);
      else { showStatus('noTarget'); renderPlayer(null); }
      return;
    }

    if (res && res.ok) {
      if (!poll || Date.now() >= state.actionErrorUntil) showStatus(null);
      renderPlayer(res.state);
      const tEntry = state.tabs.find((x) => x.id === state.targetId);
      if (tEntry && !poll) {
        tEntry.paused = Boolean(res.state.paused);
        renderTabs();
      }
    } else {
      const errCode = res && res.error;
      if (!poll && errCode) state.actionErrorUntil = Date.now() + 5000;
      if (errCode && errCode !== 'no-media' && errCode !== 'restricted') {
        console.warn('[ChalaMedia]', errCode, (res && res.detail) || '');
      }
      showStatus(errKey(errCode));
      renderPlayer(res && res.state ? res.state : null);
    }
  }

  async function selectTarget(id) {
    state.targetId = id;
    state.applied = false;
    state.actionErrorUntil = 0;
    renderTabs();
    await media('state', undefined, { applyRemembered: true, poll: false });
    state.applied = true;
  }

  // ---------- Refresco ----------
  async function refresh(isPoll = false) {
    if (state.busy) return;
    state.busy = true;
    try {
      const res = await send({ type: 'listTabs', targetId: state.targetId });
      if (!res || !res.ok) return;
      state.tabs = res.tabs;
      state.activeId = res.activeId;
      state.activeTab = res.activeTab || null;
      $('remember').checked = Boolean(res.settings.rememberRate);

      if (state.targetId == null) {
        const firstAudible = res.tabs.find((x) => x.audible && !x.restricted);
        const firstAny = res.tabs.find((x) => !x.restricted);
        const active = res.activeTab && !res.activeTab.restricted ? res.activeTab : null;
        const pick = firstAudible || firstAny || active;
        if (pick) state.targetId = pick.id;
      }
      renderTabs();
      if (state.targetId != null) {
        await media('state', undefined, { applyRemembered: !state.applied, poll: isPoll });
        state.applied = true;
      } else {
        showStatus(res.activeTab && res.activeTab.restricted ? 'errRestricted' : 'noTarget');
        renderPlayer(null);
      }
    } finally {
      state.busy = false;
    }
  }

  // ---------- Eventos ----------
  function init() {
    localize();

    for (const r of C.SPEED_PRESETS) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'btn';
      b.dataset.rate = String(r);
      b.textContent = `${r}x`;
      b.addEventListener('click', () => media('rate', r));
      $('presets').append(b);
    }

    const slider = $('rate');
    slider.min = String(C.SPEED_MIN);
    slider.max = String(C.SPEED_MAX);
    slider.step = String(C.SPEED_STEP);
    const stopDrag = () => { state.draggingRate = false; };
    slider.addEventListener('pointerdown', () => { state.draggingRate = true; });
    slider.addEventListener('mousedown', () => { state.draggingRate = true; });
    slider.addEventListener('touchstart', () => { state.draggingRate = true; }, { passive: true });
    slider.addEventListener('pointerup', stopDrag);
    slider.addEventListener('mouseup', stopDrag);
    slider.addEventListener('touchend', stopDrag);
    slider.addEventListener('input', () => { $('rate-out').textContent = fmtRate(slider.value); });
    slider.addEventListener('change', () => {
      state.draggingRate = false;
      media('rate', Number(slider.value));
    });

    $('play').addEventListener('click', () => media('toggle'));
    for (const b of document.querySelectorAll('[data-seek]')) {
      b.addEventListener('click', () => media('seek', Number(b.dataset.seek)));
    }
    $('pip').addEventListener('click', () => media('pip'));
    $('remember').addEventListener('change', (e) => send({ type: 'setSettings', patch: { rememberRate: e.target.checked } }));
    $('mute-others').addEventListener('click', async () => {
      await send({ type: 'muteOthers', exceptTabId: state.targetId != null ? state.targetId : state.activeId });
      refresh(false);
    });

    const suite = $('suite');
    for (const [i, s] of C.SUITE.entries()) {
      if (i > 0) suite.append(' · ');
      const a = document.createElement('a');
      a.href = s.url;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.textContent = s.name.replace(/^Chala/, '');
      a.title = s.name;
      suite.append(a);
    }

    refresh(false);
    setInterval(() => refresh(true), 2000);
  }

  init();
})();
