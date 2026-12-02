// PR 1 part e: every public count comes from the data. The homepage makers line comes from lib/site.js, written by npm run
// build:home; /tools/ counts the list itself each time it renders.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { TOOLS } from '../public/assets/tools.js';
import { needsPaidService } from '../public/assets/facts.js';
import { renderToolsPage } from '../lib/tools-page.js';

const file = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

// The Launch List page (and its build:home counts) retired 2026-12-02: /tools/ counts on the server, every time it renders
test('/tools/ counts from the data: every listed tool, then the ones that run free, and each paid-service tool labeled', () => {
  const free = TOOLS.filter(t => !needsPaidService(t.facts)).length, paid = TOOLS.length - free;
  const count = html => Number(html.match(/<h2 id="tp-h" class="tp-count">(\d+) tools?/)[1]);
  assert.ok(renderToolsPage().includes(`<p class="tp-eyebrow">${TOOLS.length} AI tools · free to use, free plans or open source`));
  assert.equal(count(renderToolsPage()), TOOLS.length);
  assert.equal(count(renderToolsPage('?free=1')), free);
  assert.equal((renderToolsPage().match(/<span class="tg paid">Needs paid service<\/span>/g) || []).length, paid);
});

// removed 2026-11-19: the founder took the "3 makers confirmed · 26 invited" line off the site (test/homepage.test.js checks it is gone)

test('no page states a reader, subscriber or user count, or an old makers number', () => {
  const pages = ['public/index.html', 'public/404.html'].map(file).join('\n');
  assert.ok(!/\b\d[\d,]*\+? (subscribers|readers|users|members|signups)\b/i.test(pages));
  assert.ok(!/\b23 makers\b/.test(pages));
});
