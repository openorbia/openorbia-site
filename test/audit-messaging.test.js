// Messaging added after an outside audit (2026-12-01): the positioning sentence, the questions visitors get wrong, what a check is
// and is not, and what a maker can expect.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FAQ } from '../lib/faq.js';
import { renderAbout } from '../lib/about.js';
import { renderHowWeCheck } from '../lib/how-we-check.js';
import { renderSubmit } from '../lib/form-pages.js';

const POSITION = 'OpenOrbia is a free AI tools discovery platform that verifies what is genuinely free, explains the limitations, and gives makers a free place to launch their AI products.';
const flat = a => a.map(p => p.map(x => (Array.isArray(x) ? x[0] : x)).join('')).join(' ');

test('the one-sentence positioning is in the FAQ and on the About page, discovery first and Launch Week second', () => {
  const what = FAQ.find(([q]) => q === 'What is OpenOrbia?');
  assert.ok(flat(what[1]).includes(POSITION) && /Discovery comes first; Launch Week/.test(flat(what[1])));
  assert.ok(renderAbout().includes(POSITION));
});

test('the FAQ answers the questions visitors misread: free tiers vs optional paid features, charging makers, paid tools, security', () => {
  const q = name => FAQ.find(([x]) => x === name);
  assert.ok(flat(q('Is OpenOrbia free?')[1]).includes('a free tier can have usage limits'));
  const makers = flat(q('Is OpenOrbia charging makers?')[1]);
  assert.ok(makers.includes('free and always will be') && makers.includes('does not affect your OpenOrbia listing, launch eligibility, ranking or votes'));
  const paid = flat(q('Can a paid tool launch?')[1]);
  assert.ok(/no trial and no credit card/.test(paid) && /Needs paid service/.test(paid));
  const sec = flat(q('Are tools security verified?')[1]);
  assert.ok(sec.startsWith('No.') && /not a security audit/.test(sec));
});

test('About says why OpenOrbia exists and that the paid directory service is optional and separate', () => {
  const html = renderAbout();
  assert.ok(html.includes('id="why-h">Why OpenOrbia exists<') && html.includes('makes those limits visible before you commit'));
  assert.ok(html.includes('an optional, separate service') && html.includes('It has no effect on anything on OpenOrbia.'));
});

test('How we check lists the five checks and three levels, and says a security audit is not part of the standard check', () => {
  const html = renderHowWeCheck();
  for (const step of ['License.', 'Free plan.', 'Dependencies.', 'Privacy.', 'Maintenance.']) assert.ok(html.includes(`<b>${step}</b>`), step);
  assert.ok(html.includes('<b>Docs checked</b>') && html.includes('<b>Hands-on tested</b>') && html.includes('<b>Security audited</b> (none)'));
});

test('Submit tells makers what to expect: public site or repo, what happens if a tool does not qualify, corrections, later assets', () => {
  const html = renderSubmit();
  assert.ok(html.includes('have a public website or repository'));
  assert.ok(/does not qualify, we say why/.test(html) && /ask for a correction/.test(html) && /screenshots and a longer description after you submit/.test(html));
});

test('the homepage newsletter promises the weekly list of genuinely free tools', () => {
  assert.ok(readFileSync(new URL('../public/index.html', import.meta.url), 'utf8').includes("<h2 id=\"join-h\">Get the week's genuinely free AI tools.</h2>"));
});

test('Submit says what an outside audit asked for: the optional service is separate (the /categories/ page is a redirect since 2026-12-02)', async () => {
  assert.ok(renderSubmit().includes('Launching is always free. Our separate, optional <a href="/directories/">directory submission service</a> does not affect your listing, launch eligibility, ranking or votes.'));
});

test('How we check shows the five checks as a numbered flow and the three levels as cards', () => {
  const css = readFileSync(new URL('../public/assets/launch.css', import.meta.url), 'utf8');
  assert.ok(css.includes('.hwc-steps li::before{content:counter(hs)') && css.includes('.hwc-levels{grid-template-columns:repeat(auto-fit,minmax(230px,1fr))}'));
});

// The compact card since 2026-12-29: the Free line, three chips (card, paid service, setup) and the Catch line
test('the featured cards on the homepage answer the same five questions: Free, Card, Paid, Setup and Catch', () => {
  const home = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
  const cards = [...home.matchAll(/<article class="ft" data-tool-slug="([^"]+)">([\s\S]*?)<\/article>/g)];
  assert.equal(cards.length, 4);
  for (const [, slug, html] of cards) {
    assert.ok(html.includes('<p class="ft-free"') && html.includes('<p class="ft-catch"'), `${slug}: free and catch`);
    const chips = [...html.matchAll(/<li>([^<]+)<\/li>/g)].map(m => m[1]);
    assert.equal(chips.length, 3, `${slug}: card, paid and setup chips`);
    assert.match(chips[0], /^(No card|Card needed|Card: not confirmed)$/); assert.match(chips[1], /paid/i);
  }
});
