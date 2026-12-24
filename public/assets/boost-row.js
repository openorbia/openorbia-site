/* Homepage: the "Featured Free-Tier Launches" spotlight, from /api/boosts. Stays hidden when there is nothing to show. */
(async () => {
  'use strict';
  const box = document.getElementById('boosted');
  if (!box) return;
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text) n.textContent = text; return n; };
  try {
    const { tools = [], spots = 0 } = await (await fetch('/api/boosts')).json();
    const banner = document.getElementById('anniv');
    if (banner && spots > 0) {
      const claim = el('a', '', `Claim a free Boost (${spots} left)`); claim.href = '/boost/';
      const stats = el('a', '', 'See our open numbers'); stats.href = '/stats/';
      banner.append(el('b', '', '🎉 Month 1 anniversary'), claim, stats);
      banner.hidden = false;
    }
    if (!tools.length) return;
    const list = el('div', 'boost-list');
    box.append(el('h2', 'sec-h', 'Featured Free-Tier Launches'), el('p', 'boost-note', 'Promoted spots. They never change rankings, votes or Verified Free.'), list);
    for (const t of tools) {
      const card = el('article', 'boost-card');
      const tags = el('p', 'boost-tags');
      tags.append(el('span', 'boost-promo', 'Promoted'));
      if (t.verified) tags.append(el('span', 'boost-verified', 'Verified Free'));
      const h = el('h3');
      const page = el('a', '', t.name); page.href = `/tool/${encodeURIComponent(t.slug)}/`;
      h.append(page);
      const out = el('a', 'boost-visit', 'Visit ↗'); out.href = t.url; out.target = '_blank'; out.rel = 'sponsored noopener';
      card.append(tags, h, el('p', 'boost-desc', t.description), el('p', 'boost-free', `Free: ${t.freeTier} · Card: ${t.card}`), out);
      list.append(card);
    }
    box.hidden = false;
  } catch { /* no spotlight */ }
})();
