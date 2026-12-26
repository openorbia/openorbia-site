// Free alternatives with no paid key (lib/free-alternatives.js): same job, free to run, reasons from checked facts only
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TOOLS, TOPICS, toolBySlug } from '../public/assets/tools.js';
import { needsPaidService } from '../public/assets/facts.js';
import { freeAlternatives, wantsFreeAlternatives } from '../lib/free-alternatives.js';
import { renderTool } from '../lib/tool-pages.js';

test('every suggestion shares a task, needs no card and no paid key, is never the founder\'s, and its reasons are true', () => {
  for (const t of TOOLS.filter(wantsFreeAlternatives)) {
    const mine = (TOPICS[t.slug] || []).filter(k => k !== 'local-ai');
    for (const a of freeAlternatives(t)) {
      const x = a.tool;
      assert.ok((TOPICS[x.slug] || []).some(k => k !== 'local-ai' && mine.includes(k)), `${t.slug} -> ${x.slug}`);
      assert.equal(x.facts.cardRequired, 'no'); assert.ok(!needsPaidService(x.facts)); assert.ok(!x.founder);
      assert.equal(a.reasons.includes('Open source'), x.badge === 'os');
      assert.equal(a.reasons.includes('No paid service at all'), (x.facts.paidDeps?.level || 'none') === 'none');
      assert.ok(!a.reasons.some(r => /region|country/i.test(r)));
    }
  }
});

test('stable answers, and the section shows only on pages that need it', () => {
  const t = TOOLS.find(x => wantsFreeAlternatives(x) && freeAlternatives(x).length);
  assert.deepEqual(freeAlternatives(t).map(a => a.tool.slug), freeAlternatives(t).map(a => a.tool.slug));
  assert.ok(renderTool(t).includes('Free alternatives with no paid key'));
  const free = TOOLS.find(x => !wantsFreeAlternatives(x));
  assert.ok(!renderTool(free).includes('Free alternatives with no paid key'));
});
