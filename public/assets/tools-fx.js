/* /tools/: the lit search bar and the tilting cards (lib/tools-page.js). Everything runs in the page: nothing typed is sent anywhere, and
   the form still submits to the server as before. Typing narrows the cards on screen at once; the placeholder types example tasks while
   the box is empty and unfocused; cards tilt toward a mouse. A sentence is read as filters by the server when Search is pressed
   (lib/understand.js), so the live hint says so. Reduced motion turns off the typing and the tilt; touch screens get no tilt. */
import { searchWords } from './launch-filters.js?v=fd6615516c';

const input = document.getElementById('q');
const live = document.getElementById('tp-live');
const grid = document.querySelector('.tp-grid');
const motion = !window.matchMedia || matchMedia('(prefers-reduced-motion:no-preference)').matches;
const fine = !!window.matchMedia && matchMedia('(hover:hover) and (pointer:fine)').matches;

if (input && grid) {
  const cards = [...grid.querySelectorAll('.tp-card')];
  const text = cards.map(c => c.textContent.toLowerCase());
  const total = cards.length;
  // The same words the server searches by (filler skipped, stems matched: public/assets/launch-filters.js). When no card has every
  // word, the cards with some of them stay, the same as the server's "closest matches".
  // a long list folds to the first SHOWN cards behind "Show all N tools" (the button is in the page, hidden, only when the list is long)
  const SHOWN = 24, more = document.getElementById('tp-more');
  let open = !more;
  const fold = () => grid.classList.toggle('tp-folded', !open && !input.value.trim());
  if (more) {
    more.hidden = false;
    more.addEventListener('click', () => { open = true; fold(); more.parentElement.hidden = true; cards[SHOWN]?.querySelector('a')?.focus({ preventScroll: true }); });
  }
  const show = () => {
    const words = searchWords(input.value.trim().toLowerCase());
    fold();
    if (more && !open) more.parentElement.hidden = !!words.length;
    if (!words.length) { cards.forEach(c => { c.hidden = false; }); live.textContent = ''; return; }
    let hit = cards.map((_, i) => words.every(w => text[i].includes(w)));
    const exact = hit.some(Boolean);
    if (!exact) hit = cards.map((_, i) => words.some(w => text[i].includes(w)));
    let shown = 0;
    cards.forEach((c, i) => { c.hidden = !hit[i]; if (hit[i]) shown++; });
    const b = n => Object.assign(document.createElement('b'), { textContent: String(n) });
    if (!shown) live.replaceChildren('No tool matches. Press Search, or ask for a free setup.');
    else if (!exact && words.length >= 3) live.replaceChildren('Press Search to have your sentence read as filters. Until then, the ', b(shown), shown === 1 ? ' closest match.' : ' closest matches.');
    else if (!exact) live.replaceChildren('No tool has every word. Showing the ', b(shown), shown === 1 ? ' closest match.' : ' closest matches.');
    else live.replaceChildren('Scanning ', b(total), ' tools: ', b(shown), shown === 1 ? ' match' : ' matches');
  };
  fold();
  let timer;
  input.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(show, 120); });
  // on load the server has already chosen the cards for this search (including the closest matches), so they are left as they are
}

// Example tasks typed into the empty search box, one after another (the placeholder only; the real field never changes)
if (input && motion && !input.value) {
  const tasks = ['transcribe my meetings', 'tailor my resume to a job', 'run AI on my own computer', 'automate my email', 'test my chatbot for weaknesses', 'schedule social posts'];
  const base = input.placeholder;
  let t = 0, i = 0, dir = 1, stopped = false;
  const stop = () => { stopped = true; input.placeholder = base; };
  input.addEventListener('focus', stop);
  input.addEventListener('input', stop);
  const tick = () => {
    if (stopped) return;
    const word = tasks[t];
    i += dir;
    input.placeholder = `Find a free AI tool to ${word.slice(0, i)}${i < word.length || dir < 0 ? '|' : ''}`;
    let wait = dir > 0 ? 70 : 35;
    if (dir > 0 && i >= word.length) { dir = -1; wait = 1400; }
    else if (dir < 0 && i <= 0) { dir = 1; t = (t + 1) % tasks.length; wait = 400; }
    setTimeout(tick, wait);
  };
  setTimeout(tick, 1500);
}

// Tilt: toward the mouse, with a light that follows it. Mouse only, never for reduced motion.
if (grid && motion && fine) {
  let frame = 0;
  grid.addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse') return;
    const card = e.target.closest && e.target.closest('.tp-card');
    grid.querySelectorAll('.tp-card.tilting').forEach(c => { if (c !== card) reset(c); });
    if (!card) return;
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      const r = card.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
      card.style.setProperty('--ry', `${((x - 0.5) * 10).toFixed(2)}deg`);
      card.style.setProperty('--rx', `${((0.5 - y) * 8).toFixed(2)}deg`);
      card.style.setProperty('--mx', `${(x * 100).toFixed(1)}%`);
      card.style.setProperty('--my', `${(y * 100).toFixed(1)}%`);
      card.classList.add('tilting');
    });
  });
  const reset = c => { c.classList.remove('tilting'); c.style.removeProperty('--rx'); c.style.removeProperty('--ry'); };
  grid.addEventListener('pointerleave', () => { cancelAnimationFrame(frame); grid.querySelectorAll('.tp-card.tilting').forEach(reset); });
}
