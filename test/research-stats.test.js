// Embeddable research statistics (lib/research-stats.js): same numbers as the research page, a credit link, never a followed-link rule
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { statFor, statIds, statSvg, statSnippet, statResponse, MEASURES } from '../lib/research-stats.js';
import { allTally, categoryTallies, renderResearch } from '../lib/research.js';

test('every card matches the research numbers', () => {
  const s = allTally();
  for (const [id, m] of Object.entries(MEASURES)) { const st = statFor(id); assert.equal(st.value, s[m.key], id); assert.equal(st.of, s.n); }
  for (const c of categoryTallies()) { const st = statFor(`fully-free-${c.slug}`); assert.equal(st.value, c.fullyFree); assert.equal(st.of, c.n); }
  assert.equal(statFor('nope'), null);
  assert.equal(statFor('all-five-nowhere'), null);
});

test('the card shows its source and list version, wraps its label in two short lines, loads nothing from outside', () => {
  for (const id of statIds()) {
    const svg = statSvg(statFor(id));
    assert.ok(svg.includes('Source: OpenOrbia AI Freedom Index · list version'), id);
    const lines = [...svg.matchAll(/font-size="15" fill="[^"]+">([^<]*)</g)].map(m => m[1].replace(/&#39;/g, "'").replace(/&amp;/g, '&'));
    assert.ok(lines.length <= 2 && lines.every(l => l.length <= 52), `${id}: ${lines}`);
    assert.ok(!/https?:\/\//.test(svg.replace('http://www.w3.org/2000/svg', '')), id);
  }
});

test('the snippet credits OpenOrbia with a plain link, and the page never asks for a followed link', () => {
  const code = statSnippet('all-five');
  assert.ok(code.includes('<a href="https://www.openorbia.com/research/">OpenOrbia Research</a>'));
  assert.ok(!/rel=/.test(code), 'no rel requirement either way');
  const html = renderResearch();
  assert.ok(html.includes('id="embed-stats"') && html.includes('we never ask for a followed link'));
});

test('the route serves SVG and 404s unknown ids', () => {
  const r = statResponse({ params: { file: 'needs-card.svg' }, request: new Request('https://www.openorbia.com/research/stat/needs-card.svg?theme=light') });
  assert.equal(r.status, 200);
  assert.match(r.headers.get('content-type'), /^image\/svg\+xml/);
  assert.equal(statResponse({ params: { file: 'x.svg' } }).status, 404);
  assert.equal(statResponse({ params: { file: '../a.svg' } }).status, 404);
});
