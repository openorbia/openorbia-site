/* /submit/ and /request/: sends the form as JSON to /api/submit or /api/request, with the Turnstile token the widget put in the form.
   Shows the server's own message next to the field it is about. No cookies, no storage. */
(() => {
  'use strict';
  const form = document.getElementById('form');
  if (!form) return;
  const msg = document.getElementById('form-msg');
  const btn = document.getElementById('form-btn');
  const label = btn.textContent;

  const say = (text, ok) => { msg.className = `form-msg${ok === undefined ? '' : ok ? ' ok' : ' err'}`; msg.textContent = text; };
  const clearErrors = () => form.querySelectorAll('.ff-err').forEach(n => { n.hidden = true; n.textContent = ''; });
  const showError = (name, text) => {
    const n = document.getElementById(`${name}-err`);
    if (!n) return say(text, false);
    n.textContent = text; n.hidden = false;
    const c = form.elements[name];
    const first = c && c.length !== undefined && !c.tagName ? c[0] : c;
    if (first && first.focus) first.focus();
    say('Please fix the highlighted field.', false);
  };
  // /request/?task=...&audience=...: a link from the "Free alternative wanted" board (/wanted/) fills in the task and audience. Only
  // empty fields, only as plain values (never markup), cut to each field's own maxlength; an audience that isn't an option is ignored.
  try {
    const q = new URLSearchParams(location.search);
    const task = form.elements.task, aud = form.elements.audience;
    if (task && !task.value && q.get('task')) task.value = q.get('task').slice(0, Number(task.maxLength) > 0 ? Number(task.maxLength) : 300);
    if (aud && !aud.value && q.get('audience') && [...aud.options].some(o => o.value && o.value === q.get('audience'))) aud.value = q.get('audience');
    // /submit/?url=...: the homepage "For makers" box carries the maker's link over. Only an http(s) link, only into an empty field.
    // a bare domain (yourtool.com) gets https://, and http:// is upgraded to https:// (the lookup only reads over https)
    const raw = (q.get('url') || '').trim();
    const url = form.elements.url, given = /^https?:\/\//i.test(raw) ? raw.replace(/^http:\/\//i, 'https://') : (/^[a-z0-9-]+(\.[a-z0-9-]+)+(\/\S*)?$/i.test(raw) ? `https://${raw}` : raw);
    if (form.dataset.kind === 'submit' && url && !url.value && /^https?:\/\/[^\s<>"]+$/i.test(given)) url.value = given.slice(0, Number(url.maxLength) > 0 ? Number(url.maxLength) : 300);
  } catch { /* no URLSearchParams: the form simply starts empty */ }
  const resetCheck = () => { try { if (window.turnstile) window.turnstile.reset(); } catch { /* the widget is not there yet */ } };
  // The check starts when someone first uses the form (public/assets/turnstile.js). If the form is sent before its token exists, start it
  // if needed and wait for the token (up to about 15 seconds, polled every 200 ms) instead of asking the visitor to send again.
  const tokenNow = () => { const t = form.querySelector('[name="cf-turnstile-response"]'); return t ? t.value : ''; };
  const waitForToken = () => new Promise(done => { let tries = 0; const poll = () => { const v = tokenNow(); if (v || ++tries >= 75) return done(v); setTimeout(poll, 200); }; poll(); });

  form.addEventListener('submit', async e => {
    e.preventDefault();
    clearErrors(); say('');
    const data = {};
    for (const el of form.elements) {
      if (!el.name || el.name === 'cf-turnstile-response') continue;
      if (el.type === 'checkbox') data[el.name] = el.checked;
      else if (el.type === 'radio') { if (el.checked) data[el.name] = el.value; }
      else data[el.name] = el.value;
    }
    btn.disabled = true;
    data.turnstile = tokenNow();
    if (!data.turnstile) {
      if (window.openorbiaCheck) window.openorbiaCheck();
      btn.textContent = 'Checking...';
      data.turnstile = await waitForToken();
    }
    if (!data.turnstile) { btn.disabled = false; btn.textContent = label; say('Please wait for the spam check to finish (it is under the form), then send again.', false); return; }
    btn.textContent = 'Sending...';
    try {
      const res = await fetch(form.action, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data) });
      const out = await res.json().catch(() => ({}));
      if (res.ok && out.ok) {
        form.reset(); resetCheck();
        say(out.message || 'Thanks, we got it.', true);
        msg.scrollIntoView({ block: 'nearest' });
      } else {
        resetCheck(); // a token works once
        if (out.field) showError(out.field, out.error); else say(out.error || 'Something went wrong. Please try again.', false);
      }
    } catch {
      resetCheck();
      say('Could not reach the server. Check your connection and try again.', false);
    }
    btn.disabled = false; btn.textContent = label;
  });
})();
