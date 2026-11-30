/* ChalaMedia — popup. DOM seguro: todo se construye con createElement/textContent. */
(() => {
  'use strict';

  const C = globalThis.ChalaConfig;
  const api = globalThis.chrome;
  const $ = (id) => document.getElementById(id);
  const t = (key) => api.i18n.getMessage(key) || key;

  const state = { targetId: null, tabs: [], activeId: null, restrictedActive: false, applied: false, busy: false };

  const send = (msg) => api.runtime.sendMessage(msg);

  function localize() {
    document.documentElement.lang = api.i18n.getUILanguage().startsWith('en') ? 'en' : 'es';
    for (const el of document.querySelectorAll('[data-i18n]')) el.textContent = t(el.dataset.i18n);
    for (const el of document.querySelectorAll('[data-i18n-title]')) el.title = t(el.dataset.i18nTitle);
  }

  function showStatus(key) {
    const el = $('status');
    el.hidden = !key;
    el.textContent = key ? t(key) : '';
  }

  const fmtRate = (r) => `${Number(r).toFixed(2)}x`;
  const errKey = (e) => ({
    'no-media': 'errNoMedia', restricted: 'errRestricted',
    'pip-unsupported': 'errPipUnsupported', 'pip-gesture': 'errPipGesture'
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
      badge.className = 'badge' + (tab.muted ? '' : ' on');
      badge.textContent = tab.muted ? t('statusMuted') : t('statusAudible');
      meta.append(host, badge);
      info.append(name, meta);
      info.addEventListener('click', () => send({ type: 'focus', tabId: tab.id }).then(() => window.close()));

      const mute = document.createElement('button');
      mute.type = 'button';
      mute.className = 'btn';
      mute.textContent = tab.muted ? '🔇' : '🔊';
      mute.title = tab.muted ? t('unmuteTab') : t('muteTab');
      mute.addEventListener('click', async () => { await send({ type: 'toggleMute', tabId: tab.id }); refresh(); });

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
  }

  // ---------- Reproductor ----------
  function targetTab() {
    return state.tabs.find((x) => x.id === state.targetId) || null;
  }

  function renderPlayer(s) {
    const player = $('player');
    const tab = targetTab();
    $('target').textContent = tab ? tab.host : (state.targetId != null ? '' : t('noTarget'));
    player.classList.toggle('disabled', !s || !s.hasMedia);
    if (!s || !s.hasMedia) return;
    $('play').textContent = s.paused ? '▶' : '⏸';
    $('rate').value = String(s.rate);
    $('rate-out').textContent = fmtRate(s.rate);
    for (const b of $('presets').children) b.classList.toggle('active', Math.abs(Number(b.dataset.rate) - s.rate) < 0.001);
    $('pip').classList.toggle('active', Boolean(s.pipActive));
    $('pip').disabled = !s.pipSupported && !s.pipActive;
  }

  async function media(action, value, applyRemembered = false) {
    if (state.targetId == null) { showStatus('noTarget'); renderPlayer(null); return; }
    const res = await send({ type: 'media', tabId: state.targetId, action, value, applyRemembered });
    if (res && res.ok) {
      showStatus(null);
      renderPlayer(res.state);
    } else {
      showStatus(errKey(res && res.error));
      renderPlayer(res && res.state ? res.state : null);
    }
  }

  async function selectTarget(id) {
    state.targetId = id;
    state.applied = false;
    renderTabs();
    await media('state', undefined, true);
    state.applied = true;
  }

  // ---------- Refresco ----------
  async function refresh() {
    const res = await send({ type: 'listTabs' });
    if (!res || !res.ok) return;
    state.tabs = res.tabs;
    state.activeId = res.activeId;
    $('remember').checked = Boolean(res.settings.rememberRate);

    if (state.targetId == null) {
      const first = res.tabs.find((x) => x.audible && !x.restricted);
      const active = res.activeTab && !res.activeTab.restricted ? res.activeTab : null;
      const pick = first || active;
      if (pick) {
        if (!res.tabs.some((x) => x.id === pick.id)) state.tabs = [...res.tabs, { ...pick }].filter((x, i, a) => a.findIndex((y) => y.id === x.id) === i);
        state.targetId = pick.id;
      }
    }
    renderTabs();
    if (state.targetId != null) await media('state', undefined, !state.applied);
    state.applied = true;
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
    slider.addEventListener('input', () => { $('rate-out').textContent = fmtRate(slider.value); });
    slider.addEventListener('change', () => media('rate', Number(slider.value)));

    $('play').addEventListener('click', () => media('toggle'));
    for (const b of document.querySelectorAll('[data-seek]')) {
      b.addEventListener('click', () => media('seek', Number(b.dataset.seek)));
    }
    $('pip').addEventListener('click', () => media('pip'));
    $('remember').addEventListener('change', (e) => send({ type: 'setSettings', patch: { rememberRate: e.target.checked } }));
    $('mute-others').addEventListener('click', async () => {
      await send({ type: 'muteOthers', exceptTabId: state.targetId != null ? state.targetId : state.activeId });
      refresh();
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

    refresh();
    setInterval(refresh, 2000);
  }

  init();
})();
