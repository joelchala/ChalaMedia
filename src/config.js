/* ChalaMedia — configuración compartida (service worker y popup). Sin dependencias. */
(() => {
  'use strict';

  const RESTRICTED_PREFIXES = [
    'chrome://', 'chrome-extension://', 'chrome-search://', 'chrome-untrusted://',
    'edge://', 'opera://', 'vivaldi://', 'brave://', 'about:', 'moz-extension://',
    'view-source:', 'devtools:', 'data:', 'blob:', 'javascript:',
    'https://chrome.google.com/webstore', 'https://chromewebstore.google.com',
    'https://microsoftedge.microsoft.com/addons', 'https://addons.opera.com',
    'https://addons.mozilla.org'
  ];

  const config = {
    COLORS: {
      bg: '#0B0B0E', bg2: '#121216',
      surface: '#1C1C22', surface2: '#2A2A32', border: '#3F3F46',
      textMuted: '#A1A1AA', text: '#F4F4F5', white: '#FFFFFF',
      accent: '#F97316', accentHover: '#EA580C', accentBright: '#FB923C',
      accentSoft: 'rgba(249, 115, 22, 0.16)'
    },
    SPEED_PRESETS: [1, 1.25, 1.5, 2],
    SPEED_MIN: 0.5,
    SPEED_MAX: 3,
    SPEED_STEP: 0.05,
    SEEK_STEPS: [5, 10],
    STORAGE_KEYS: { settings: 'chalamedia.settings', rates: 'chalamedia.rates' },
    DEFAULT_SETTINGS: { rememberRate: true },
    SUITE: [
      { name: 'ChalaBlock', url: 'https://github.com/joelchala/ChalaBlock' },
      { name: 'ChalaVPN', url: 'https://github.com/joelchala/ChalaVPN' },
      { name: 'ChalaDev', url: 'https://github.com/joelchala/ChalaDev' },
      { name: 'ChalaCookiesEdit', url: 'https://github.com/joelchala/ChalaCookiesEdit' },
      { name: 'ChalaReader', url: 'https://github.com/joelchala/ChalaReader' },
      { name: 'ChalaScrape', url: 'https://github.com/joelchala/ChalaScrape' },
      { name: 'ChalaTabs', url: 'https://github.com/joelchala/ChalaTabs' },
      { name: 'ChalaVoice', url: 'https://github.com/joelchala/ChalaVoice' }
    ],
    isRestrictedUrl(url) {
      if (typeof url !== 'string' || url === '') return true;
      const u = url.toLowerCase();
      return RESTRICTED_PREFIXES.some((p) => u.startsWith(p));
    },
    clampRate(value) {
      const n = Number(value);
      if (!Number.isFinite(n)) return 1;
      const c = Math.min(config.SPEED_MAX, Math.max(config.SPEED_MIN, n));
      return Math.round(c * 100) / 100;
    },
    hostOf(url) {
      try { return new URL(url).hostname; } catch { return ''; }
    }
  };

  globalThis.ChalaConfig = Object.freeze(config);
})();
