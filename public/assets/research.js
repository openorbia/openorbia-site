// /research/: the category picker (lib/research.js). Without this script every category's table shows, one under another.
(() => {
  const pick = document.querySelector('.rs-pick');
  if (!pick) return;
  const groups = [...document.querySelectorAll('[data-rs-group]')];
  const show = slug => {
    for (const g of groups) g.hidden = g.dataset.rsGroup !== slug;
    for (const b of pick.querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.dataset.rs === slug));
  };
  pick.addEventListener('click', e => { const b = e.target.closest('button[data-rs]'); if (b) show(b.dataset.rs); });
  pick.hidden = false;
  show('all');
})();
