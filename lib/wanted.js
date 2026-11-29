// /wanted/: the "Free alternative wanted" board. Jobs people want a free AI tool for, where the Launch List has no checked free tool yet.
// Makers see what to build; visitors can ask for the same thing (/request/, prefilled) or for something new.
//
// The list is data/wanted.json, edited by pull request, so nothing is published without the founder choosing it. An item is either a
// gap OpenOrbia found itself ("openorbia-gap", e.g. a paid tool with no free match for /alternatives/) or a visitor's request from
// /request/ that the visitor agreed to publish ("visitor-request", task text only). No upvotes yet: those would need a new database
// table. test/wanted.test.js checks every item.

import { esc, categoryName } from './html.js';
import { layout } from './layout.js';
import { formatChecked } from '../public/assets/facts.js';
import { toolBySlug, CATEGORIES } from '../public/assets/tools.js';
import DATA from '../data/wanted.json' with { type: 'json' };

export const SOURCES = { 'openorbia-gap': 'Gap on the Launch List', 'visitor-request': 'Asked for by a visitor' };
export const TASK_MAX = 120;
export const WANTED = (DATA.items || []);

// -> [] when an item is fine, else what is wrong (used by the tests, so a bad edit to data/wanted.json fails before it is merged)
export function wantedProblems(item) {
  const p = [];
  const text = (v, max) => typeof v === 'string' && v.trim() && v.length <= max;
  if (!/^[a-z0-9-]{2,40}$/.test(item.id || '')) p.push('id: lowercase letters, digits and dashes');
  if (!text(item.title, 80)) p.push('title: up to 80 characters');
  if (!text(item.task, TASK_MAX)) p.push(`task: up to ${TASK_MAX} characters`);
  if (!Object.hasOwn(CATEGORIES, item.audience)) p.push('audience: biz, job or sec');
  if (!Object.hasOwn(SOURCES, item.source)) p.push('source: openorbia-gap or visitor-request');
  if (!formatChecked(item.added)) p.push('added: a real YYYY-MM-DD date');
  if (item.listedAs !== undefined && !toolBySlug(item.listedAs)) p.push('listedAs: a Launch List slug');
  // nothing personal, and no links: a visitor's words only
  if (/@|https?:\/\/|www\./i.test(`${item.title} ${item.task}`)) p.push('title/task: no email addresses or links');
  return p;
}

export const requestHref = item => `/request/?task=${encodeURIComponent(item.task)}&audience=${encodeURIComponent(item.audience)}`;

export function renderWanted(items = WANTED) {
  const open = items.filter(i => !i.listedAs), done = items.filter(i => i.listedAs);
  const card = i => `<li><div class="alt api-row"><span><b>${esc(i.title)}</b> <span class="tg cat">${esc(categoryName(i.audience))}</span>
  <span class="alt-d">“${esc(i.task)}”</span>
  <span class="alt-d"><span class="api-k">${esc(SOURCES[i.source])}</span> · added ${esc(formatChecked(i.added))}</span>
  <span class="alt-d"><a href="/submit/">Built one? Launch it free</a> · <a href="${esc(requestHref(i))}">Want this too? Tell us</a></span></span></div></li>`;
  const body = `<section class="lboard-hero cat-hero">
  <span class="badge"><i></i>${open.length} wanted</span>
  <h1>Free alternative <em>wanted</em></h1>
  <p>Jobs people want a free AI tool for, where the Launch List has no checked free tool yet. Makers: build one and launch it free. Everyone else: ask for the same thing, or for something new.</p>
  <p class="cat-how">We choose what goes on this board. Visitor requests appear only when the visitor agreed to publish them, and only the task, never who asked.</p>
</section>
<section class="alts cat-topic" aria-labelledby="wanted-h">
  <h2 id="wanted-h">Wanted now</h2>
  ${open.length ? `<ul class="alt-list">${open.map(card).join('')}</ul>` : '<p>Nothing on the board right now.</p>'}
</section>
${done.length ? `<section class="about cat-more" aria-labelledby="found-h"><h2 id="found-h">Found</h2>
  <ul>${done.map(i => `<li>${esc(i.title)}: <a href="/tool/${esc(i.listedAs)}/">${esc(toolBySlug(i.listedAs).name)}</a></li>`).join('')}</ul>
</section>` : ''}
<section class="about cat-more" aria-labelledby="ask-h">
  <h2 id="ask-h">Something else?</h2>
  <p><a class="btn ghost" href="/request/">Ask for a free tool</a> <a class="btn ghost" href="/submit/">Launch your tool free</a></p>
  <p class="tool-note">Every tool that makes the Launch List is checked against its official docs first. <a href="/how-we-check/">How we check tools</a> · <a href="/alternatives/zapier/">Free alternatives we already list</a></p>
</section>`;
  return layout({
    title: 'Free alternative wanted: free AI tools people are asking for | OpenOrbia',
    description: 'Jobs people want a free AI tool for, where no checked free tool exists yet. Makers: build one and launch it free on OpenOrbia.',
    path: '/wanted/',
    body,
  });
}

export const wantedResponse = () => new Response(renderWanted(), {
  status: 200, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=300' },
});
