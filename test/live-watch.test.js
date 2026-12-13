import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const wf = readFileSync(new URL('../.github/workflows/live-watch.yml', import.meta.url), 'utf8');

test('the live site is watched every 6 hours with the same read-only check as the deploy, plus the www redirect', () => {
  assert.match(wf, /cron: '23 \*\/6 \* \* \*'/);
  assert.match(wf, /workflow_dispatch:/);
  assert.match(wf, /node scripts\/check-live\.mjs/);
  assert.ok(wf.includes('"301 https://www.openorbia.com/tools/?q=x"'), 'openorbia.com must keep redirecting to www, with the path and query');
  // read-only: no deploy, no checkout credentials, only the issue permission it needs
  assert.ok(!/wrangler|pages deploy|CLOUDFLARE/.test(wf));
  assert.match(wf, /persist-credentials: false/);
  assert.match(wf, /permissions:\n  contents: read\n  issues: write\n/);
  // every action pinned to a full commit
  for (const m of wf.matchAll(/uses: ([^\s]+)/g)) assert.match(m[1], /@[0-9a-f]{40}$/, m[1]);
});

test('a failure opens one issue (or comments on the open one) and a pass closes it', () => {
  assert.match(wf, /gh issue list --state open --search 'in:title "Live site watch"'/);
  assert.match(wf, /gh issue comment "\$open"/);
  assert.match(wf, /gh issue create --title "Live site watch:/);
  assert.match(wf, /gh issue close "\$open"/);
  // a single slow answer is not an outage: it tries again before failing
  assert.match(wf, /for attempt in 1 2 3/);
});
