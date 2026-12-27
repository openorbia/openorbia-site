// /tools/utm-builder/ (lib/utm-builder.js): builds a campaign link in the browser. Nothing is fetched or sent: it only reads the form
// and writes the result. A file of its own: the Content Security Policy forbids inline scripts.
(() => {
  const PARAMS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_id', 'utm_term', 'utm_content'];
  const REQUIRED = ['utm_source', 'utm_medium', 'utm_campaign'];

  // -> { ok: true, url } or { ok: false, error }. Keeps the page's own query and #fragment; replaces any utm_ value it sets.
  const buildUtmUrl = (page, values) => {
    let url;
    try { url = new URL(String(page || '').trim()); } catch (e) { return { ok: false, error: 'Enter your page as a full address, starting with https://' }; }
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return { ok: false, error: 'The address must start with https:// or http://' };
    const v = {};
    for (const p of PARAMS) v[p] = String((values && values[p]) || '').trim();
    const missing = REQUIRED.filter(p => !v[p]);
    if (missing.length) return { ok: false, error: `Fill in ${missing.map(p => p.slice(4)).join(', ')}.` };
    for (const p of PARAMS) {
      if (v[p]) url.searchParams.set(p, v[p]);
      else url.searchParams.delete(p);
    }
    return { ok: true, url: url.href };
  };

  const form = document.getElementById('utm-form');
  const result = document.getElementById('utm-result');
  const copy = document.getElementById('utm-copy');
  if (form && result && copy) {
    const update = () => {
      const values = {};
      for (const p of PARAMS) values[p] = form.elements[p] ? form.elements[p].value : '';
      const page = form.elements.url ? form.elements.url.value : '';
      const touched = page.trim() || PARAMS.some(p => values[p].trim());
      const out = buildUtmUrl(page, values);
      result.textContent = out.ok ? out.url : (touched ? out.error : 'Fill in your page, source, medium and campaign.');
      result.classList.toggle('utm-ready', out.ok);
      copy.disabled = !out.ok;
      copy.dataset.copy = out.ok ? out.url : '';
      copy.textContent = 'Copy link';
    };
    // Pre-fill from the link that opened the page (the maker kit links here). Plain names, not utm_*, so OpenOrbia's own link is
    // never read as a campaign. Values only go into the form fields.
    const q = new URLSearchParams(location.search);
    const pre = { url: q.get('page'), utm_source: q.get('source'), utm_medium: q.get('medium'), utm_campaign: q.get('campaign'), utm_content: q.get('content') };
    for (const [k, v] of Object.entries(pre)) if (v && form.elements[k] && !form.elements[k].value) form.elements[k].value = v.slice(0, k === 'url' ? 2000 : 200);
    form.addEventListener('input', update);
    form.addEventListener('submit', e => { e.preventDefault(); update(); });
    update();
  }

  // for test/utm-builder.test.js
  if (typeof window !== 'undefined') window.openorbiaUtm = { buildUtmUrl };
})();
