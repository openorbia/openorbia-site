// The "Free alternative wanted" board (/wanted/, lib/wanted.js, data/wanted.json) and the /request/ prefill it links to
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { WANTED, wantedProblems, renderWanted, wantedResponse, requestHref, SOURCES } from '../lib/wanted.js';
import { ALTERNATIVES } from '../lib/alternatives.js';
import { SLASH_PAGES, canonicalRedirect } from '../lib/security-headers.js';
import { sitemapXml } from '../lib/seo.js';
import { footerHtml } from '../lib/footer.js';

const file = p => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const ok = { id: 'x-y', title: 'A free alternative to X', task: 'Do the thing', audience: 'job', source: 'visitor-request', added: '2026-11-28' };

test('every item in data/wanted.json is valid, unique, and has nothing personal in it', () => {
  assert.ok(WANTED.length >= 1);
  for (const i of WANTED) assert.deepEqual(wantedProblems(i), [], i.id);
  assert.equal(new Set(WANTED.map(i => i.id)).size, WANTED.length);
  // an open gap must not be a page we already have
  for (const i of WANTED.filter(i => !i.listedAs)) assert.ok(!ALTERNATIVES.some(a => a.slug === i.id), `${i.id} already has /alternatives/`);
});

test('the checks catch a bad edit: emails, links, unknown sources or audiences, bad dates, unknown tools', () => {
  assert.deepEqual(wantedProblems(ok), []);
  for (const [field, value] of [['task', 'mail me at a@b.com'], ['title', 'see https://x.com'], ['task', 'www.example.com'], ['source', 'sponsor'],
    ['audience', 'everyone'], ['added', '2026-02-30'], ['id', 'Bad Id'], ['listedAs', 'not-a-tool'], ['task', 'x'.repeat(121)]]) {
    assert.ok(wantedProblems({ ...ok, [field]: value }).length > 0, `${field}: ${value}`);
  }
  assert.deepEqual(Object.keys(SOURCES), ['openorbia-gap', 'visitor-request']);
});

test('the page: each wanted item with its source, a launch link for makers and a prefilled request link; escaped', async () => {
  const res = wantedResponse();
  assert.equal(res.status, 200);
  const html = await res.text();
  assert.ok(html.includes('<link rel="canonical" href="https://www.openorbia.com/wanted/">'));
  for (const i of WANTED) {
    assert.ok(html.includes(i.title.replace(/&/g, '&amp;')), i.id);
    assert.ok(html.includes(`href="${requestHref(i).replace(/&/g, '&amp;')}"`), `${i.id} request link`);
  }
  assert.ok(html.includes('href="/submit/">Built one? Launch it free</a>'));
  assert.ok(html.includes('only when the visitor agreed to publish them'));
  const evil = renderWanted([{ ...ok, title: '<img src=x onerror=alert(1)>', task: '"><script>x</script>' }]);
  assert.ok(!evil.includes('<img src=x') && !evil.includes('<script>x'), 'escaped');
  const found = renderWanted([{ ...ok, listedAs: 'jan' }]);
  assert.ok(found.includes('<h2 id="found-h">Found</h2>') && found.includes('href="/tool/jan/"') && found.includes('Nothing on the board right now.'));
});

test('/request/?task=&audience= fills empty fields with plain values only, cut to maxlength; unknown audiences are ignored', () => {
  const run = search => {
    const task = { value: '', maxLength: 300 };
    const aud = { value: '', options: [{ value: '' }, { value: 'biz' }, { value: 'job' }, { value: 'sec' }, { value: 'other' }] };
    const form = { elements: { task, audience: aud }, addEventListener() {}, querySelectorAll: () => [] };
    const document = { getElementById: id => (id === 'form' ? form : id === 'form-btn' ? { textContent: 'Send' } : {}) };
    vm.runInNewContext(file('public/assets/forms.js'), { document, location: { search }, URLSearchParams, Number, window: {}, setTimeout });
    return { task: task.value, audience: aud.value };
  };
  assert.deepEqual(run('?task=Check%20my%20writing&audience=biz'), { task: 'Check my writing', audience: 'biz' });
  assert.deepEqual(run('?audience=admin'), { task: '', audience: '' });
  assert.equal(run(`?task=${'a'.repeat(400)}`).task.length, 300);
  assert.equal(run('?task=%3Cb%3Ehi%3C%2Fb%3E').task, '<b>hi</b>', 'set as a plain value, never as markup');
  assert.deepEqual(run(''), { task: '', audience: '' });
});

test('routing: trailing-slash redirect, sitemap, footer', () => {
  assert.ok(SLASH_PAGES.test('/wanted'));
  assert.equal(canonicalRedirect(new Request('https://www.openorbia.com/wanted')).headers.get('location'), '/wanted/');
  assert.ok(sitemapXml().includes('<loc>https://www.openorbia.com/wanted/</loc>'));
  assert.ok(footerHtml(2026).includes('<a href="/wanted/">Free alternative wanted</a>'));
});
