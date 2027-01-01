// The header menus (lib/header.js): the arrow next to Tools, Launches or Makers opens its panel, one at a time. Escape, a click
// outside or Tab out of the menu closes it. Ctrl+K (Cmd+K on a Mac) or "/" jumps to the search. Without this file the menus still
// open on hover and keyboard focus, and every menu name is a link.
(() => {
  document.documentElement.classList.add('nav-js');
  const menus = [...document.querySelectorAll('.nav .mm')];
  const close = (m, focus) => {
    m.classList.remove('open');
    const b = m.querySelector('.mm-btn');
    b.setAttribute('aria-expanded', 'false');
    if (focus) b.focus();
  };
  const closeAll = except => menus.forEach(m => m !== except && m.classList.contains('open') && close(m));
  for (const m of menus) {
    const b = m.querySelector('.mm-btn');
    b.addEventListener('click', () => {
      const open = !m.classList.contains('open');
      closeAll(m);
      m.classList.toggle('open', open);
      b.setAttribute('aria-expanded', String(open));
    });
    m.addEventListener('focusout', e => { if (!m.contains(e.relatedTarget)) close(m); });
  }
  document.addEventListener('click', e => { if (!e.target.closest('.nav .mm')) closeAll(); });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') { const m = menus.find(x => x.classList.contains('open')); if (m) close(m, true); return; }
    // /tools/ has its own search box (#q): the shortcut goes there; elsewhere it is the header search (hidden on small screens)
    const q = [document.getElementById('q'), document.getElementById('nav-q')].find(x => x && x.offsetParent);
    if (!q) return;
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName) || document.activeElement?.isContentEditable;
    if ((e.key === 'k' && (e.ctrlKey || e.metaKey)) || (e.key === '/' && !typing)) { e.preventDefault(); q.focus(); q.select(); }
  });
  // instant answers under the search boxes (public/assets/search-suggest.js): the module is fetched the first time a box is focused
  for (const input of document.querySelectorAll('.nsearch input[name="q"], .hs input[name="q"]')) {
    input.addEventListener('focus', () => { import('./search-suggest.js?v=b1ff003d49').then(m => m.attach(input)).catch(() => { /* the plain search still works */ }); }, { once: true });
  }
  const kbd = document.querySelector('.nsearch kbd');
  if (kbd && /Mac|iPhone|iPad/.test(navigator.platform)) kbd.textContent = '⌘K';
})();

// The announcement bar set in the admin dashboard (#site, lib/site-settings.js): read from GET /api/site and kept for 5 minutes in this
// tab, so moving between pages asks once. Built with textContent only, so the message can never become markup. A visitor who closes it
// does not see that same message again; a new message shows again. Static pages and server pages get it the same way.
(() => {
  const header = document.querySelector('header.wrap');
  if (!header || document.getElementById('promo-bar')) return;
  const KEY = 'openorbia-site', TTL = 5 * 60_000;
  const show = a => {
    if (!a || !a.text) return;
    const id = `openorbia-note-closed-${[...`${a.label}|${a.text}|${a.link}`].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7)}`;
    try { if (localStorage.getItem(id) === '1') return; } catch { /* storage blocked */ }
    const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
    const bar = el('div', 'promo-bar site-note');
    bar.setAttribute('role', 'region');
    bar.setAttribute('aria-label', 'Announcement');
    if (a.label) { const tag = el('span', 'promo-tag'); tag.append(el('i'), a.label); tag.firstChild.setAttribute('aria-hidden', 'true'); bar.append(tag); }
    bar.append(el('span', 'promo-txt', a.text));
    if (a.link && (/^\/(?!\/)/.test(a.link) || /^https:\/\//.test(a.link))) {
      const go = el('a', 'promo-go', 'See more →');
      go.href = a.link;
      if (/^https:/.test(a.link)) go.rel = 'noopener';
      bar.append(go);
    }
    const x = el('button', 'promo-x', '×');
    x.type = 'button';
    x.setAttribute('aria-label', 'Close the announcement');
    x.addEventListener('click', () => { bar.remove(); try { localStorage.setItem(id, '1'); } catch { /* storage blocked */ } });
    bar.append(x);
    header.prepend(bar);
  };
  try {
    const kept = JSON.parse(sessionStorage.getItem(KEY) || 'null');
    if (kept && Date.now() - kept.at >= 0 && Date.now() - kept.at < TTL) { show(kept.announcement); return; }
  } catch { /* storage blocked or unreadable */ }
  fetch('/api/site', { headers: { accept: 'application/json' } })
    .then(r => (r.ok ? r.json() : null))
    .then(d => {
      if (!d || !d.ok) return;
      try { sessionStorage.setItem(KEY, JSON.stringify({ at: Date.now(), announcement: d.announcement })); } catch { /* storage blocked */ }
      show(d.announcement);
    })
    .catch(() => { /* offline: no bar */ });
})();

// The launch sale bar (lib/promo.js): hidden after the sale ends (data-ends) or once this visitor closes it; the code copies on
// click. Browser storage can be blocked, so every read and write is wrapped and the bar still works without it.
(() => {
  const bar = document.getElementById('promo-bar');
  if (!bar) return;
  const key = `openorbia-promo-closed-${bar.dataset.code}`;
  let closed = false;
  try { closed = localStorage.getItem(key) === '1'; } catch { /* storage blocked */ }
  if (closed || !(Date.now() < Number(bar.dataset.ends))) { bar.hidden = true; return; }
  document.getElementById('promo-x')?.addEventListener('click', () => {
    bar.hidden = true;
    try { localStorage.setItem(key, '1'); } catch { /* storage blocked */ }
  });
  const copy = document.getElementById('promo-copy');
  copy?.addEventListener('click', async () => {
    const label = copy.firstChild;
    try { await navigator.clipboard.writeText(bar.dataset.code); label.textContent = 'Copied'; }
    catch { label.textContent = bar.dataset.code; return; }
    setTimeout(() => { label.textContent = bar.dataset.code; }, 1600);
  });
})();

// The Next launch pill beside "Submit a tool" (lib/header.js): h:m:s to the next Monday opening on the launch clock, every second.
// The zone comes from <meta name="openorbia-launch-zone"> (lib/voting-window.js), so this file never names one. Hidden until it has
// a time, after the opening, and on phones (CSS), where the floating orbit clock shows instead.
(() => {
  const pill = document.getElementById('nl-pill'), out = document.getElementById('nl-pill-t');
  const zone = document.querySelector('meta[name="openorbia-launch-zone"]')?.content;
  if (!pill || !out || !zone) return;
  let opens = null;
  try {
    const clock = new Intl.DateTimeFormat('en-US', { timeZone: zone, weekday: 'short', hour: 'numeric', hourCycle: 'h23' });
    const at = ms => Object.fromEntries(clock.formatToParts(ms).map(x => [x.type, x.value]));
    const start = Math.ceil(Date.now() / 36e5) * 36e5;
    for (let t = start; t < start + 8 * 864e5; t += 36e5) { const p = at(t); if (p.weekday === 'Mon' && Number(p.hour) === 0) { opens = t; break; } }
  } catch { return; /* no Intl time zone support */ }
  if (!opens) return;
  const two = n => String(n).padStart(2, '0');
  let lastMin = -1;
  const step = () => {
    const ms = opens - Date.now();
    if (ms <= 0) { pill.hidden = true; for (const line of document.querySelectorAll('[data-nl-line]')) line.hidden = true; return false; }
    const s = Math.floor(ms / 1e3), d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60);
    const sec = document.createElement('b'); sec.textContent = two(s % 60);
    out.replaceChildren((d ? d + 'd ' : '') + two(h) + ':' + two(m) + ':', sec);
    // the same time as plain text in the homepage's right-hand column (data-nl-time), shown only while there is a time to show
    for (const line of document.querySelectorAll('[data-nl-line]')) line.hidden = false;
    for (const t of document.querySelectorAll('[data-nl-time]')) { const b = document.createElement('b'); b.textContent = two(s % 60); t.replaceChildren((d ? d + 'd ' : '') + two(h) + ':' + two(m) + ':', b); }
    const mins = Math.floor(ms / 6e4);
    if (mins !== lastMin) { lastMin = mins; pill.setAttribute('aria-label', 'Next launch in ' + (d ? d + ' days ' : '') + h + ' hours ' + m + ' minutes: see this week’s launches'); }
    return true;
  };
  if (step()) { pill.hidden = false; const t = setInterval(() => { if (!step()) clearInterval(t); }, 1e3); }
})();
