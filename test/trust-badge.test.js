// The Transparency Badge (lib/trust-badge.js): only verified marks, an expiry, and no badge for tools that haven't earned it
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TOOLS, toolBySlug } from '../public/assets/tools.js';
import { verifiedFree } from '../lib/verified-free.js';
import { trustState, trustMarks, trustBadgeSvg, trustBadgeResponse, trustSnippets } from '../lib/trust-badge.js';
import { embedIndexResponse } from '../lib/embed.js';

const now = Date.parse('2026-12-26T12:00:00Z');

test('a badge only for tools that meet Verified Free, never the founder\'s, with the marks their facts confirm', () => {
  for (const t of TOOLS) {
    const s = trustState(t, now);
    if (t.founder || t.facts.featureOnHomepage === false) { assert.equal(s, null, t.slug); continue; }
    if (verifiedFree(t, now).ok) {
      assert.equal(s.state, 'verified', t.slug);
      for (const m of trustMarks(t)) assert.ok(s.sub.includes(m), `${t.slug} ${m}`);
      assert.match(s.sub, /valid to [A-Z][a-z]{2} \d{1,2}, \d{4}$/);
      assert.equal(trustMarks(t).includes('Open source'), t.badge === 'os');
    }
  }
});

test('after 92 days without a re-check it says "Verification expired", never the old claim', () => {
  const t = TOOLS.find(x => verifiedFree(x, now).ok);
  const later = Date.parse(`${t.facts.lastChecked}T12:00:00Z`) + 93 * 864e5;
  const s = trustState(t, later);
  assert.equal(s.state, 'expired');
  assert.ok(!s.sub.includes('valid to'));
});

test('the SVG escapes text, loads nothing from outside, and the route 404s for unknown or ineligible tools', async () => {
  const svg = trustBadgeSvg({ state: 'verified', title: 'A <b>', sub: 'x & y' });
  assert.ok(svg.includes('A &lt;b&gt;') && svg.includes('x &amp; y'));
  assert.ok(!/https?:\/\//.test(svg.replace('http://www.w3.org/2000/svg', '')));
  const eligible = TOOLS.find(x => trustState(x)?.state === 'verified');
  const ok = trustBadgeResponse({ params: { file: `${eligible.slug}.svg` }, request: new Request('https://www.openorbia.com/') });
  assert.equal(ok.status, 200);
  assert.match(ok.headers.get('content-type'), /^image\/svg\+xml/);
  assert.equal(trustBadgeResponse({ params: { file: 'nope-nope.svg' } }).status, 404);
  assert.equal(trustBadgeResponse({ params: { file: '../x' } }).status, 404);
  const founder = TOOLS.find(x => x.founder);
  if (founder) assert.equal(trustBadgeResponse({ params: { file: `${founder.slug}.svg` } }).status, 404);
});

test('the snippet links to the tool page (the evidence), and /embed/ offers it', async () => {
  assert.ok(trustSnippets('ollama').html.startsWith('<a href="https://www.openorbia.com/tool/ollama/">'));
  const html = await embedIndexResponse().text();
  assert.ok(html.includes('id="trust-badge"') && html.includes('Verification expired'));
  assert.ok(toolBySlug('ollama'));
});
