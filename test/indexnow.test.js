// IndexNow (scripts/indexnow.mjs): the key file is live at the site root, only changed www pages are sent, and the deploy sends them
// only after the live checks pass.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { KEY, KEY_LOCATION, HOST, ENDPOINT, MAX_URLS, sitemapEntries, changedUrls, payloads } from '../scripts/indexnow.mjs';
import { sitemapXml } from '../lib/seo.js';

const file = p => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

test('the key follows the protocol and its file sits at the site root, holding only the key', () => {
  assert.match(KEY, /^[a-zA-Z0-9-]{8,128}$/, 'IndexNow: 8 to 128 characters, a-z, A-Z, 0-9 and dashes');
  assert.ok(existsSync(new URL(`../public/${KEY}.txt`, import.meta.url)));
  assert.equal(file(`public/${KEY}.txt`), KEY);
  assert.equal(KEY_LOCATION, `https://www.openorbia.com/${KEY}.txt`);
  assert.ok(!readFileSync(new URL('../scripts/indexnow.mjs', import.meta.url), 'utf8').includes(KEY), 'the key is read from its file, not written in the script');
  assert.equal(HOST, 'www.openorbia.com');
  assert.equal(ENDPOINT, 'https://api.indexnow.org/indexnow');
});

test('sitemapEntries reads every page of the real sitemap, with its lastmod', () => {
  const entries = sitemapEntries(sitemapXml());
  assert.ok(entries.size > 300);
  assert.ok([...entries.keys()].every(u => u.startsWith('https://www.openorbia.com/')));
  assert.ok([...entries.values()].some(m => /^\d{4}-\d{2}-\d{2}$/.test(m)), 'tool pages carry a lastmod');
});

test('only added, removed and rechecked pages are sent; unchanged pages never are', () => {
  const before = new Map([['https://www.openorbia.com/a/', '2026-12-01'], ['https://www.openorbia.com/b/', ''], ['https://www.openorbia.com/gone/', '']]);
  const after = new Map([['https://www.openorbia.com/a/', '2026-12-13'], ['https://www.openorbia.com/b/', ''], ['https://www.openorbia.com/new/', '']]);
  assert.deepEqual(changedUrls(before, after), ['https://www.openorbia.com/a/', 'https://www.openorbia.com/gone/', 'https://www.openorbia.com/new/']);
  assert.deepEqual(changedUrls(after, after), []);
});

test('a request holds only www.openorbia.com pages, at most 10,000 each, with the key and its location', () => {
  const urls = ['https://openorbia.com/old/', ...Array.from({ length: MAX_URLS + 5 }, (_, i) => `https://www.openorbia.com/p${i}/`)];
  const out = payloads(urls);
  assert.equal(out.length, 2);
  assert.equal(out[0].urlList.length, MAX_URLS);
  assert.equal(out[1].urlList.length, 5);
  for (const p of out) {
    assert.deepEqual(Object.keys(p), ['host', 'key', 'keyLocation', 'urlList']);
    assert.ok(p.urlList.every(u => u.startsWith('https://www.openorbia.com/')));
  }
  assert.deepEqual(payloads([]), []);
});

test('the deploy submits changed pages only after the live checks pass, and a refusal never fails the deploy', () => {
  const wf = file('.github/workflows/deploy.yml');
  const verify = wf.slice(wf.indexOf('  verify:'));
  const step = verify.slice(verify.indexOf('Tell search engines which pages changed'));
  assert.ok(verify.indexOf('Check the key pages and the sitemap') < verify.indexOf('Tell search engines which pages changed'));
  assert.match(step, /if: \$\{\{ success\(\) && steps\.base\.outputs\.dir != '' \}\}/);
  assert.match(step, /continue-on-error: true/);
  assert.match(step, /node scripts\/indexnow\.mjs --base "\$\{\{ steps\.base\.outputs\.dir \}\}"/);
  assert.match(verify, /git worktree add --detach "\$RUNNER_TEMP\/base" "\$base"/);
  assert.match(verify, /actions: read/);
  assert.match(verify, /fetch-depth: 0/);
  const all = file('.github/workflows/indexnow-all.yml');
  assert.match(all, /on:\n  workflow_dispatch:\n\n/, 'submitting every page is manual only');
  assert.match(all, /node scripts\/indexnow\.mjs --all/);
});
