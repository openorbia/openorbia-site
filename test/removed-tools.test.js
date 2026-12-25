import { test } from 'node:test';
import assert from 'node:assert/strict';
import { REMOVED_TOOLS, removedToolRedirect } from '../lib/removed-tools.js';
import { toolResponse } from '../lib/tool-pages.js';
import { toolBySlug } from '../public/assets/tools.js';

test('every removed tool points at a listed tool, and no removed tool is listed again', () => {
  for (const [slug, r] of Object.entries(REMOVED_TOOLS)) {
    assert.equal(toolBySlug(slug), null, `${slug} is listed again: take it out of REMOVED_TOOLS`);
    assert.ok(toolBySlug(r.to), `${slug} -> ${r.to} is not listed`);
  }
});

test('a removed tool page is a permanent redirect to its replacement; other unknown pages stay 404', async () => {
  const res = (await toolResponse({ params: { slug: 'flowise' } }));
  assert.equal(res.status, 301);
  assert.equal(res.headers.get('location'), '/tool/langflow/');
  assert.equal((await toolResponse({ params: { slug: 'kokoro/' } })).headers.get('location'), '/tool/piper/');
  assert.equal((await toolResponse({ params: { slug: 'no-such-tool' } })).status, 404);
  assert.equal(removedToolRedirect('constructor'), null);
  assert.equal((await toolResponse({ params: { slug: 'langflow' } })).status, 200);
});
