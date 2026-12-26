// /stack/: "Build my free AI stack". The page is the four questions as plain radio buttons; public/assets/stack.js builds the stack in
// the visitor's browser from the Launch List (public/assets/stack-pick.js). The order it picks in, most GitHub stars first
// (data/stars.json), is written into the page, so the browser needs nothing else.

import { esc } from './html.js';
import { layout } from './layout.js';
import { asset } from './asset-versions.js';
import { TOOLS } from '../public/assets/tools.js';
import { ROLES, COMPUTERS, CARDS, PRIVACY, DEFAULTS } from '../public/assets/stack-pick.js';
import STARS from '../data/stars.json' with { type: 'json' };

export const stackRank = (tools = TOOLS, stars = STARS.stars) => tools.map((t, i) => ({ t, i, s: stars[t.repo] || 0 }))
  .sort((a, b) => b.s - a.s || a.i - b.i).map(x => x.t.slug);

const group = (name, legend, options) => `<fieldset class="stk-q"><legend>${legend}</legend><div class="stk-opts">${Object.entries(options).map(([v, o]) =>
  `<label class="stk-opt"><input type="radio" name="${name}" value="${v}"${DEFAULTS[name] === v ? ' checked' : ''}><span>${esc(typeof o === 'string' ? o : o.label)}</span></label>`).join('')}</div></fieldset>`;

export function renderStack() {
  const body = `<section class="lboard-hero"><span class="badge"><i></i>$0 · no sign-up</span><h1>Build my free <em>AI stack</em></h1>
<p>Answer four questions. You get one free AI tool for each job you do, picked from ${TOOLS.length} tools whose free tier, card and catch we checked against their official docs. It all runs in your browser.</p></section>
<div class="stk" id="stk" data-rank="${esc(stackRank().join(','))}">
<form class="stk-form" action="/stack/" method="get">
${group('r', '1. What do you do?', ROLES)}
${group('c', '2. What can you run?', COMPUTERS)}
${group('k', '3. Your card?', CARDS)}
${group('p', '4. Where may your data go?', PRIVACY)}
<p><button class="btn" type="submit">Build my stack</button></p>
</form>
<section class="stk-out" id="stk-out" aria-labelledby="stk-h" aria-live="polite" hidden></section>
<noscript><p>This page builds your stack in your browser with JavaScript. Without it, <a href="/tools/">filter all tools on /tools/</a>.</p></noscript>
</div>
<script type="module" src="${asset('stack.js')}"></script>`;
  return layout({
    title: 'Build my free AI stack: one checked free tool per job | OpenOrbia',
    description: `Answer four questions and get a $0 AI stack: one free AI tool for each job you do, from ${TOOLS.length} tools checked against their official docs. No sign-up.`,
    path: '/stack/', body,
  });
}

export const stackResponse = () => new Response(renderStack(), {
  status: 200, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=300' },
});
