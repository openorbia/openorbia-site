// The blue / white switch. Loaded in <head> without defer, so a visitor who chose white never sees a blue flash.
// The choice stays in this browser (localStorage); nothing is sent anywhere. Blue is the default.
(() => {
  const root = document.documentElement, key = 'oo-theme';
  try { if (localStorage.getItem(key) === 'light') root.dataset.theme = 'light'; } catch { /* storage blocked */ }

  const SUN = '<svg class="t-sun" aria-hidden="true" focusable="false" viewBox="0 0 24 24"><circle cx="12" cy="12" r="4.5"/><path d="M11 1h2v4h-2zM11 19h2v4h-2zM1 11h4v2H1zM19 11h4v2h-4zM4.2 5.6l1.4-1.4 2.8 2.8L7 8.4zM15.6 17l1.4-1.4 2.8 2.8-1.4 1.4zM4.2 18.4 7 15.6 8.4 17l-2.8 2.8zM15.6 7l2.8-2.8 1.4 1.4L17 8.4z"/></svg>';
  const MOON = '<svg class="t-moon" aria-hidden="true" focusable="false" viewBox="0 0 24 24"><path d="M12.5 2.5a9.5 9.5 0 1 0 9 12.8A8 8 0 0 1 12.5 2.5z"/></svg>';

  addEventListener('DOMContentLoaded', () => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'theme-btn';
    btn.innerHTML = SUN + MOON;
    const show = () => {
      const light = root.dataset.theme === 'light';
      btn.title = light ? 'Switch to the blue screen' : 'Switch to the white screen';
      btn.setAttribute('aria-label', btn.title);
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', light ? '#f5f6fb' : '#05070f');
    };
    btn.addEventListener('click', () => {
      const light = root.dataset.theme !== 'light';
      if (light) root.dataset.theme = 'light'; else delete root.dataset.theme;
      try { localStorage.setItem(key, light ? 'light' : 'dark'); } catch { /* storage blocked */ }
      show();
    });
    show();
    // Desktop: at the end of the header row, so it never sits on top of the page. Phones keep it just under the header.
    const header = document.querySelector('header') || document.body, row = header.querySelector('.nav');
    const wide = matchMedia('(min-width:821px)');
    const place = () => { const home = wide.matches && row ? row : header; if (btn.parentNode !== home) home.append(btn); };
    place();
    wide.addEventListener?.('change', place);
  });
})();
