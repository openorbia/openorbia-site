/* /submit/: the paste-a-link step. The maker pastes a GitHub repository or website; this asks POST /api/lookup (lib/lookup.js) about it,
   shows a preview, and fills in the empty form fields. The rest of the form (.after-link) is hidden until then, and "Or fill in the form
   yourself" shows it at once, so the page is never a dead end. Without JavaScript none of this runs and the whole form shows, as before.

   What comes back is untrusted text from someone else's page: it only ever goes into form fields (.value) and text nodes (.textContent),
   never into markup, and the image is only a data: URL of a PNG, JPEG, GIF or WebP that the server checked. Nothing filled in is called
   checked, and the three quick questions are always left for the maker to answer: the founder checks every fact against the official docs
   after the form is sent. No cookies, no storage. */
(() => {
  'use strict';
  const form = document.getElementById('form');
  const rest = document.getElementById('after-link');
  if (!form || form.dataset.kind !== 'submit' || !rest || !window.fetch) return;
  const $ = id => document.getElementById(id);
  const url = form.elements.url, btn = $('lookup-btn'), msg = $('lookup-msg'), card = $('lookup-card'), skip = $('lookup-skip'), skipBtn = $('lookup-skip-btn');
  if (!url || !btn || !msg || !card || !skip || !skipBtn) return;
  const label = btn.textContent;

  rest.hidden = true;
  btn.hidden = false;
  skip.hidden = false;

  const say = (text, kind) => { msg.textContent = text; msg.className = `lookup-msg${kind ? ` ${kind}` : ''}`; };
  const show = () => {
    if (!rest.hidden) return;
    rest.hidden = false;
    skip.hidden = true;
    // the spam check waits while the form is hidden (public/assets/turnstile.js); render it now if Turnstile is already loaded
    try { if (window.turnstile && window.openorbiaTurnstileReady) window.openorbiaTurnstileReady(); } catch { /* it renders on first use */ }
  };
  skipBtn.addEventListener('click', () => { show(); const n = form.elements.tool_name; if (n) n.focus(); });

  // only into a field that is still empty, cut to the field's own maxlength, as a plain value
  const fill = (name, value) => {
    const el = form.elements[name];
    if (!el || el.value || typeof value !== 'string' || !value) return;
    const max = Number(el.maxLength) > 0 ? Number(el.maxLength) : 300;
    el.value = value.slice(0, max);
  };

  const ago = iso => {
    const t = Date.parse(iso);
    if (Number.isNaN(t)) return '';
    const days = Math.max(0, Math.round((Date.now() - t) / 864e5));
    if (days < 1) return 'today';
    if (days < 2) return 'yesterday';
    if (days < 60) return `${days} days ago`;
    const months = Math.round(days / 30.4);
    return months < 24 ? `${months} months ago` : `${Math.round(days / 365)} years ago`;
  };

  const preview = d => {
    $('lookup-h').textContent = d.name || 'Your tool';
    $('lc-desc').textContent = d.description || 'No description found on the page. Add one below.';
    const facts = $('lc-facts');
    facts.textContent = '';
    const item = text => { const li = document.createElement('li'); li.textContent = text; facts.append(li); };
    item(d.source === 'github' ? 'From your GitHub repository' : 'From your website');
    if (d.license) item(`License: ${d.license}`);
    if (typeof d.stars === 'number') item(`${d.stars.toLocaleString('en-US')} GitHub stars`);
    if (d.updated) item(`Last update ${ago(d.updated)}`);
    if (d.archived) item('Archived on GitHub');
    if (d.website && d.source === 'github') item(`Website: ${d.website.replace(/^https:\/\//, '').replace(/\/$/, '')}`);
    if (Array.isArray(d.topics) && d.topics.length) item(`Topics: ${d.topics.slice(0, 6).join(', ')}`);
    const img = $('lc-img');
    if (typeof d.image_data === 'string' && /^data:image\/(png|jpeg|gif|webp);base64,[A-Za-z0-9+/=]+$/.test(d.image_data)) { img.src = d.image_data; img.hidden = false; } else { img.removeAttribute('src'); img.hidden = true; }
    card.hidden = false;
  };

  let busy = false;
  const run = async () => {
    if (busy) return;
    let link = url.value.trim();
    // a bare domain (yourtool.com) gets https://, and http:// is upgraded to https:// (the lookup only reads over https)
    if (/^[a-z0-9-]+(\.[a-z0-9-]+)+(\/\S*)?$/i.test(link)) link = `https://${link}`;
    else if (/^http:\/\/\S+$/i.test(link)) link = link.replace(/^http:\/\//i, 'https://');
    if (link !== url.value.trim()) url.value = link;
    if (!/^https:\/\/\S+$/i.test(link)) {
      say(/^http:\/\//i.test(link) ? 'Use the https:// address of your repository or website.' : 'Paste a full link that starts with https://', 'err');
      url.focus();
      return;
    }
    busy = true; btn.disabled = true; btn.textContent = 'Looking...';
    say('Reading your page...');
    try {
      const res = await fetch('/api/lookup', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ url: link }) });
      const d = await res.json().catch(() => ({}));
      if (res.ok && d.ok) {
        preview(d);
        fill('tool_name', d.name); fill('description', d.description); fill('license', d.license);
        if (typeof d.image === 'string' && /^https:\/\//.test(d.image)) fill('image_url', d.image);
        say('Filled in from your link. Check each field, answer the three quick questions, and send.', 'ok');
      } else {
        card.hidden = true;
        say(`${d.error || 'We could not read that link.'} The form is open below.`, 'err');
      }
    } catch {
      card.hidden = true;
      say('Could not reach the server. Please fill in the form below.', 'err');
    }
    busy = false; btn.disabled = false; btn.textContent = label;
    show();
  };

  btn.addEventListener('click', run);
  url.addEventListener('keydown', e => { if (e.key === 'Enter' && rest.hidden) { e.preventDefault(); run(); } });
  // a link that came with the address (/submit/?url=..., filled in by forms.js) is looked up straight away
  if (url.value.trim()) run();
})();
