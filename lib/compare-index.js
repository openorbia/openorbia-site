// /compare/: pick your own tools to compare, or say what you need and see which tools fit. Everything shown comes from the facts already
// on each tool (public/assets/tools.js), so this page never says anything a tool page does not, and it picks no winner: the filters only
// narrow the list to tools whose checked facts match. Without JavaScript the page still lists every tool and the ready-made comparisons;
// public/assets/compare-picker.js adds the filters and the side-by-side table.

import { esc } from './html.js';
import { layout } from './layout.js';
import { asset } from './asset-versions.js';
import { TOOLS, TOPICS } from '../public/assets/tools.js';
import { COMPARISONS, compareHref } from './compare.js';

export const MAX_PICKED = 4;

// What people say they want to do, for each topic key in TOPICS
export const TASK_LABELS = {
  chat: 'Chat with an AI', 'local-ai': 'Run AI on my own computer', models: 'Run open AI models', documents: 'Ask questions about my documents',
  automation: 'Automate tasks between apps', agents: 'Build AI agents', 'chatbot-builder': 'Build a chatbot for my site', social: 'Schedule social posts',
  email: 'Handle email', search: 'Search with AI and sources', images: 'Make AI images', transcription: 'Transcribe audio', meetings: 'Summarize meetings',
  'job-search': 'Search for jobs', resume: 'Write or improve a resume', 'cover-letter': 'Write a cover letter', applications: 'Track job applications',
  interview: 'Practice interviews', linkedin: 'Improve my LinkedIn', 'llm-testing': 'Test AI apps for weaknesses', 'llm-safety': 'Add safety guardrails',
  soc: 'Run a security operations center', 'alert-triage': 'Triage security alerts', pentest: 'Penetration testing',
  code: 'Write code with AI', speech: 'Turn text into speech', music: 'Make music with AI', video: 'Make AI videos',
  browser: 'Browse the web with AI', seo: 'Improve my site for search and AI search', 'code-review': 'Review my code for security issues',
  writing: 'Improve my writing', translation: 'Translate text', calendar: 'Plan my calendar',
};

const base = v => String(v || '').replace(/ \(.*\)$/, '');

export function renderCompareIndex() {
  const used = [...new Set(TOOLS.flatMap(t => TOPICS[t.slug] || []))].filter(k => TASK_LABELS[k]);
  const tasks = used.sort((a, b) => TASK_LABELS[a].localeCompare(TASK_LABELS[b]));
  const rows = TOOLS.map(t => {
    const f = t.facts || {}, paid = (f.paidDeps && f.paidDeps.level) || '';
    return `<li class="cmpx-row" data-slug="${esc(t.slug)}" data-topics="${esc((TOPICS[t.slug] || []).join(' '))}" data-card="${esc(f.cardRequired || 'unknown')}" data-data="${esc(base(f.dataLocation))}" data-setup="${esc(f.setup || '')}" data-paid="${esc(paid)}" data-local="${t.localAI ? 1 : 0}">
  <label class="check"><input type="checkbox" class="cmpx-pick" value="${esc(t.slug)}"> <span><b>${esc(t.name)}</b> <span class="alt-d">${esc(t.description)}</span></span></label>
  <a class="cmpx-open" href="/tool/${esc(t.slug)}/">Tool page</a>
</li>`;
  }).join('\n');
  const ready = COMPARISONS.map(c => `<li><a href="${compareHref(c)}">${esc(c.name)}</a> <span class="alt-d">${esc(c.job)}</span></li>`).join('');
  const body = `<section class="lboard-hero cat-hero">
  <span class="badge"><i></i>Compare · ${TOOLS.length} tools</span>
  <h1>Compare free AI tools, <em>side by side</em></h1>
  <p>Say what you need, then pick up to ${MAX_PICKED} tools to see the free tier, whether a card is needed, where your data goes, setup, paid parts and the catch next to each other. Every fact is the one on the tool's own page, checked against its official docs. We don't pick a winner: the filters only narrow the list.</p>
</section>
<section class="about cmpx-filters" aria-labelledby="cmpx-f-h">
  <h2 id="cmpx-f-h">What do you need?</h2>
  <p class="tool-note">Filters need JavaScript; without it, every tool is listed below.</p>
  <label class="cmpx-task">I want to <select id="cmpx-task"><option value="">do anything</option>${tasks.map(k => `<option value="${esc(k)}">${esc(TASK_LABELS[k])}</option>`).join('')}</select></label>
  <fieldset class="wir-choices"><legend class="sr">Must have</legend>
    <label class="check"><input type="checkbox" data-f="nocard"> No card needed</label>
    <label class="check"><input type="checkbox" data-f="local"> Works with local AI</label>
    <label class="check"><input type="checkbox" data-f="mine"> Data stays on my computer or server</label>
    <label class="check"><input type="checkbox" data-f="nopaid"> No paid service needed</label>
    <label class="check"><input type="checkbox" data-f="noinstall"> No install (runs in the browser)</label>
  </fieldset>
  <p class="wir-status" id="cmpx-status" role="status" aria-live="polite"></p>
</section>
<section class="alts cat-topic" aria-labelledby="cmpx-list-h">
  <h2 id="cmpx-list-h">Tools</h2>
  <p class="tool-note">Tick the tools to compare (up to ${MAX_PICKED}).</p>
  <ul class="alt-list" id="cmpx-list">${rows}</ul>
</section>
<section class="about cmpx-out" id="cmpx-out" aria-labelledby="cmpx-out-h" hidden>
  <h2 id="cmpx-out-h">Side by side</h2>
  <div id="cmpx-table"></div>
  <p class="tool-note" id="cmpx-note"></p>
  <p><button type="button" class="btn" id="cmpx-copy">Copy link to this comparison</button> <span class="tool-note" id="cmpx-copied" role="status"></span></p>
</section>
<section class="about cat-more" aria-labelledby="cmpx-ready-h">
  <h2 id="cmpx-ready-h">Ready-made comparisons</h2>
  <ul>${ready}</ul>
  <p class="tool-note">Free means what each tool's page says it means. A card, a paid service or a limit shows as its own row, never hidden. <a href="/how-we-check/">How we check tools</a></p>
</section>
<script type="module" src="${asset('compare-picker.js')}"></script>`;
  return layout({
    title: 'Compare free AI tools side by side | OpenOrbia',
    description: 'Pick free AI tools and compare free tier, card, data location, setup and the catch side by side, from their official docs. No winner picked.',
    path: '/compare/',
    body,
  });
}

export const compareIndexResponse = () => new Response(renderCompareIndex(), {
  status: 200, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=300' },
});
