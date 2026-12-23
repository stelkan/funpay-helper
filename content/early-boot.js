(() => {
  'use strict';
  try {
    const root = document.documentElement;
    if (/^\/(?:en\/)?helper(?:\/|$)/i.test(location.pathname)) {
      root.classList.add('fph-hub-page');
    }
    if (localStorage.getItem('fph-dark') === '1') {
      root.classList.add('fph-dark');
      if (localStorage.getItem('fph-glass') !== '0') {
        root.classList.add('fph-glass');
      }
    }
    if (localStorage.getItem('fph-privacy') === '1') {
      root.classList.add('fph-privacy');
    }
    // Restore exact wallpaper & theme CSS variables synchronously at t=0ms (zero pop-in / zero SW wait!)
    const rawVars = localStorage.getItem('fph-theme-vars');
    if (rawVars) {
      const vars = JSON.parse(rawVars);
      if (vars && typeof vars === 'object') {
        for (const [k, v] of Object.entries(vars)) {
          if (k.startsWith('--fph-') && typeof v === 'string' && v) {
            root.style.setProperty(k, v);
          }
        }
      }
    }
  } catch (_) {}
})();
