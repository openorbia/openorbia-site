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
  const waitForToken = (old = '') => new Promise(done => { let tries = 0; const poll = () => { const v = tokenNow(); if ((v && v !== old) || ++tries >= 75) return done(v === old ? '' : v); setTimeout(poll, 200); }; poll(); });
  // A token is good for 300 seconds and works once (Cloudflare's server-side validation docs). The /submit/ form takes longer than that to
  // fill in, so a token older than 270 seconds is swapped for a new one before sending, and a send the server refused as turnstile_failed
  // gets one fresh token and is sent again by itself (makers emailed that the check "failed", 2026-12-30 and 31).
  const tokenAge = () => { const box = form.querySelector('.cf-turnstile'); const at = Number(box && box.dataset.tokenAt); return at ? Date.now() - at : 0; };
  const freshToken = async () => { const old = tokenNow(); resetCheck(); return waitForToken(old); };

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

  // ---- character counters: "38/160" under each text box with a limit (textareas, and inputs marked data-count). The limit itself is
  // the maxlength the browser already enforces, so the counter is a visual aid only (aria-hidden); it turns amber in the last 10%.
  form.querySelectorAll('textarea[maxlength], input[maxlength][data-count]').forEach(box => {
    const max = Number(box.getAttribute('maxlength'));
    if (!max) return;
    const out = document.createElement('span');
    out.className = 'ff-count'; out.setAttribute('aria-hidden', 'true');
    const show = () => { const n = box.value.length; out.textContent = `${n}/${max}`; out.classList.toggle('near', n >= max * 0.9); };
    box.after(out); show();
    box.addEventListener('input', show);
    form.addEventListener('reset', () => setTimeout(show, 0));
  });

  // ---- "You're in orbit": after a tool is submitted, the form gives way to a receipt built from the server's answer (lib/forms.js
  // submitReceipt): the tool, its Launch Week, what happens next and the status page. Text only (textContent), never markup.
  const orbitScreen = (out, statusOk) => {
    const r = out.receipt;
    const still = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; };
    const NS = 'http://www.w3.org/2000/svg';
    const svgEl = (tag, attrs) => { const n = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v); return n; };
    const box = el('section', 'orb-ok'); box.setAttribute('aria-labelledby', 'orb-ok-h');

    // The header is the "Stuck?" card's look (public/assets/launch.css, lib/stuck-help.js): a glassy card with a light running round its
    // edge, a planet with a tilted ring and a gold moon (here with a checkmark drawn on the planet), leaning toward the pointer on hover.
    const hero = el('div', 'stuck ok-hero');
    const orb = el('div', 'stuck-orb'); orb.setAttribute('aria-hidden', 'true');
    for (const c of ['stuck-glow', 'stuck-planet', 'stuck-ring', 'stuck-moon']) orb.append(el('i', c));
    const tick = svgEl('svg', { class: 'ok-tick', viewBox: '0 0 52 52' }); tick.append(svgEl('path', { d: 'M15 27l7 7 15-16' })); orb.append(tick);
    const body = el('div', 'stuck-body');
    const wnum = r.week ? r.week.n : null;
    const kicker = el('p', 'stuck-kicker', wnum ? `Launch slot held · Week ${wnum}` : 'In the launch queue');

    const h = el('h2', 'ok-h'); h.id = 'orb-ok-h'; h.tabIndex = -1;
    h.append('You’re in ', el('em', '', 'orbit'), '.');
    const lead = el('p', 'lead', 'We got your tool.');
    if (r.email) { lead.append(' A confirmation is on its way to ', el('b', '', r.email), '.'); }
    body.append(kicker, h, lead);
    hero.append(orb, body);
    // The power-up as the screen appears: a bolt strikes the planet from above, the card flashes and jolts, then lightning cracks out
    // across it in three strikes while the edge light races and the planet glows charged. About 2 seconds; with motion turned down,
    // none of it is drawn.
    if (!still) {
      const bolts = svgEl('svg', { class: 'ok-bolts', viewBox: '0 0 600 600', 'aria-hidden': 'true' });
      const jag = (x0, y0, x1, y1, steps, spread) => {
        const pts = [];
        for (let k = 0; k <= steps; k++) {
          const t = k / steps, j = k && k < steps ? (Math.random() - 0.5) * spread : 0;
          pts.push(`${(x0 + (x1 - x0) * t + j).toFixed(1)},${(y0 + (y1 - y0) * t + j * 0.4).toFixed(1)}`);
        }
        return pts.join(' ');
      };
      bolts.append(svgEl('polyline', { class: 'yay-bolt ok-sky', points: jag(300 + (Math.random() - 0.5) * 80, 0, 300, 262, 9, 34) }));
      for (let n = 0; n < 9; n++) {
        const angle = (Math.PI * 2 * n) / 9 + (Math.random() - 0.5) * 0.5;
        const pts = [];
        for (let r = 44, k = 0; r <= 290; r += 20 + Math.random() * 16, k++) {
          const w = k ? (Math.random() - 0.5) * 0.34 : 0;
          pts.push(`${(300 + Math.cos(angle + w) * r).toFixed(1)},${(300 + Math.sin(angle + w) * r).toFixed(1)}`);
        }
        bolts.append(svgEl('polyline', { class: `yay-bolt ${['', 'yay-bolt2', 'ok-bolt3'][n % 3]}`, points: pts.join(' ') }));
      }
      orb.append(el('i', 'ok-flash'), bolts);
      hero.classList.add('ok-charge');
      setTimeout(() => { hero.classList.remove('ok-charge'); bolts.remove(); }, 2600);
    }
    if (!still && window.matchMedia && window.matchMedia('(hover: hover)').matches) {
      hero.addEventListener('pointermove', ev => {
        const b = hero.getBoundingClientRect(), x = (ev.clientX - b.left) / b.width - 0.5, y = (ev.clientY - b.top) / b.height - 0.5;
        hero.style.transform = `perspective(900px) rotateX(${(-y * 6).toFixed(2)}deg) rotateY(${(x * 8).toFixed(2)}deg) translateY(-3px)`;
      });
      hero.addEventListener('pointerleave', () => { hero.style.transform = ''; });
    }

    const tool = el('div', 'ok-tool');
    const lg = el('span', 'lg', (r.tool || '?').trim().charAt(0).toUpperCase()); lg.setAttribute('aria-hidden', 'true');
    const tt = el('div', 'tt'); tt.append(el('b', '', r.tool || 'Your tool')); if (r.line) tt.append(el('span', '', r.line));
    tool.append(lg, tt, el('span', 'st', 'In review'));

    const wk = el('div', 'ok-week');
    const sq = el('div', 'sq'); sq.setAttribute('aria-hidden', 'true');
    const wn = r.week ? r.week.n : r.next ? r.next.n : null;
    sq.append(el('small', '', r.week ? 'WEEK' : 'AUTO'), el('b', '', wn ? String(wn) : '✦'));
    const wt = el('div', 'wt');
    if (r.week) {
      const t = el('strong', '', `Launch Week ${r.week.n}`); if (r.week.range) { t.append(' · '); t.append(el('span', 'nw', r.week.range)); }
      wt.append(t, el('span', '', `Your slot is held while we check your tool.${Number.isFinite(r.week.left) ? ` ${r.week.left} of ${r.week.total} slots left.` : ''}`));
    } else {
      wt.append(el('strong', '', 'We’ll pick your week'), el('span', '', r.next ? `The first open Launch Week once your tool passes the check: the next starts ${r.next.opens}.` : 'The first open Launch Week once your tool passes the check.'));
    }
    wk.append(sq, wt);

    const next = el('div', 'ok-next'); next.append(el('h3', '', 'What happens next'));
    const ol = el('ol');
    const steps = [
      ['✓', 'Submitted', r.week ? `Your slot in Week ${r.week.n} is held.` : 'Your tool is in the queue.', true],
      ['2', 'We check it within 2 days', 'Against its official docs: what’s free, the catch, how to set it up.'],
      ['3', 'Send your launch assets', r.week ? `Logo and screenshots by ${r.week.assets}.` : 'Logo and screenshots, a week before your launch day.'],
      ['4', r.week ? `Launch day: ${r.week.opens}` : 'Launch day: a Monday', 'Your maker kit, launch card and badge are ready.'],
    ];
    for (const [n, title, text, done] of steps) {
      const li = el('li', done ? 'done' : ''); const i = el('i', '', n); i.setAttribute('aria-hidden', 'true');
      const d = el('div'); d.append(el('b', '', title), el('span', '', text)); li.append(i, d); ol.append(li);
    }
    next.append(ol);

    // the share kit at booking: a ready post for X and LinkedIn (built by the server, lib/forms.js bookingPost); optional
    let share = null;
    if (typeof r.share === 'string' && r.share) {
      share = el('div', 'ok-share'); share.append(el('h3', '', 'Tell your followers'), el('p', '', 'Optional: let people know your launch date. Edit it as you like.'));
      const pre = el('p', 'ok-post', r.share); share.append(pre);
      const row = el('p', 'kit-share');
      const x = el('a', 'btn ghost', 'Share on X ↗'); x.href = `https://twitter.com/intent/tweet?text=${encodeURIComponent(r.share)}`; x.target = '_blank'; x.rel = 'noopener';
      const li = el('a', 'btn ghost', 'Share on LinkedIn ↗'); li.href = `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent('https://www.openorbia.com/launches/')}`; li.target = '_blank'; li.rel = 'noopener';
      const copy = el('button', 'btn ghost', 'Copy text'); copy.type = 'button';
      copy.addEventListener('click', () => { if (navigator.clipboard) navigator.clipboard.writeText(r.share).then(() => { copy.textContent = 'Copied'; }, () => {}); });
      row.append(x, li, copy); share.append(row);
    }

    const acts = el('div', 'acts');
    if (statusOk) { const a = el('a', 'btn pri', 'Open your status page →'); a.href = out.status_url; acts.append(a); }
    if (!r.badge) { const a = el('a', `btn ${statusOk ? 'ghost' : 'pri'}`, 'Add the badge for faster review'); a.href = '/makers/#badge-h'; acts.append(a); }
    const again = el('button', 'btn ghost', 'Submit another tool'); again.type = 'button';
    again.addEventListener('click', () => { box.remove(); form.hidden = false; say(''); const f = form.elements[0]; if (f) f.focus(); });
    acts.append(again);
    box.append(hero, tool, wk, next, ...(share ? [share] : []), acts, el('p', 'fine', statusOk ? 'Bookmark your status page. The link is also in your email.' : 'We’ll reply to the email you gave.'));

    form.hidden = true;
    form.after(box);
    box.scrollIntoView({ block: 'start', behavior: still ? 'auto' : 'smooth' });
    h.focus({ preventScroll: true });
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
    // a Launch Week must be picked (the server says the same): ask before the spam check is spent on a post that would be refused
    const wk = form.elements.week_date;
    if (wk && !data.week_date && [...(wk.length !== undefined && !wk.tagName ? wk : [wk])].some(r => !r.disabled)) {
      showError('week_date', 'Please pick a Launch Week.');
      return;
    }
    btn.disabled = true;
    data.turnstile = tokenNow();
    if (data.turnstile && tokenAge() > 270000) { btn.textContent = 'Checking...'; data.turnstile = await freshToken(); }
    if (!data.turnstile) {
      if (window.openorbiaCheck) window.openorbiaCheck();
      btn.textContent = 'Checking...';
      data.turnstile = await waitForToken();
    }
    if (!data.turnstile) { btn.disabled = false; btn.textContent = label; say('Please wait for the spam check to finish (it is under the form), then send again. If it never finishes (some privacy browsers and VPNs block it), email us at launch@openorbia.com instead.', false); return; }
    btn.textContent = 'Sending...';
    // Only the request itself is in this try: a mistake while drawing the thank-you screen must never tell someone whose tool was
    // saved that the server could not be reached (that made one maker give up on the form and email the same tool, 2026-12-28).
    let res, out;
    try {
      res = await fetch(form.action, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data) });
      out = await res.json().catch(() => ({}));
      if (!res.ok && out && out.code === 'turnstile_failed') {
        btn.textContent = 'Checking...';
        const again = await freshToken();
        if (again) {
          data.turnstile = again;
          btn.textContent = 'Sending...';
          res = await fetch(form.action, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data) });
          out = await res.json().catch(() => ({}));
        }
      }
    } catch {
      resetCheck();
      say('Could not reach the server. Check your connection and try again.', false);
      btn.disabled = false; btn.textContent = label;
      return;
    }
    try {
      if (res.ok && out.ok) {
        form.reset(); resetCheck();
        const statusOk = typeof out.status_url === 'string' && out.status_url.startsWith('https://www.openorbia.com/submit/status/?t=');
        if (form.dataset.kind === 'submit' && out.receipt && typeof out.receipt === 'object') {
          say(out.message || 'Thanks, we got it.', true);
          orbitScreen(out, statusOk);
          const offer = document.getElementById('boost-offer');
          if (offer) offer.hidden = false;
          btn.disabled = false; btn.textContent = label;
          return;
        }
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
        celebrate(form.dataset.kind === 'submit' ? 'Tool submitted!' : form.dataset.kind === 'claim' ? 'Verified maker ✓' : form.dataset.kind === 'alerts' ? 'Check your inbox' : 'Question sent!', out.message || 'Thanks, we got it.');
      } else {
        resetCheck(); // a token works once
        if (out.field) showError(out.field, out.error); else say(out.error || 'Something went wrong. Please try again.', false);
      }
    } catch (err) {
      // the server answered; only the page's own drawing failed. Say what is true: it was sent.
      console.error(err);
      if (res.ok && out.ok) say(out.message || 'Thanks, we got it.', true);
      else say('Something went wrong. Please try again.', false);
    }
    btn.disabled = false; btn.textContent = label;
  });
})();
