/* "Verified maker" on a tool page (lib/claim.js). Tool pages are static files built at deploy (lib/static-pages.js), so a claim
   verified since then is read from /api/verified (cached for 10 minutes) and shown here. Text only, never HTML from the server. */
(() => {
  'use strict';
  const note = document.querySelector('[data-claim]');
  if (!note || typeof fetch !== 'function') return;
  const slug = note.dataset.claim;
  fetch('/api/verified', { headers: { accept: 'application/json' } })
    .then(r => (r.ok ? r.json() : null))
    .then(d => {
      if (!d || !Array.isArray(d.slugs) || !d.slugs.includes(slug)) return;
      const link = note.querySelector('a');
      note.firstChild.textContent = 'The maker of this tool is verified. ';
      if (link) link.textContent = 'Maker: send us a change';
      const chips = document.querySelector('.lhero .chips');
      if (!chips || chips.querySelector('.vmk')) return;
      const tag = document.createElement('a');
      tag.className = 'tg vmk';
      tag.href = `/claim/${encodeURIComponent(slug)}/`;
      tag.title = "The maker linked to this page from the tool's own site or README";
      const tick = document.createElement('span');
      tick.setAttribute('aria-hidden', 'true');
      tick.textContent = '✓';
      tag.append(tick, ' Verified maker');
      const after = [...chips.querySelectorAll('.tg.chk')].pop();
      if (after) after.after(tag); else chips.prepend(tag);
    })
    .catch(() => {});
})();
