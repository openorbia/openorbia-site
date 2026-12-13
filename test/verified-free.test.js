// OpenOrbia Verified Free (lib/verified-free.js): worked out from the Free facts at request time, lapses after 3 months without a
// re-check, never on the founder's tools or a tool ruled out of featuring
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { RULES, MAX_AGE_DAYS, verifiedFree, verifiedTools, verifiedLine, renderVerified, verifiedResponse, VERIFIED_PATH, missReasons, verifiedCounts, verifiedMissLine } from '../lib/verified-free.js';
import { renderTool } from '../lib/tool-pages.js';
import { TOOLS, toolBySlug } from '../public/assets/tools.js';
import { formatChecked } from '../public/assets/facts.js';
import { SLASH_PAGES } from '../lib/security-headers.js';
import { sitemapXml } from '../lib/seo.js';
import { footerHtml } from '../lib/footer.js';

const NOW = Date.parse('2026-11-29T18:00:00Z');
const good = { cardRequired: 'no', paidDeps: { level: 'optional' }, catch: 'Needs a GPU for speed', sources: ['https://example.org/docs'], lastChecked: '2026-11-14' };
const tool = (facts, extra = {}) => ({ slug: 'x', name: 'X', category: 'biz', founder: false, facts, ...extra });

test('each rule fails on its own fact', () => {
  assert.deepEqual(verifiedFree(tool(good), NOW), { ok: true, failed: [], expires: '2027-02-14' });
  const fails = (facts, extra) => verifiedFree(tool({ ...good, ...facts }, extra), NOW).failed;
  assert.deepEqual(fails({ cardRequired: 'unknown' }), ['card']);
  assert.deepEqual(fails({ cardRequired: 'yes' }), ['card']);
  assert.deepEqual(fails({ paidDeps: { level: 'required' } }), ['paid']);
  assert.deepEqual(fails({ paidDeps: undefined }), [], 'no paid service stated is none');
  assert.deepEqual(fails({ catch: ' ' }), ['catch']);
  assert.deepEqual(fails({ sources: ['http://x.org'] }), ['sources']);
  assert.deepEqual(fails({ lastChecked: 'soon' }), ['fresh']);
  assert.deepEqual(fails({}, { founder: true }), ['independent']);
  assert.deepEqual(fails({ featureOnHomepage: false }), ['independent']);
  assert.equal(RULES.length, new Set(RULES.map(r => r.id)).size);
});

test('it lapses on its own after 3 months without a re-check', () => {
  const t = tool(good);
  const checked = Date.parse('2026-11-14T12:00:00Z');
  assert.ok(verifiedFree(t, checked + MAX_AGE_DAYS * 864e5).ok, 'still valid on the last day');
  assert.deepEqual(verifiedFree(t, checked + (MAX_AGE_DAYS + 1) * 864e5).failed, ['fresh']);
});

test('the Launch List today: the founder\'s tools and HexStrike AI never qualify; every qualifying tool shows the line', () => {
  const list = verifiedTools(NOW);
  assert.ok(list.length > 0);
  for (const slug of ['soc-range', 'hexstrike-ai']) assert.ok(!list.some(t => t.slug === slug), slug);
  for (const t of TOOLS) {
    const line = verifiedLine(t, NOW);
    assert.equal(line !== '', list.includes(t), t.slug);
  }
  const t = list[0];
  assert.ok(verifiedLine(t, NOW).includes(`href="${VERIFIED_PATH}"`));
  assert.ok(renderTool(t).includes('class="verified-line"'), 'on the tool page');
  assert.ok(!renderTool(toolBySlug('soc-range')).includes('class="verified-line"'));
});

test('/verified-free/: the rules, the count from data, every qualifying tool linked, not a security check', async () => {
  const html = renderVerified(NOW);
  const list = verifiedTools(NOW);
  assert.ok(html.includes(`${list.length} of ${TOOLS.length} tools today`));
  for (const r of RULES) assert.ok(html.includes(r.text.replace(/'/g, '&#39;')), r.id);
  for (const t of list) assert.ok(html.includes(`<a href="/tool/${t.slug}/">`), t.slug);
  assert.ok(html.includes('not a security check'));
  assert.ok(html.includes('Nobody can pay for it'));
  assert.equal(verifiedResponse({ now: NOW }).status, 200);
  assert.ok(SLASH_PAGES.test('/verified-free'));
  assert.ok(sitemapXml().includes('<loc>https://www.openorbia.com/verified-free/</loc>'));
  assert.ok(footerHtml(2026).includes('<a href="/verified-free/">Verified Free standard</a>'));
});

// Added 2026-12-01: an outside audit asked why only 46 of 51 tools qualify. The page now says how the counts fit and why each
// tool misses; a tool page that misses says which rule keeps it out.
test('each missed rule has its own plain reason, and a card needed only for a required paid service says so', () => {
  const why = (facts, extra) => missReasons(tool({ ...good, ...facts }, extra), NOW);
  assert.deepEqual(why({}), []);
  assert.deepEqual(why({ cardRequired: 'unknown' }), ['Its official docs don’t say whether a payment card is needed.']);
  assert.deepEqual(why({ cardRequired: 'yes' }), ['It needs a payment card.']);
  assert.deepEqual(why({ cardRequired: 'yes', paidDeps: { level: 'required', what: 'A paid AI plan' } }),
    ['It needs a payment card for the paid service it requires.', 'It needs a paid service to be useful: A paid AI plan.']);
  assert.deepEqual(why({ catch: '' }), ['Its catch isn’t written down yet.']);
  assert.deepEqual(why({ sources: [] }), ['No official source is linked for its facts yet.']);
  assert.deepEqual(why({ lastChecked: '2026-01-02' }), ['Its last check (' + formatChecked('2026-01-02') + ') is more than 3 months old.']);
  assert.match(why({}, { founder: true })[0], /built by OpenOrbia’s founder/);
  assert.match(why({ featureOnHomepage: false })[0], /ruled out featuring it/);
});

test('the counts chain: listed, then runs free, then Verified Free, and every missing tool is named with its reason', () => {
  const c = verifiedCounts(NOW);
  assert.equal(c.listed, TOOLS.length);
  assert.ok(c.verified <= c.runsFree && c.runsFree <= c.listed);
  assert.equal(c.verified, verifiedTools(NOW).length);
  const html = renderVerified(NOW);
  assert.ok(html.includes(`OpenOrbia lists ${c.listed} tools. ${c.runsFree} of them run free with no paid service required`));
  const missing = TOOLS.filter(t => !verifiedFree(t, NOW).ok);
  assert.equal(missing.length, c.listed - c.verified);
  for (const t of missing) assert.ok(html.includes(`<a href="/tool/${t.slug}/">`) && missReasons(t, NOW).length, t.slug);
  assert.ok(!html.includes('Its page shows which fact is missing'), 'the old promise is replaced by the real list');
});

test('a tool page that misses says why, and a verified tool page shows only the verified line', () => {
  for (const t of TOOLS) {
    const html = renderTool(t), ok = verifiedFree(t).ok;
    assert.equal(html.includes('class="tool-note verified-miss"'), !ok, t.slug);
    if (!ok) assert.equal(verifiedMissLine(t).startsWith('<p class="tool-note verified-miss">Not <a href="/verified-free/">OpenOrbia Verified Free</a> today. '), true, t.slug);
  }
});

test('the page says who runs the label, that the founder sells a separate service, and that the three counts are nested', () => {
  const text = renderVerified(NOW).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  assert.ok(text.includes('Who runs this label'));
  assert.ok(text.includes('not independent of the site'));
  assert.ok(text.includes('directory-submission service'));
  assert.ok(text.includes('never changes a listing, a launch, a rank, a vote or whether a tool meets this standard'));
  assert.ok(text.includes('three different counts'));
});
