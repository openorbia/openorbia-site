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

  // The celebration when a form is sent: a neon power grid lights up, lightning cracks out from the planet as it lifts off with a
  // shockwave, stars burst and a checkmark draws itself, then the message and a Done button. A dialog: focus moves to Done, Escape or Done closes it and focus goes back to the form. With motion turned down,
  // nothing flies: the same message simply appears. Android phones get a short buzz; iPhone browsers don't allow it.
  const celebrate = (title, text) => {
    const still = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const wrap = document.createElement('div');
    wrap.className = 'yay';
    wrap.setAttribute('role', 'dialog'); wrap.setAttribute('aria-modal', 'true'); wrap.setAttribute('aria-labelledby', 'yay-h');
    // the power grid: a neon floor in perspective that rushes toward you, with a surge running along its lines
    const grid = document.createElement('div'); grid.className = 'yay-grid'; grid.setAttribute('aria-hidden', 'true');
    const horizon = document.createElement('div'); horizon.className = 'yay-horizon'; horizon.setAttribute('aria-hidden', 'true');
    wrap.append(grid, horizon);
    const stage = document.createElement('div'); stage.className = 'yay-stage'; stage.setAttribute('aria-hidden', 'true');
    for (const c of ['yay-wave', 'yay-wave yay-wave2', 'yay-planet', 'yay-ring', 'yay-moon']) { const i = document.createElement('i'); i.className = c; stage.append(i); }
    if (!still) {
      for (let n = 0; n < 28; n++) {
        const i = document.createElement('i');
        i.className = `yay-star${n % 3 === 0 ? ' yay-gold' : n % 3 === 1 ? ' yay-cyan' : ''}`;
        i.style.setProperty('--a', `${Math.round((360 / 28) * n + Math.random() * 10)}deg`);
        i.style.setProperty('--d', `${Math.round(90 + Math.random() * 110)}px`);
        i.style.setProperty('--t', `${Math.round(Math.random() * 160)}ms`);
        stage.append(i);
      }
    }
    // lightning: jagged bolts crack out from the planet in two strikes, then flicker away
    if (!still) {
      const NS = 'http://www.w3.org/2000/svg';
      const bolts = document.createElementNS(NS, 'svg');
      bolts.setAttribute('class', 'yay-bolts'); bolts.setAttribute('viewBox', '0 0 440 440');
      for (let n = 0; n < 8; n++) {
        const angle = (Math.PI * 2 * n) / 8 + (Math.random() - 0.5) * 0.5;
        const pts = [];
        for (let r = 48, k = 0; r <= 210; r += 18 + Math.random() * 14, k++) {
          const wobble = k ? (Math.random() - 0.5) * 0.36 : 0;
          pts.push(`${(220 + Math.cos(angle + wobble) * r).toFixed(1)},${(220 + Math.sin(angle + wobble) * r).toFixed(1)}`);
        }
        const bolt = document.createElementNS(NS, 'polyline');
        bolt.setAttribute('points', pts.join(' '));
        bolt.setAttribute('class', n % 2 ? 'yay-bolt yay-bolt2' : 'yay-bolt');
        bolts.append(bolt);
      }
      stage.append(bolts);
    }
    const check = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    check.setAttribute('class', 'yay-check'); check.setAttribute('viewBox', '0 0 52 52');
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path'); path.setAttribute('d', 'M14 27l8 8 16-18');
    check.append(path); stage.append(check);
    const card = document.createElement('div'); card.className = 'yay-card';
    const h = document.createElement('h2'); h.id = 'yay-h'; h.textContent = title;
    const p = document.createElement('p'); p.textContent = text;
    const done = document.createElement('button'); done.type = 'button'; done.className = 'btn pri'; done.textContent = 'Done';
    card.append(h, p, done);
    wrap.append(stage, card);
    const close = () => { wrap.classList.add('yay-out'); document.removeEventListener('keydown', onKey); setTimeout(() => wrap.remove(), still ? 0 : 250); btn.focus(); };
    const onKey = ev => { if (ev.key === 'Escape') close(); if (ev.key === 'Tab') { ev.preventDefault(); done.focus(); } };
    done.addEventListener('click', close);
    wrap.addEventListener('click', ev => { if (ev.target === wrap) close(); });
    document.addEventListener('keydown', onKey);
    document.body.append(wrap);
    done.focus({ preventScroll: true });
    if (!still && navigator.vibrate) { try { navigator.vibrate([30, 40, 60]); } catch { /* not allowed: fine */ } }
  };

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
    if (!data.turnstile) { btn.disabled = false; btn.textContent = label; say('Please wait for the spam check to finish (it is under the form), then send again. If it never finishes (some privacy browsers and VPNs block it), email us at launch@openorbia.com instead.', false); return; }
    btn.textContent = 'Sending...';
    try {
      const res = await fetch(form.action, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data) });
      const out = await res.json().catch(() => ({}));
      if (res.ok && out.ok) {
        form.reset(); resetCheck();
        say(out.message || 'Thanks, we got it.', true);
        // the private status page (lib/submit-status.js); only our own address is ever linked
        if (typeof out.status_url === 'string' && out.status_url.startsWith('https://www.openorbia.com/submit/status/?t=')) {
          const a = document.createElement('a');
          a.href = out.status_url; a.textContent = 'Open your status page';
          msg.append(' ', a);
        }
        msg.scrollIntoView({ block: 'nearest' });
        const offer = document.getElementById('boost-offer');
        if (offer) offer.hidden = false;
        celebrate(form.dataset.kind === 'submit' ? 'Tool submitted!' : 'Question sent!', out.message || 'Thanks, we got it.');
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
