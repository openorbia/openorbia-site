// /directories/: the catalog's category tabs, search box and pages (lib/directories.js renders the full table; without this
// script every row shows). Rows carry data-cat (the category) and data-q (lower-case text to search).
export const PER_PAGE = 25;

// rows: [{ cat, q }], state: { cat, q, page } -> { shown: indexes on this page, total matches, pages }
export function view(rows, { cat = 'all', q = '', page = 1 } = {}) {
  const words = String(q).toLowerCase().trim().split(/\s+/).filter(Boolean);
  const hits = rows.map((r, i) => i).filter(i => (cat === 'all' || rows[i].cat === cat) && words.every(w => rows[i].q.includes(w)));
  const pages = Math.max(1, Math.ceil(hits.length / PER_PAGE));
  const p = Math.min(Math.max(1, page), pages);
  return { shown: hits.slice((p - 1) * PER_PAGE, p * PER_PAGE), total: hits.length, pages, page: p };
}

// milliseconds left -> "32d 04h 12m", or '' once it's over
export function countdown(ms) {
  if (!(ms > 0)) return '';
  const m = Math.floor(ms / 60000), d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60), mm = m % 60;
  const two = n => String(n).padStart(2, '0');
  return d > 0 ? `${d}d ${two(h)}h ${two(mm)}m` : `${two(h)}h ${two(mm)}m`;
}

if (typeof document !== 'undefined') {
  // the launch code card: a live countdown and a copy button
  const left = document.getElementById('dir-countdown');
  if (left) {
    const ends = Number(left.dataset.ends);
    const tick = () => {
      const t = countdown(ends - Date.now());
      left.textContent = t ? ` · ${t} left` : '';
      left.hidden = !t;
      if (!t) document.querySelector('.dir-promo')?.remove();
    };
    tick();
    setInterval(tick, 30000);
  }
  const copy = document.getElementById('dir-copy');
  if (copy && navigator.clipboard) {
    copy.hidden = false;
    copy.addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(copy.dataset.code); copy.textContent = 'Copied'; }
      catch { copy.textContent = 'Select and copy'; }
      setTimeout(() => { copy.textContent = 'Copy'; }, 1800);
    });
  }
}

if (typeof document !== 'undefined') {
  const trs = [...document.querySelectorAll('.dir-table tbody tr')];
  const tabs = document.querySelector('.dir-tabs');
  const search = document.getElementById('dir-q');
  const pager = document.getElementById('dir-pager');
  const showing = document.getElementById('dir-showing');
  const pagesNav = document.getElementById('dir-pages');
  const none = document.getElementById('dir-none');
  if (trs.length && tabs && search && pager) {
    const rows = trs.map(tr => ({ cat: tr.dataset.cat, q: tr.dataset.q || '' }));
    const state = { cat: 'all', q: '', page: 1 };
    const render = () => {
      const v = view(rows, state);
      state.page = v.page;
      const on = new Set(v.shown);
      trs.forEach((tr, i) => { tr.hidden = !on.has(i); });
      none.hidden = v.total > 0;
      const from = v.total ? (v.page - 1) * PER_PAGE + 1 : 0;
      showing.textContent = v.total ? `Showing ${from}–${from + v.shown.length - 1} of ${v.total}` : '';
      pagesNav.replaceChildren(...Array.from({ length: v.pages > 1 ? v.pages : 0 }, (_, k) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = String(k + 1);
        b.setAttribute('aria-current', k + 1 === v.page ? 'page' : 'false');
        b.addEventListener('click', () => { state.page = k + 1; render(); });
        return b;
      }));
      for (const t of tabs.querySelectorAll('.dir-tab')) t.setAttribute('aria-pressed', String(t.dataset.cat === state.cat));
    };
    tabs.addEventListener('click', e => {
      const t = e.target.closest('.dir-tab');
      if (!t) return;
      state.cat = t.dataset.cat; state.page = 1; render();
    });
    search.addEventListener('input', () => { state.q = search.value; state.page = 1; render(); });
    tabs.hidden = false; search.hidden = false; pager.hidden = false;
    render();
  }
}
