// /hub/: the OpenOrbia AI Hub. One page that starts every way of finding a free AI tool: the AI Finder (a goal in plain words), the
// Launch List, side-by-side comparisons, My Workspace and Launch Week, then one section per kind of job (Chat, Images, Video, Coding,
// Research, Voice, Automation and agents) with the free tools for it. Built only from the facts already on each tool, picked the way
// /stack/ and the AI Finder pick (fits() in public/assets/stack-pick.js: checked facts only, never a tool that needs a paid service),
// most GitHub stars first. No winner is claimed: the sections list tools, they do not rank them as best.
import { esc } from './html.js';
import { layout } from './layout.js';
import { asset } from './asset-versions.js';
import { TOOLS, TOPICS } from '../public/assets/tools.js';
import { fits } from '../public/assets/stack-pick.js';
import { signUp, MAX_GOAL } from '../public/assets/finder-pick.js';
import { stackRank } from './stack.js';
import { TRY_ON } from './tool-pages.js';

export const HUB_SHOW = 6;

// [id, name, what it is for, TOPICS keys, what the description must say (optional), the AI Finder goal to start from]
export const HUB_SECTIONS = [
  ['chat', 'AI Chat', 'Chat apps for open and cloud models.', ['chat'], /chat (app|interface)|ai chat|chatting|assistant/i, 'business'],
  ['images', 'AI Images', 'Make and edit images, logos and thumbnails.', ['images'], /(make|create|generat|edit)\w*( and edit)? (ai )?images|image (and video )?generat|diffusion|ai images/i, 'images'],
  ['video', 'AI Video', 'Make and edit videos.', ['video'], null, 'youtube'],
  ['voice', 'AI Voice', 'Text-to-speech, voiceovers and transcripts.', ['speech', 'transcription'], /text-to-speech|reads text aloud|voice generation|audiobook|transcri|speech-to-text|speech recognition/i, 'podcast'],
  ['coding', 'AI Coding', 'Write and review code with AI.', ['code', 'code-review'], null, 'code'],
  ['research', 'AI Research', 'Search with sources and ask your documents.', ['search', 'documents'], /search|research|\bask|question|chat with/i, 'research'],
  ['agents', 'AI Agents & Automation', 'Agents and workflows that do the busywork.', ['automation', 'agents'], null, 'business'],
];

const ANY = { c: 'power', k: 'ok', p: 'any' };
export function hubTools([, , , topics, need], rank = stackRank()) {
  const order = new Map(rank.map((s, i) => [s, i]));
  return TOOLS.filter(t => fits(t, ANY) && topics.some(k => (TOPICS[t.slug] || []).includes(k)) && (!need || need.test(t.description)))
    .sort((a, b) => (order.get(a.slug) ?? 1e9) - (order.get(b.slug) ?? 1e9));
}

const chip = c => `<span class="fnd-chip">${esc(c)}</span>`;
const toolCard = t => `<li class="hub-tool"><a href="/tool/${esc(t.slug)}/"><b>${esc(t.name)}</b><span>${esc(t.description)}</span></a>
<div class="fnd-chips">${[t.facts.setup, t.facts.cardRequired === 'no' ? 'No card' : 'Card asked, not charged', signUp(t)].filter(Boolean).map(chip).join('')}${TRY_ON[t.slug] ? `<a class="fnd-chip try" href="/try/#${esc(TRY_ON[t.slug])}">▶ Try free in your browser</a>` : ''}</div>
<button class="fnd-save" type="button" data-save="${esc(t.slug)}" aria-pressed="false" hidden>☆ Save</button></li>`;

const DOORS = [
  ['/finder/', 'AI Finder', 'Say what you want to do, get a free step-by-step workflow.'],
  ['/tools/', 'Discover', `All ${TOOLS.length} free tools, checked against their docs.`],
  ['/compare/', 'Compare', 'Free tier, card, account, data and license side by side.'],
  ['/stack/', 'My free stack', 'Four questions, one free tool per job.'],
  ['/workspace/', 'My Workspace', 'Your saved tools, lists and workflows, on this device.'],
  ['/launches/', 'Launch Week', 'New tools every week. Vote, or launch your own.'],
];

export function renderHub() {
  const rank = stackRank();
  const sections = HUB_SECTIONS.map(sec => {
    const [id, name, blurb, , , goal] = sec, tools = hubTools(sec, rank), shown = tools.slice(0, HUB_SHOW);
    return `<section class="hub-sec" id="${id}" aria-labelledby="hub-${id}-h"><div class="hub-sec-head"><h2 id="hub-${id}-h">${esc(name)} <span>${tools.length} free tools</span></h2><p>${esc(blurb)}</p></div>
<ul class="hub-tools">${shown.map(toolCard).join('')}</ul>
<p class="hub-links"><a href="/compare/?tools=${shown.slice(0, 4).map(t => esc(t.slug)).join(',')}">Compare the top ${Math.min(4, shown.length)}</a> · <a href="/finder/${esc(goal)}/">A free workflow to start from</a></p></section>`;
  }).join('\n');
  const body = `<section class="lboard-hero hub-hero"><span class="badge"><i></i>AI Hub · free tools only</span><h1>Find the right free AI, <em>and know the catch</em></h1>
<p>Every tool here has its free tier, card, catch and setup checked against its official docs. Start with what you want to get done.</p>
<form class="fnd-form hub-ask" action="/finder/" method="get" role="search"><label class="fnd-ask"><span class="sr-only">What do you want to do?</span><input type="search" name="q" maxlength="${MAX_GOAL}" autocomplete="off" placeholder="I want to make YouTube videos for free" required><button class="btn pri" type="submit">Find my tools</button></label></form>
<nav class="hub-doors" aria-label="AI Hub">${DOORS.map(([href, t, d]) => `<a class="hub-door" href="${href}"><b>${esc(t)}</b><span>${esc(d)}</span></a>`).join('')}</nav>
<nav class="hub-jump" aria-label="Jump to a kind of tool">${HUB_SECTIONS.map(([id, name]) => `<a href="#${id}">${esc(name)}</a>`).join('')}</nav>
</section>
${sections}
<p class="fnd-note hub-note">Listed most GitHub stars first, not ranked as best. "No sign-up needed" shows only where we checked the tool's docs for it. Nothing that needs a paid service is listed here.</p>
<script type="module" src="${asset('workspace-button.js')}"></script>`;
  return layout({
    title: 'AI Hub: free AI tools for chat, images, video, voice, coding and research | OpenOrbia',
    description: `Find the right free AI tool for chat, images, video, voice, coding, research and automation. ${TOOLS.length} tools with free tiers, cards and catches checked against their official docs.`,
    path: '/hub/', body,
  });
}

export const hubResponse = () => new Response(renderHub(), {
  status: 200, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=300' },
});
