// OpenOrbia Verified Free (lib/verified-free.js): worked out from the Free facts at request time, lapses after 3 months without a
// re-check, never on the founder's tools or a tool ruled out of featuring
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { RULES, MAX_AGE_DAYS, verifiedFree, verifiedTools, verifiedLine, renderVerified, verifiedResponse, VERIFIED_PATH } from '../lib/verified-free.js';
import { renderTool } from '../lib/tool-pages.js';
import { TOOLS, toolBySlug } from '../public/assets/tools.js';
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
  assert.ok(sitemapXml().includes('<loc>https://openorbia.com/verified-free/</loc>'));
  assert.ok(footerHtml(2026).includes('<a href="/verified-free/">Verified Free standard</a>'));
});
