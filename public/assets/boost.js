/* /boost/: copies the badge snippet, then claims the free boost or opens Stripe Checkout. */
(() => {
  'use strict';
  const form = document.getElementById('boost-form');
  if (!form) return;
  const msg = document.getElementById('boost-msg');
  const btn = document.getElementById('boost-btn');
  const copy = document.getElementById('boost-copy');
  const say = (text, ok) => { msg.className = `form-msg${ok === undefined ? '' : ok ? ' ok' : ' err'}`; msg.textContent = text; };
  if (copy) copy.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(document.getElementById('boost-snippet').textContent); copy.textContent = 'Copied'; } catch { say('Select the snippet and copy it.', false); }
  });
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const free = form.dataset.mode === 'free';
    const tool = form.elements.tool_id.value;
    if (!tool) return say('Choose your tool.', false);
    if (free && !form.elements.badge.checked) return say('Add the badge, then tick the box.', false);
    const token = form.querySelector('[name="cf-turnstile-response"]')?.value || '';
    if (!token) { if (window.openorbiaCheck) window.openorbiaCheck(); return say('Wait for the spam check to finish, then press again.', false); }
    btn.disabled = true;
    say('Working...');
    try {
      const res = await fetch(free ? '/api/boost/claim' : '/api/checkout/boost', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ tool_id: tool, turnstile: token, badge: free && form.elements.badge.checked }),
      });
      const out = await res.json().catch(() => ({}));
      if (out.soldOut) return location.reload();   // the page comes back with the $29 button
      if (res.ok && out.url) return location.assign(out.url);
      say(out.message || out.error || 'Something went wrong. Please try again.', res.ok && out.ok);
      if (res.ok && out.ok) return;
    } catch { say('Could not reach the server. Please try again.', false); }
    try { window.turnstile?.reset(); } catch { /* not loaded */ }
    btn.disabled = false;
  });
})();
