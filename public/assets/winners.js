// Homepage "Launch Week N winners" (#winners): the #1 launch in each category of the latest closed week, from /api/winners
// (lib/home-winners.js). The section stays hidden until there is a closed week with winners, so there is never an empty box.
// Text is set with textContent only. A file of its own: the Content Security Policy forbids inline scripts.
(() => {
  const box = document.getElementById('winners');
  const list = document.getElementById('winners-list');
  const heading = document.getElementById('winners-h');
  const link = document.getElementById('winners-results');
  if (!box || !list || !heading || typeof fetch !== 'function') return;
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; };
  const upvotes = n => `${Number(n).toLocaleString('en-US')} upvote${n === 1 ? '' : 's'}`;
  const show = data => {
    if (!data || !data.ok || !Number.isInteger(data.week) || !Array.isArray(data.categories) || !data.categories.length) return;
    heading.textContent = `Launch Week ${data.week} winners`;
    list.replaceChildren(...data.categories.map(c => {
      const li = el('li', 'win-row');
      li.append(el('span', 'win-cat', `${c.tied ? 'Tied #1' : '#1'} · ${c.category_name}`));
      const names = el('span', 'win-names');
      c.launches.forEach((l, i) => {
        if (i) names.append(document.createTextNode(', '));
        const a = el('a', '', l.name);
        a.href = `/launch/${encodeURIComponent(l.slug)}/`;
        names.append(a);
      });
      if (c.more > 0) names.append(document.createTextNode(` and ${c.more} more`));
      li.append(names, el('span', 'win-votes', upvotes(c.launches[0].votes)));
      return li;
    }));
    if (link && typeof data.results_url === 'string' && data.results_url.startsWith('/launches/')) {
      link.href = data.results_url;
      link.textContent = `All Launch Week ${data.week} results →`;
    }
    box.hidden = false;
  };
  fetch('/api/winners', { headers: { accept: 'application/json' } }).then(r => (r.ok ? r.json() : null)).then(show).catch(() => {});
})();
