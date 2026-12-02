// Breadcrumbs on every inner page: layout.js adds them from the page's path unless the page draws its own (lib/crumbs.js)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crumbTrail, crumbsHtml } from '../lib/crumbs.js';
import { layout } from '../lib/layout.js';

test('a page in a menu group shows the group and the page; a group page shows Home and the page; others show none', () => {
  assert.deepEqual(crumbTrail('/submit/'), [['For makers', '/makers/'], ['Submit a tool', null]]);
  assert.deepEqual(crumbTrail('/makers/'), [['Home', '/'], ['Launch your tool', null]]);
  assert.deepEqual(crumbTrail('/privacy/'), [['About', '/about/'], ['Privacy', null]]);
  assert.equal(crumbTrail('/'), null);
  assert.equal(crumbTrail('/tool/ollama/'), null, 'tool pages draw their own');
});

test('the markup is a labelled nav, the last item is the current page and not a link, and text is escaped', () => {
  const html = crumbsHtml([['A & B', '/a/'], ['<x>', null]]);
  assert.match(html, /^<nav class="crumbs" aria-label="Breadcrumb"><a href="\/a\/">A &amp; B<\/a><span aria-hidden="true">\/<\/span><span aria-current="page">&lt;x&gt;<\/span><\/nav>/);
  assert.equal(crumbsHtml(null), '');
});

test('layout adds the trail once, before the page body, and leaves a page that has its own trail alone', () => {
  const page = path => layout({ title: 't', description: 'd', path, body: '<h1>x</h1>' });
  const html = page('/hall-of-fame/');
  assert.equal(html.split('class="crumbs"').length - 1, 1);
  assert.ok(html.indexOf('class="crumbs"') < html.indexOf('<h1>x</h1>'));
  assert.ok(!page('/').includes('class="crumbs"'));
  const own = layout({ title: 't', description: 'd', path: '/hall-of-fame/', body: '<nav class="crumbs" aria-label="Breadcrumb">mine</nav><h1>x</h1>' });
  assert.equal(own.split('class="crumbs"').length - 1, 1);
});
