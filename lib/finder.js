// /finder/: the AI Finder. Say what you want to get done ("make YouTube videos for free") and get a step-by-step free workflow, one
// checked free tool per step (public/assets/finder-pick.js picks them, public/assets/finder-view.js draws them). Typed goals are matched
// in the visitor's browser (public/assets/finder.js) and never sent anywhere. Each ready-made goal also has its own page,
// /finder/<goal>/, built here on the server so it works without JavaScript and can be found in search.
import { esc } from './html.js';
import { layout } from './layout.js';
import { asset } from './asset-versions.js';
import { TOOLS, TOPICS } from '../public/assets/tools.js';
import { GOALS, FINDER_DEFAULTS, COMPUTERS, CARDS, PRIVACY, MAX_GOAL, stepsFor, buildWorkflow } from '../public/assets/finder-pick.js';
import { workflowHtml } from '../public/assets/finder-view.js';
import { stackRank } from './stack.js';

const SITE = 'https://www.openorbia.com';
export const FINDER_PATHS = ['/finder/', ...Object.keys(GOALS).map(k => `/finder/${k}/`)];
const HEADERS = { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=300' };

const radios = (name, legend, options) => `<fieldset class="stk-q"><legend>${legend}</legend><div class="stk-opts">${Object.entries(options).map(([v, o]) =>
  `<label class="stk-opt"><input type="radio" name="${name}" value="${v}"${FINDER_DEFAULTS[name] === v ? ' checked' : ''}><span>${esc(typeof o === 'string' ? o : o.label)}</span></label>`).join('')}</div></fieldset>`;

export function renderFinder(key = null) {
  const goal = key ? GOALS[key] : null, rank = stackRank();
  const steps = goal ? buildWorkflow(TOOLS, TOPICS, stepsFor(key), FINDER_DEFAULTS, rank) : null;
  const h1 = goal ? `${esc(goal.label)} <em>for free</em>` : 'What do you want to <em>get done?</em>';
  const body = `<section class="lboard-hero fnd-hero"><span class="badge"><i></i>AI Finder · $0 · no sign-up</span><h1>${h1}</h1>
<p>Say what you want to do. You get a step-by-step workflow with one free AI tool for each step, picked from ${TOOLS.length} tools whose free tier, card and catch we checked against their official docs. What you type stays in your browser.</p>
<div class="fnd" id="fnd" data-rank="${esc(rank.join(','))}"${key ? ` data-goal="${esc(key)}"` : ''}>
<form class="fnd-form" action="/finder/" method="get" role="search">
<label class="fnd-ask"><span class="sr-only">Your goal</span><input type="search" name="q" id="fnd-q" maxlength="${MAX_GOAL}" autocomplete="off" placeholder="I want to make YouTube videos for free" value="${goal ? esc(goal.label) : ''}"><button class="btn pri" type="submit">Find my tools</button></label>
<p class="fnd-ideas"><span>Or pick one:</span> ${Object.entries(GOALS).map(([k, g]) => `<a class="fnd-idea${k === key ? ' on' : ''}" href="/finder/${k}/" data-goal="${k}">${esc(g.label)}</a>`).join(' ')}</p>
<details class="fnd-opts"><summary>Your setup: what you can run, card, privacy</summary>
${radios('c', 'What can you run?', COMPUTERS)}
${radios('k', 'Your card?', CARDS)}
${radios('p', 'Where may your data go?', PRIVACY)}
</details>
</form>
<section class="fnd-out" id="fnd-out" aria-labelledby="fnd-h" aria-live="polite"${steps ? '' : ' hidden'}>${steps ? workflowHtml(goal.label, steps) : ''}</section>
<noscript><p>Typing a goal needs JavaScript. Without it, pick one of the goals above, or <a href="/tools/">filter all tools on /tools/</a>.</p></noscript>
</div>
<p class="fnd-also">Saved tools and workflows go to <a href="/workspace/">My Workspace</a>, on this device only. Want one tool per job instead? <a href="/stack/">Build my free AI stack</a>.</p>
</section>
<script type="module" src="${asset('finder.js')}"></script>`;
  const jsonLd = steps ? {
    '@context': 'https://schema.org', '@type': 'HowTo', name: `${goal.label} for free with AI`,
    step: steps.filter(s => s.pick).map((s, i) => ({ '@type': 'HowToStep', position: i + 1, name: s.label, text: `${s.pick.name}: ${s.pick.description}`, url: `${SITE}/tool/${s.pick.slug}/` })),
  } : null;
  return layout({
    title: goal ? `${goal.label} for free with AI | OpenOrbia` : 'AI Finder: a free AI workflow for what you want to do | OpenOrbia',
    description: goal ? finderDescription(goal.label, steps)
      : `Tell OpenOrbia what you want to do and get a step-by-step workflow of free AI tools, from ${TOOLS.length} tools checked against their official docs. No sign-up.`,
    path: key ? `/finder/${key}/` : '/finder/', body, jsonLd,
  });
}

// Short enough to show in full in search results (160 characters): as many steps as fit, then the check note
export function finderDescription(label, steps) {
  const parts = steps.filter(s => s.pick).map(s => `${s.label[0].toLowerCase()}${s.label.slice(1)} with ${s.pick.name}`);
  const end = ". Free plans checked against each tool's docs.";
  for (let n = parts.length; n > 1; n--) { const d = `${label} for $0: ${parts.slice(0, n).join(', ')}${end}`; if (d.length <= 160) return d; }
  return `${label} for $0: ${parts[0] || 'a free workflow'}${end}`;
}

export const finderResponse = (key = null) => {
  if (key !== null && !Object.hasOwn(GOALS, key)) {
    const body = layout({ title: 'Goal not found | OpenOrbia', description: 'This AI Finder goal is not on OpenOrbia.', path: '/finder/', noindex: true,
      body: '<section class="lboard-hero"><span class="badge"><i></i>404</span><h1>That goal <em>is not here</em>.</h1>\n<p>Try <a href="/finder/">the AI Finder</a>.</p></section>' });
    return new Response(body, { status: 404, headers: { ...HEADERS, 'cache-control': 'no-store' } });
  }
  return new Response(renderFinder(key), { status: 200, headers: HEADERS });
};
