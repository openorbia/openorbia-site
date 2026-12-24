// The weekly dead-link watch (lib/link-check.js, scripts/check-links.mjs, .github/workflows/link-watch.yml)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { externalLinks, classify, retryWithGet, notChecked, linkPages, buildReport, looksLikeNetworkTrouble, USER_AGENT } from '../lib/link-check.js';

const read = p => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

test('collects links to other websites only, once each, without fragments', () => {
  const html = `<a href="https://ollama.com/#download">x</a><a class="b" href='https://ollama.com/'>y</a>
    <a href="/tools/">ours</a><a href="https://www.openorbia.com/about/">ours</a><a href="https://openorbia.com/">ours</a>
    <a href="mailto:a@b.c">mail</a><a href="javascript:void(0)">js</a><img src="https://cdn.example.com/a.png">
    <a href="https://example.com/?a=1&amp;b=2">amp</a><a href="https://example.com/x?q=&amp;quot;">once</a><a href="not a url">bad</a>`;
  assert.deepEqual(externalLinks(html).sort(), ['https://example.com/?a=1&b=2', 'https://example.com/x?q=&quot;', 'https://ollama.com/']);
});

test('only gone pages and gone sites count as dead; bot checks and outages are unsure', () => {
  assert.equal(classify({ status: 200 }), 'ok');
  assert.equal(classify({ status: 301 }), 'ok');
  assert.equal(classify({ status: 404 }), 'dead');
  assert.equal(classify({ status: 410 }), 'dead');
  assert.equal(classify({ status: 0, code: 'ENOTFOUND' }), 'dead');
  assert.equal(classify({ status: 0, code: 'ECONNREFUSED' }), 'dead');
  for (const s of [401, 403, 429, 500, 503, 999]) assert.equal(classify({ status: s }), 'unsure', String(s));
  assert.equal(classify({ status: 0, code: 'timeout' }), 'unsure');
  assert.ok(retryWithGet(405) && retryWithGet(404) && retryWithGet(0) && !retryWithGet(200) && !retryWithGet(301));
});

test('sites that block automated checks are skipped, subdomains included', () => {
  assert.ok(notChecked('www.linkedin.com') && notChecked('x.com') && notChecked('old.reddit.com'));
  assert.ok(!notChecked('github.com') && !notChecked('notx.com'));
});

test('a run where many links fail at once is treated as network trouble', () => {
  assert.ok(looksLikeNetworkTrouble(300, 1200));
  assert.ok(!looksLikeNetworkTrouble(12, 1200));
  assert.ok(!looksLikeNetworkTrouble(20, 40), 'a handful is real even on a small run');
  assert.ok(!looksLikeNetworkTrouble(0, 0));
});

test('the report lists dead links with their pages as code, and folds away the unsure ones', () => {
  const where = linkPages([{ page: 'https://www.openorbia.com/tools/', links: ['https://gone.example/'] }, { page: 'https://www.openorbia.com/tool/x/', links: ['https://gone.example/', 'https://slow.example/'] }]);
  const rows = [
    { url: 'https://gone.example/', status: 'dead', detail: 'HTTP 404', pages: where.get('https://gone.example/') },
    { url: 'https://slow.example/', status: 'unsure', detail: 'HTTP 429', pages: where.get('https://slow.example/') },
    { url: 'https://ok.example/', status: 'ok', detail: 'HTTP 200', pages: ['https://www.openorbia.com/'] },
  ];
  const md = buildReport(rows, { date: '2026-12-24', pageCount: 3 });
  assert.match(md, /3 pages read, 3 links to other websites\. 1 dead, 1 could not be checked, 1 working/);
  assert.match(md, /- ` https:\/\/gone\.example\/ ` \(` HTTP 404 `\) on `\/tools\/`, `\/tool\/x\/`/);
  assert.match(md, /<details><summary>Could not be checked this week \(1\)<\/summary>/);
  assert.doesNotMatch(md, /ok\.example/);
  assert.match(USER_AGENT, /^OpenOrbiaLinkCheck\/1\.0 \(\+https:\/\/www\.openorbia\.com\/how-we-check\/\)$/);
});

test('the workflow is weekly, read-only on the repository, and keeps one issue', () => {
  const wf = read('.github/workflows/link-watch.yml');
  assert.match(wf, /schedule:\n\s+- cron: '\d+ \d+ \* \* \d'/);
  assert.match(wf, /permissions:\n\s+contents: read\n\s+issues: write\n/);
  assert.match(wf, /persist-credentials: false/);
  assert.match(wf, /node scripts\/check-links\.mjs --report/);
  assert.match(wf, /gh issue edit "\$open" [^\n]*--body-file/);
  assert.match(wf, /gh issue close "\$open"/);
  assert.doesNotMatch(wf, /git push|gh pr |contents: write/);
});
