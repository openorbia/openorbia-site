// /will-it-run/ (lib/will-it-run.js): when the visitor picks their RAM, each row's verdict is worked out again from the numbers its docs
// state (data-min, data-rec), with the same rules as ramVerdict in lib/ram-needs.js. Nothing is read from the computer and nothing is
// sent anywhere. A file of its own: the Content Security Policy forbids inline scripts.
(() => {
  const list = document.getElementById('wir-list');
  const status = document.getElementById('wir-status');
  const choices = document.querySelectorAll('input[name="ram"]');
  if (!list || !choices.length) return;
  const ICON = { ok: '✅', slow: '⚠️', no: '❌' };
  const verdict = (min, rec, ram) => {
    if (min && ram < min) return ['no', `Below the ${min} GB minimum the docs give`];
    if (rec && ram >= rec) return ['ok', `Meets the ${rec} GB the docs recommend`];
    if (rec && min) return ['slow', `Above the ${min} GB minimum, below the ${rec} GB recommended`];
    if (rec) return ['slow', `Below the ${rec} GB the docs recommend (they give no minimum)`];
    return ['ok', `Meets the ${min} GB the docs give`];
  };
  const update = ram => {
    const counts = { ok: 0, slow: 0, no: 0 };
    for (const row of list.querySelectorAll('.wir-row')) {
      const [level, text] = verdict(Number(row.dataset.min) || 0, Number(row.dataset.rec) || 0, ram);
      counts[level]++;
      const box = row.querySelector('[data-verdict]');
      box.className = `wir-verdict wir-${level}`;
      box.firstElementChild.textContent = ICON[level];
      row.querySelector('[data-verdict-text]').textContent = text;
      row.querySelector('[data-ram]').textContent = String(ram);
    }
    if (status) status.textContent = `With ${ram} GB. Meets the stated need: ${counts.ok}. Below what is recommended: ${counts.slow}. Below a stated minimum: ${counts.no}.`;
  };
  for (const c of choices) c.addEventListener('change', () => { if (c.checked) update(Number(c.value)); });
  const picked = [...choices].find(c => c.checked);
  if (picked) update(Number(picked.value));
})();
