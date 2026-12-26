import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { budget, rowsReadOn, sample, sampleSize, QUERY, FREE_ROWS_READ_PER_DAY, SAMPLE_SIZE } from '../lib/d1-budget.js';
import { checkLive } from '../scripts/check-live.mjs';

test('levels: under 50% ok, from 50% warn, from 60% stop; anything unreadable is unknown and blocks nothing', () => {
  assert.equal(FREE_ROWS_READ_PER_DAY, 5_000_000);
  assert.equal(budget(0).level, 'ok');
  assert.equal(budget(2_499_999).level, 'ok');
  assert.equal(budget(2_500_000).level, 'warn');
  assert.equal(budget(3_000_000).level, 'stop');
  assert.equal(budget(9_000_000).level, 'stop');
  for (const x of [null, undefined, NaN, -1, '100']) assert.equal(budget(x).level, 'unknown');
  assert.equal(budget(1_000_000).share, 0.2);
});

test('rows read today are summed across databases from the GraphQL answer, and only for that date', () => {
  const answer = { data: { viewer: { accounts: [{ d1AnalyticsAdaptiveGroups: [
    { sum: { rowsRead: 1200 }, dimensions: { date: '2026-12-26' } },
    { sum: { rowsRead: 300 }, dimensions: { date: '2026-12-26' } },
    { sum: { rowsRead: 999999 }, dimensions: { date: '2026-12-25' } },
  ] }] } } };
  assert.equal(rowsReadOn(answer, '2026-12-26'), 1500);
  assert.equal(rowsReadOn(answer, '2026-12-27'), 0);
  assert.equal(rowsReadOn({ errors: [{ message: 'no' }] }, '2026-12-26'), null);
  assert.match(QUERY, /d1AnalyticsAdaptiveGroups/);
  assert.match(QUERY, /rowsRead/);
  assert.doesNotMatch(QUERY, /mutation/);
});

test('sample: evenly spread, first and last kept, in order, never more than asked', () => {
  const urls = Array.from({ length: 505 }, (_, i) => `/p${i}`);
  const s = sample(urls, SAMPLE_SIZE);
  assert.equal(s.length, SAMPLE_SIZE);
  assert.equal(s[0], '/p0');
  assert.equal(s.at(-1), '/p504');
  assert.deepEqual(s, [...s].sort((a, b) => Number(a.slice(2)) - Number(b.slice(2))));
  assert.deepEqual(sample(['/a', '/b'], 40), ['/a', '/b']);
  assert.equal(sample(urls, 0).length, 505);
  assert.equal(sampleSize({ SITEMAP_SAMPLE: '40' }), 40);
  for (const v of [undefined, '', '0', '-3', 'all', '2.5']) assert.equal(sampleSize({ SITEMAP_SAMPLE: v }), 0, String(v));
});

test('check-live reads only the sample of the sitemap when asked, and says so', async () => {
  const locs = Array.from({ length: 100 }, (_, i) => `<loc>https://www.openorbia.com/p${i}/</loc>`).join('');
  const seen = [];
  const fetchImpl = async url => {
    const u = String(url);
    seen.push(u);
    if (u.endsWith('/sitemap.xml')) return new Response(`<urlset>${locs}</urlset>`, { status: 200 });
    return new Response('<html><body>ok</body></html>', { status: 200 });
  };
  const quiet = { table() {}, log() {} };
  const { rows } = await checkLive({ fetchImpl, log: quiet, sampleN: 10 });
  assert.equal(seen.filter(u => /\/p\d+\/$/.test(u)).length, 10);
  assert.match(rows.find(r => r.check === 'sitemap URLs 200').page, /^10 URLs \(a sample/);
});

test('the hourly workflow, the live watch and the deploy check all read the budget, with the read-only token', () => {
  const wf = f => readFileSync(new URL(`../.github/workflows/${f}`, import.meta.url), 'utf8');
  assert.match(wf('d1-budget.yml'), /cron: '47 \* \* \* \*'/);
  assert.match(wf('d1-budget.yml'), /Database use high on/);
  for (const f of ['d1-budget.yml', 'live-watch.yml', 'deploy.yml']) {
    assert.match(wf(f), /node scripts\/d1-budget\.mjs/, f);
    assert.match(wf(f), /CF_READ_TOKEN: \$\{\{ secrets\.CF_READ_TOKEN \}\}/, f);
  }
  for (const f of ['live-watch.yml', 'deploy.yml']) assert.match(wf(f), /SITEMAP_SAMPLE: \$\{\{ steps\.budget\.outputs\.sample \|\| 0 \}\}/, f);
});
