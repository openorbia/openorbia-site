// /finder/: type a goal, get a free step-by-step workflow (public/assets/finder-pick.js matches and picks, finder-view.js draws it).
// It all runs here in the browser: what is typed is never sent anywhere, it only goes into this page's address so the result can be
// shared as a link. Saving a tool or a workflow keeps it in My Workspace, on this device (workspace-store.js).
import { TOOLS, TOPICS } from './tools.js?v=ef00117a65';
import { GOALS, stepsFor, buildWorkflow, readOptions, optionsQuery } from './finder-pick.js?v=b962b797b5';
import { workflowHtml, noMatchHtml } from './finder-view.js?v=9e64feb690';
import { wireSaveButtons, addFlow } from './workspace-store.js?v=3724f0bf59';

const root = document.getElementById('fnd');
if (root) {
  const rank = (root.dataset.rank || '').split(','), form = root.querySelector('form'), out = document.getElementById('fnd-out'), input = document.getElementById('fnd-q');
  const paint = wireSaveButtons(out);
  let current = null;

  const optionsFromForm = () => { const d = new FormData(form); return readOptions(optionsQuery({ q: d.get('q'), c: d.get('c'), k: d.get('k'), p: d.get('p') })); };
  const render = (o, scroll) => {
    const plan = stepsFor(o.q);
    if (!o.q.trim()) { out.hidden = true; return; }
    if (!plan.steps.length) { out.innerHTML = noMatchHtml(o.q); current = null; }
    else {
      const title = plan.label || o.q, steps = buildWorkflow(TOOLS, TOPICS, plan, o, rank);
      out.innerHTML = workflowHtml(title, steps);
      current = { title, q: o.q, c: o.c, k: o.k, p: o.p, steps: steps.map(s => [s.label, s.pick ? s.pick.slug : null]), at: new Date().toISOString().slice(0, 10) };
      paint();
    }
    out.hidden = false;
    for (const a of root.querySelectorAll('.fnd-idea')) a.classList.toggle('on', a.dataset.goal === plan.key);
    if (scroll) out.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
  };
  const go = scroll => {
    const o = optionsFromForm();
    // a ready-made goal keeps its own page address; anything typed goes into ?q=
    const key = root.dataset.goal && GOALS[root.dataset.goal] && o.q === GOALS[root.dataset.goal].label ? root.dataset.goal : null;
    const q = optionsQuery(o);
    history.replaceState(null, '', key ? `/finder/${key}/${q.replace(/^\?q=[^&]*&?/, '?')}` : `/finder/${q}`);
    render(o, scroll);
  };

  out.addEventListener('click', e => {
    if (e.target.id === 'fnd-copy') {
      navigator.clipboard.writeText(location.href).then(() => { e.target.textContent = 'Link copied'; }, () => { e.target.textContent = 'Copy the address bar'; });
    } else if (e.target.id === 'fnd-keep' && current) {
      addFlow(current);
      e.target.textContent = '★ Saved to My Workspace';
    }
  });

  // the address can carry the goal and the answers (a shared link)
  const o0 = readOptions(location.search);
  if (!o0.q && root.dataset.goal && GOALS[root.dataset.goal]) o0.q = GOALS[root.dataset.goal].label;
  if (o0.q) input.value = o0.q;
  for (const k of ['c', 'k', 'p']) { const el = form.querySelector(`input[name="${k}"][value="${o0[k]}"]`); if (el) el.checked = true; }
  if (location.search && o0.q) render(o0, false);

  form.addEventListener('submit', e => { e.preventDefault(); go(true); });
  form.addEventListener('change', e => { if (e.target.name !== 'q' && input.value.trim()) go(false); });
}
