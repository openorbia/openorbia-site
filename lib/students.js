// /students/: free AI tools for students. Built for the university library guides that list free AI tools: every tool here is free
// with no card, needs no paid service to do its main job, and works in a browser or as a desktop app (no servers or terminal), using
// fits() from public/assets/stack-pick.js, the same checked-facts-only pick as /hub/ and /stack/. Each card says where your data goes,
// because that is what library guides warn about. Browser tools first, then desktop apps; never ranked as best.
import { esc } from './html.js';
import { layout } from './layout.js';
import { asset } from './asset-versions.js';
import { TOOLS, TOPICS } from '../public/assets/tools.js';
import { fits } from '../public/assets/stack-pick.js';
import { signUp } from '../public/assets/finder-pick.js';
import { stackRank } from './stack.js';
import { TRY_ON } from './tool-pages.js';

export const STUDENTS_SHOW = 8;
export const STUDENT_ANSWERS = { c: 'laptop', k: 'never', p: 'any' };

// [id, name, what it is for, TOPICS keys, what the description must say (optional)]
export const STUDENT_SECTIONS = [
  ['research', 'Research with sources', 'Search the web with citations, and ask questions about your readings and PDFs.', ['search', 'documents'], null],
  ['notes', 'Lecture notes and transcripts', 'Turn recorded lectures, interviews and meetings into text.', ['transcription', 'meetings'], null],
  ['writing', 'Writing and translation', 'Draft, rewrite, check and translate text.', ['writing', 'translation'], null],
  ['chat', 'Study chat', 'Ask an AI to explain a topic, quiz you or check your reasoning.', ['chat'], null],
  ['coding', 'Coding for class', 'Write, explain and debug code.', ['code', 'code-review'], null],
  ['images', 'Images for slides and projects', 'Make and edit images and diagrams.', ['images'], null],
];

// tools built for developers or security teams (APIs, SDKs, scanners) are left out: they are not study tools
const NOT_FOR_STUDENTS = /\bAPIs?\b|\bSDK\b|\bscan|vulnerab|for developers/i;
export const studentFits = t => fits(t, STUDENT_ANSWERS) && !NOT_FOR_STUDENTS.test(`${t.name} ${t.description}`);
const local = t => /^(Runs on your computer|Your server)/.test(t.facts.dataLocation || '');
export const dataLabel = t => (local(t) ? 'Your data stays on your computer' : 'Your data goes to the vendor');

// most students have only a browser, so ready-in-the-browser tools come first, then desktop apps; each group most GitHub stars first
const browserFirst = t => (t.facts.setup === 'Browser, ready to use' ? 0 : 1);

export function studentTools([, , , topics, need], rank = stackRank()) {
  const order = new Map(rank.map((s, i) => [s, i]));
  return TOOLS.filter(t => studentFits(t) && topics.some(k => (TOPICS[t.slug] || []).includes(k)) && (!need || need.test(t.description)))
    .sort((a, b) => browserFirst(a) - browserFirst(b) || (order.get(a.slug) ?? 1e9) - (order.get(b.slug) ?? 1e9));
}

const chip = c => `<span class="fnd-chip">${esc(c)}</span>`;
const toolCard = t => `<li class="hub-tool"><a href="/tool/${esc(t.slug)}/"><b>${esc(t.name)}</b><span>${esc(t.description)}</span></a>
<div class="fnd-chips">${[t.facts.setup, 'No card', signUp(t), dataLabel(t)].filter(Boolean).map(chip).join('')}${TRY_ON[t.slug] ? `<a class="fnd-chip try" href="/try/#${esc(TRY_ON[t.slug])}">▶ Try free in your browser</a>` : ''}</div>
<button class="fnd-save" type="button" data-save="${esc(t.slug)}" aria-pressed="false" hidden>☆ Save</button></li>`;

export function studentCounts() {
  const all = TOOLS.filter(studentFits);
  return { all: all.length, local: all.filter(local).length, browser: all.filter(t => t.facts.setup === 'Browser, ready to use').length };
}

export function renderStudents() {
  const rank = stackRank(), n = studentCounts();
  const sections = STUDENT_SECTIONS.map(sec => {
    const [id, name, blurb] = sec, tools = studentTools(sec, rank), shown = tools.slice(0, STUDENTS_SHOW);
    if (!shown.length) return '';
    return `<section class="hub-sec" id="${id}" aria-labelledby="stu-${id}-h"><div class="hub-sec-head"><h2 id="stu-${id}-h">${esc(name)} <span>${tools.length} free tools</span></h2><p>${esc(blurb)}</p></div>
<ul class="hub-tools">${shown.map(toolCard).join('')}</ul>
${shown.length > 1 ? `<p class="hub-links"><a href="/compare/?tools=${shown.slice(0, 4).map(t => esc(t.slug)).join(',')}">Compare the top ${Math.min(4, shown.length)} side by side</a></p>` : ''}</section>`;
  }).join('\n');
  const body = `<section class="lboard-hero hub-hero"><span class="badge"><i></i>For students · free tools only</span><h1>Free AI tools for students, <em>with the catch spelled out</em></h1>
<p>${n.all} AI tools that are free with no card, need no paid service to do their main job, and run in your browser or as a desktop app. ${n.local} of them keep your data on your own computer. Every fact is checked against the tool's official docs, and nobody can pay to be listed.</p>
<nav class="hub-jump" aria-label="Jump to a kind of tool">${STUDENT_SECTIONS.map(([id, name]) => `<a href="#${id}">${esc(name)}</a>`).join('')}</nav>
</section>
<section class="hub-sec" aria-labelledby="stu-check-h"><div class="hub-sec-head"><h2 id="stu-check-h">Before you use any AI tool for coursework</h2></div>
<ul class="stu-checks"><li><b>Check your course's AI policy.</b> Your instructor decides whether and how AI may be used.</li>
<li><b>Know where your data goes.</b> Tools marked "Your data goes to the vendor" send what you type or upload to the company's servers. Don't upload anything private or that you don't have the right to share.</li>
<li><b>Check the facts.</b> AI can make up sources and quotes. Verify every citation in the original.</li>
<li><b>Free plans change.</b> Each tool page shows when we last checked it, with links to the official pages.</li></ul></section>
${sections}
<p class="fnd-note hub-note">Tools that work in a browser come first, then desktop apps, each most GitHub stars first. Not ranked as best. "No sign-up needed" shows only where we checked the tool's docs for it. Librarians and teachers: you're welcome to link this page. For the data behind it, see the <a href="/ai-freedom-index/">AI Freedom Index</a>.</p>
<script type="module" src="${asset('workspace-button.js')}"></script>`;
  return layout({
    title: 'Free AI tools for students, no card needed | OpenOrbia',
    description: `${n.all} free AI tools for research, notes, writing and coding. No card, no paid service, and where your data goes, checked against each tool's docs.`,
    path: '/students/', body,
  });
}

export const studentsResponse = () => new Response(renderStudents(), {
  status: 200, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=300' },
});
