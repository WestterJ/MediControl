'use strict';
// v3.3.0 — base comum: ícones, tema claro/escuro e barra inferior no celular.
(function () {
  const root = document.documentElement;
  const fill = () => document.querySelectorAll('[data-icon]:empty').forEach(el => { el.innerHTML = CoreIcons.icon(el.dataset.icon); });
  fill();
  new MutationObserver(fill).observe(document.body, { childList: true, subtree: true });

  const isDark = () => root.classList.contains('is-dark');
  const paint = () => { const m = document.querySelector('meta[name="theme-color"]'); if (m) m.setAttribute('content', isDark() ? '#001f3d' : '#003a70'); };
  paint();
  $('#btn-side-theme').onclick = () => {
    const next = isDark() ? 'light' : 'dark';
    root.setAttribute('data-theme', next);
    try { localStorage.setItem('core.theme', next); } catch (_) {}
    if (window.__mcTheme) window.__mcTheme();
    paint();
  };
  $('#btn-bottom-menu').onclick = () => menuMobile(true);
})();
