/* "Need help?" on maker pages (lib/help-bubble.js). Opens the panel, filters the answers as you type, and sends "Ask us" to /api/help.
   The spam check (turnstile.js) is loaded only once someone starts typing a question. Text from the server is shown with textContent. */
(() => {
  'use strict';
  const root = document.getElementById('hb');
  if (!root) return;
  const btn = document.getElementById('hb-btn');
  const panel = document.getElementById('hb-panel');
  const close = document.getElementById('hb-x');
  const find = document.getElementById('hb-find');
  const items = [...panel.querySelectorAll('.hb-a')];
  const none = document.getElementById('hb-none');
  const form = document.getElementById('hb-ask');
  const msg = document.getElementById('hb-msg');
  const out = document.getElementById('hb-out');
  const send = document.getElementById('hb-send');
  const later = form.querySelector('[data-check-later]');
  const script = document.querySelector('script[data-turnstile]');

  const setOpen = open => {
    panel.hidden = !open;
    root.classList.toggle('open', open);
    btn.setAttribute('aria-expanded', String(open));
    if (open) find.focus({ preventScroll: true }); else btn.focus({ preventScroll: true });
  };
  btn.addEventListener('click', e => { e.preventDefault(); setOpen(panel.hidden); });
  close.addEventListener('click', () => setOpen(false));
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !panel.hidden) setOpen(false); });

  // Search: every word typed must appear in the question, the answer or its extra words
  find.addEventListener('input', () => {
    const words = find.value.toLowerCase().split(/[^a-z0-9’']+/).filter(w => w.length > 1);
    let shown = 0;
    for (const el of items) {
      const hit = !words.length || words.every(w => el.dataset.words.includes(w));
      el.hidden = !hit;
      if (hit) shown += 1;
      if (words.length && hit && shown === 1) el.open = true;
    }
    none.hidden = shown > 0;
    if (!shown && !msg.value) msg.value = find.value;
  });

  // The spam check, only once a question is being written
  let checking = false;
  const startCheck = () => {
    if (checking) return;
    checking = true;
    later.hidden = false;
    const go = () => { if (window.openorbiaCheck) window.openorbiaCheck(); if (window.openorbiaTurnstileReady) window.openorbiaTurnstileReady(); };
    if (window.openorbiaCheck) { go(); return; }
    const s = document.createElement('script');
    s.src = script ? script.dataset.turnstile : '/assets/turnstile.js';
    s.onload = go;
    document.head.append(s);
  };
  form.addEventListener('focusin', startCheck);

  const token = () => { const t = form.querySelector('[name="cf-turnstile-response"]'); return t ? t.value : ''; };
  const waitForToken = async () => { for (let i = 0; i < 40 && !token(); i += 1) await new Promise(r => setTimeout(r, 250)); return token(); };
  const say = (text, ok) => { out.textContent = text; out.classList.toggle('ok', ok); out.classList.toggle('err', !ok); };

  form.addEventListener('submit', async e => {
    e.preventDefault();
    if (!form.reportValidity()) return;
    startCheck();
    send.disabled = true;
    say('Sending…', true);
    const data = { message: msg.value, email: form.email.value, company: form.company.value, page: location.pathname, turnstile: token() || await waitForToken() };
    try {
      const res = await fetch(form.action, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data) });
      const body = await res.json().catch(() => ({}));
      if (res.ok && body.ok) {
        say(body.message || 'Thanks, we got it.', true);
        form.reset();
        form.classList.add('sent');
        return;
      }
      say(body.error || 'That did not send. Please try again, or email hello@openorbia.com.', false);
      try { if (window.turnstile) window.turnstile.reset(form.querySelector('.cf-turnstile')); } catch { /* not rendered yet */ }
    } catch {
      say('That did not send. Please check your connection, or email hello@openorbia.com.', false);
    }
    send.disabled = false;
  });
})();
