// The AI Finder's result as HTML, shared by the server (lib/finder.js, the ready-made goal pages) and the browser
// (public/assets/finder.js), so both show exactly the same thing. Every value is escaped; tool facts are shown as checked.
import { signUp } from './finder-pick.js?v=b962b797b5';

export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const card = t => (t.facts.cardRequired === 'no' ? 'No card' : 'Card asked, not charged');
const chips = t => [t.facts.setup, card(t), signUp(t)].filter(Boolean).map(c => `<span class="fnd-chip">${esc(c)}</span>`).join('');

function step(s, i) {
  if (!s.pick) {
    return `<li class="fnd-step none" style="--i:${i}"><span class="fnd-n">${i + 1}</span><div class="fnd-body"><span class="fnd-job">${esc(s.label)}</span>
<p class="fnd-empty">Nothing on the list fits this step with your answers yet. Allow a card, or pick a bigger computer above.</p></div></li>`;
  }
  const t = s.pick, f = t.facts, all = [t, ...s.more];
  return `<li class="fnd-step" style="--i:${i}"><span class="fnd-n">${i + 1}</span><div class="fnd-body"><span class="fnd-job">${esc(s.label)}</span>
<a class="fnd-pick" href="/tool/${esc(t.slug)}/"><b>${esc(t.name)}</b>${s.again ? ' <em class="fnd-again">same tool as above</em>' : ''}<span>${esc(t.description)}</span></a>
<div class="fnd-chips">${chips(t)}</div>
<dl class="fnd-facts"><div><dt>Free</dt><dd>${esc(f.freeTier)}</dd></div>${f.catch ? `<div><dt>Catch</dt><dd>${esc(f.catch)}</dd></div>` : ''}</dl>
<div class="fnd-acts"><button class="fnd-save" type="button" data-save="${esc(t.slug)}" aria-pressed="false">☆ Save</button>${s.more.length
    ? `<span class="fnd-more">Or: ${s.more.map(m => `<a href="/tool/${esc(m.slug)}/">${esc(m.name)}</a>`).join(', ')} · <a href="/compare/?tools=${all.map(x => esc(x.slug)).join(',')}">compare</a></span>` : ''}</div>
</div></li>`;
}

// steps from buildWorkflow; title is the goal's own words or its ready-made label
export function workflowHtml(title, steps) {
  const found = steps.filter(s => s.pick).length;
  return `<div class="fnd-head"><h2 id="fnd-h">Your free workflow: ${esc(title)} <span>${found} of ${steps.length} steps</span></h2>
<div class="fnd-tools"><button class="btn ghost" type="button" id="fnd-keep">☆ Save this workflow</button><button class="btn ghost" type="button" id="fnd-copy">Copy link</button></div></div>
<ol class="fnd-list">${steps.map(step).join('')}</ol>
<p class="fnd-note">Picked from checked facts only: each free tier, card and catch is from the tool's official docs, and nothing that needs a paid service. Most GitHub stars first. "No sign-up needed" shows only where we checked the docs for it.</p>`;
}

export const noMatchHtml = text => `<div class="fnd-head"><h2 id="fnd-h">We don't have a workflow for that yet</h2></div>
<p>Nothing on the list matched “${esc(text)}”. Try one of the goals above, <a href="/tools/?ai=1&amp;q=${encodeURIComponent(text)}">search the tools by meaning</a>, or <a href="/request/">tell us what you need</a> and we will look for a free tool.</p>`;
