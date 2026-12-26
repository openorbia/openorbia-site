import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SERVER_INFO } from '../lib/mcp.js';

const read = p => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const server = JSON.parse(read('server.json'));

test('server.json names the live endpoint under the GitHub namespace and the server version', () => {
  assert.equal(server.name, 'io.github.openorbia/openorbia');
  assert.deepEqual(server.remotes, [{ type: 'streamable-http', url: 'https://www.openorbia.com/mcp' }]);
  assert.equal(server.version, SERVER_INFO.version, 'raise both together');
  assert.ok(server.description.length <= 100 && server.title.length <= 100, 'registry limits');
  assert.ok(!('packages' in server), 'remote only');
});

test('the publish workflow runs only by hand, with OIDC, a verified pinned mcp-publisher and no secrets', () => {
  const wf = read('.github/workflows/publish-mcp.yml');
  assert.match(wf, /on:\n  workflow_dispatch:\n\n/);
  assert.ok(!/\bpush:|schedule:|pull_request/.test(wf));
  assert.match(wf, /id-token: write/); assert.match(wf, /login github-oidc/); assert.match(wf, /cosign verify-blob/);
  assert.match(wf, /MCP_PUBLISHER_VERSION: v\d+\.\d+\.\d+/);
  assert.ok(!/secrets\./.test(wf) && !/releases\/latest/.test(wf));
  for (const [, ref] of wf.matchAll(/uses: [^@\s]+@(\S+)/g)) assert.match(ref, /^[0-9a-f]{40}$/);
});
