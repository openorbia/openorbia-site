// /will-it-run/: "Will it run on my computer?" The visitor picks how much RAM their computer has; each local-AI tool whose docs state a
// RAM need shows whether that meets it (lib/ram-needs.js). Nothing is read from the visitor's computer: browsers can't report RAM
// reliably (navigator.deviceMemory is Chrome-only and stops at 8 GB) or graphics memory, so the page asks instead of guessing.
// Without JavaScript the table still shows each tool's stated need. public/assets/will-it-run.js only fills in the verdicts.

import { esc } from './html.js';
import { layout } from './layout.js';
import { asset } from './asset-versions.js';
import { formatChecked } from '../public/assets/facts.js';
import { TOOLS, toolBySlug } from '../public/assets/tools.js';
import { RAM_NEEDS, RAM_CHECKED, ramVerdict } from './ram-needs.js';

export const RAM_CHOICES = [4, 8, 16, 32, 64];
export const DEFAULT_RAM = 16;
const ICON = { ok: '✅', slow: '⚠️', no: '❌' };

const need = n => [n.minGB ? `${n.minGB} GB minimum` : '', n.recommendedGB ? `${n.recommendedGB} GB recommended` : ''].filter(Boolean).join(', ');
const host = u => { try { const x = new URL(u); return x.hostname.replace(/^www\./, '') + x.pathname; } catch { return u; } };

export function renderWillItRun() {
  const rows = RAM_NEEDS.filter(n => toolBySlug(n.slug)).map(n => {
    const t = toolBySlug(n.slug), v = ramVerdict(n, DEFAULT_RAM);
    return `<li class="wir-row" data-min="${n.minGB || ''}" data-rec="${n.recommendedGB || ''}"><div class="alt api-row"><span><b><a href="/tool/${esc(t.slug)}/">${esc(t.name)}</a></b>
  <span class="alt-d"><span class="api-k">The docs say:</span> ${esc(need(n))}. ${esc(n.note)}</span>
  <span class="wir-verdict wir-${v.level}" data-verdict><span aria-hidden="true">${ICON[v.level]}</span> <span data-verdict-text>${esc(v.text)}</span> <span class="wir-for">(for <span data-ram>${DEFAULT_RAM}</span> GB)</span></span>
  <span class="alt-d"><span class="api-k">Source:</span> “${esc(n.quote)}”, <a href="${esc(n.source)}" target="_blank" rel="noopener">${esc(host(n.source))}</a></span></span></div></li>`;
  }).join('');
  const listed = new Set(RAM_NEEDS.map(n => n.slug));
  const silent = TOOLS.filter(t => t.localAI && !t.founder && !listed.has(t.slug));
  const body = `<section class="lboard-hero cat-hero">
  <span class="badge"><i></i>Local AI · RAM check</span>
  <h1>Will it run on <em>my computer?</em></h1>
  <p>Pick how much memory (RAM) your computer has. Each tool below shows whether that meets the RAM its own docs ask for. We only use numbers the docs state; where they give none, we say so.</p>
  <p class="cat-how">We don't read anything from your computer: browsers can't report RAM reliably, so we ask. RAM isn't everything either: the model you pick, your graphics card and free disk space matter too.</p>
</section>
<section class="about wir-pick" aria-labelledby="wir-h">
  <h2 id="wir-h">My computer has</h2>
  <fieldset class="wir-choices"><legend class="sr">RAM</legend>${RAM_CHOICES.map(g => `<label class="check"><input type="radio" name="ram" value="${g}"${g === DEFAULT_RAM ? ' checked' : ''}> ${g}${g === 64 ? '+' : ''} GB</label>`).join('')}</fieldset>
  <p class="wir-status" id="wir-status" role="status" aria-live="polite"></p>
</section>
<section class="alts cat-topic" aria-labelledby="wir-list-h">
  <h2 id="wir-list-h">Tools whose docs state a RAM need</h2>
  <ul class="alt-list" id="wir-list">${rows}</ul>
</section>
<section class="about cat-more" aria-labelledby="wir-silent-h">
  <h2 id="wir-silent-h">Not stated in the docs</h2>
  <p>These work with local AI, but their docs give no RAM figure. What they need depends mostly on the model you run with them.</p>
  <p>${silent.map(t => `<a href="/tool/${esc(t.slug)}/">${esc(t.name)}</a>`).join(' · ')}</p>
  <p class="tool-note">RAM needs checked against each tool's docs ${esc(formatChecked(RAM_CHECKED))}. <a href="/collection/self-hosted/">Self-hosted tools</a> · <a href="/how-we-check/">How we check tools</a></p>
</section>
<script src="${asset('will-it-run.js')}" defer></script>`;
  return layout({
    title: 'Will it run on my computer? RAM needs of local AI tools | OpenOrbia',
    description: 'Pick your RAM and see which free local AI tools meet the RAM their own docs ask for: Jan, AnythingLLM, RAGFlow and more. Nothing guessed.',
    path: '/will-it-run/',
    body,
  });
}

export const willItRunResponse = () => new Response(renderWillItRun(), {
  status: 200, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=300' },
});
