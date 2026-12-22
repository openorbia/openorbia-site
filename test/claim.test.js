import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkClaim } from '../lib/forms.js';
import { renderClaim } from '../lib/form-pages.js';
import { TOOLS } from '../public/assets/tools.js';

const tool = TOOLS[0];
const good = { tool: tool.slug, maker_name: 'Sam', email: 'Sam@Example.com', proof: 'https://github.com/sam' };

test('a claim needs a listed tool, a name, an email and an https proof link', () => {
  assert.equal(checkClaim(good).value.email, 'sam@example.com');
  assert.equal(checkClaim(good).value.tool_name, tool.name);
  for (const [field, value] of [['tool', 'no-such-tool'], ['maker_name', ''], ['email', 'nope'], ['proof', 'http://x.com'], ['changes', 'x'.repeat(301)]]) {
    assert.equal(checkClaim({ ...good, [field]: value }).error, field, field);
  }
});

test('the claim page picks the tool from the address, and ignores one that is not listed', () => {
  const html = renderClaim({ siteKey: 'k', url: `https://openorbia.com/claim/?tool=${tool.slug}` });
  assert.ok(html.includes(`<option value="${tool.slug}" selected>`) && html.includes('data-kind="claim"'));
  const other = renderClaim({ siteKey: 'k', url: 'https://openorbia.com/claim/?tool=<script>' });
  assert.ok(other.includes('Claim your <em>listing</em>') && !other.includes(' selected>') && !other.includes('tool=<script>'));
});
