// /stack/: answer four questions, get a free AI stack (public/assets/stack-pick.js does the picking). The answers live in the
// address, so a stack can be shared as a link. Runs entirely in the browser: no request is made for it.
import { TOOLS, TOPICS } from './tools.js?v=eab42ac66a';
import { readAnswers, answersQuery, buildStack } from './stack-pick.js?v=b41c280fb3';

const root = document.getElementById('stk');
if (root) {
  const rank = (root.dataset.rank || '').split(',');
  const form = root.querySelector('form'), out = document.getElementById('stk-out');
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const card = (t, i) => `<li class="stk-item" style="--i:${i}"><span class="stk-job">${esc(t.label)}</span>${t.pick
    ? `<a class="stk-pick" href="/tool/${esc(t.pick.slug)}/"><b>${esc(t.pick.name)}</b><span>${esc(t.pick.description)}</span><small>${esc(t.pick.facts.freeTier)}${t.pick.facts.cardRequired === 'no' && !/no card/i.test(t.pick.facts.freeTier) ? ' · No card' : ''} · ${esc(t.pick.facts.setup)}</small></a>${
      t.more.length ? `<span class="stk-more">Or: ${t.more.map(m => `<a href="/tool/${esc(m.slug)}/">${esc(m.name)}</a>`).join(', ')}</span>` : ''}`
    : '<span class="stk-none">Nothing on the list fits these answers yet. Try a bigger computer or allow a card.</span>'}</li>`;
  const render = a => {
    const stack = buildStack(TOOLS, TOPICS, a, rank), found = stack.filter(s => s.pick).length;
    out.innerHTML = `<div class="stk-head"><h2 id="stk-h">Your $0 AI stack <span>${found} of ${stack.length} jobs</span></h2>
<button class="btn ghost" type="button" id="stk-copy">Copy link to this stack</button></div>
<ol class="stk-list">${stack.map(card).join('')}</ol>
<p class="stk-note">Picked from checked facts only: free tiers, card and setup from each tool's official docs, never a tool that needs a paid service. Most GitHub stars first.</p>`;
    out.hidden = false;
    document.getElementById('stk-copy').addEventListener('click', e => {
      navigator.clipboard.writeText(location.href).then(() => { e.target.textContent = 'Link copied'; }, () => { e.target.textContent = 'Copy the address bar'; });
    });
  };
  const fromForm = () => { const d = new FormData(form); return readAnswers(answersQuery({ r: d.get('r'), c: d.get('c'), k: d.get('k'), p: d.get('p') })); };
  const a0 = readAnswers(location.search);
  for (const [k, v] of Object.entries(a0)) { const el = form.querySelector(`input[name="${k}"][value="${v}"]`); if (el) el.checked = true; }
  form.addEventListener('change', () => { const a = fromForm(); history.replaceState(null, '', answersQuery(a)); render(a); });
  form.addEventListener('submit', e => { e.preventDefault(); const a = fromForm(); history.replaceState(null, '', answersQuery(a)); render(a); out.scrollIntoView({ behavior: 'smooth', block: 'start' }); });
  if (location.search) render(a0);
}
