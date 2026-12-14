// "First useful result" checklist on a tool page (lib/first-result.js): counts the ticked steps ("2 of 4 steps done") and remembers
// them in this browser only (localStorage, per tool), so a visitor can come back to where they were. Nothing is sent anywhere; the
// "Stuck?" link only gains the number of the first step not yet ticked, for the visitor to send if they choose. The
// checkboxes work without this file; it only adds the count and the memory. A file of its own: the CSP forbids inline scripts.
(() => {
  const list = document.querySelector('[data-fr-steps]');
  const progress = document.querySelector('[data-fr-progress]');
  if (!list || !progress) return;
  const key = `openorbia:first-result:${list.dataset.frSteps}`;
  const boxes = [...list.querySelectorAll('input[data-fr-step]')];
  const read = () => { try { const v = JSON.parse(localStorage.getItem(key) || '[]'); return Array.isArray(v) ? v : []; } catch (e) { return []; } };
  const save = () => { try { localStorage.setItem(key, JSON.stringify(boxes.filter(b => b.checked).map(b => Number(b.dataset.frStep)))); } catch (e) { /* private window: ticks just aren't remembered */ } };
  const show = () => {
    const done = boxes.filter(b => b.checked).length;
    progress.textContent = done === boxes.length ? `All ${boxes.length} steps done. Check that you see the expected result below.` : `${done} of ${boxes.length} steps done`;
    progress.hidden = false;
    for (const b of boxes) b.closest('li').classList.toggle('fr-done', b.checked);
    // the "Stuck?" card (lib/stuck-help.js) asks about the first step not yet ticked
    const link = document.querySelector('[data-stuck-link]');
    if (link) {
      const next = boxes.findIndex(b => !b.checked);
      const url = new URL(link.href, location.href);
      if (next >= 0) url.searchParams.set('step', String(next + 1)); else url.searchParams.delete('step');
      link.href = url.pathname + url.search + url.hash;
    }
  };
  const saved = new Set(read());
  for (const b of boxes) if (saved.has(Number(b.dataset.frStep))) b.checked = true;
  list.addEventListener('change', () => { save(); show(); });
  show();
})();
