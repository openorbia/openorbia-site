// The usage report and free-plan check (lib/usage-report.js): counts only, read-only, and a warning at 70%
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { QUERIES, quotaState, quotaIssue, weeklyReport, FREE_PLAN_DAILY_REQUESTS } from '../lib/usage-report.js';

test('the queries only read totals: SELECT with aggregates, never a column about a person', () => {
  for (const [k, q] of Object.entries(QUERIES)) {
    assert.match(q, /^SELECT /, k); assert.ok(!/\b(insert|update|delete|drop|alter|create)\b/i.test(q), k);
    assert.ok(/COUNT\(\*\)|SUM\(count\)/.test(q), `${k}: an aggregate`);
    assert.ok(!/\b(email|voter_hash|visitor_hash|ip|country|name|message|contact|maker_email|website_url)\b/i.test(q), `${k}: no personal column`);
  }
});

test('the free-plan check warns at 70% of the last full day, and says when it is over', () => {
  const days = [{ date: '2026-12-23', requests: 99000 }, { date: '2026-12-24', requests: 40000 }];
  assert.equal(quotaState(days).warn, false, 'only the last day counts');
  const q = quotaState([...days, { date: '2026-12-25', requests: 72000 }]);
  assert.deepEqual([q.date, q.warn, q.over], ['2026-12-25', true, false]);
  assert.equal(quotaState([{ date: '2026-12-25', requests: FREE_PLAN_DAILY_REQUESTS }]).over, true);
  assert.equal(quotaState([]), null);
  assert.match(quotaIssue(q), /72,000\*\* Functions requests, 72% of the free plan/);
});

test('the weekly report: totals, the busiest day, top tools by name, and read errors listed', () => {
  const md = weeklyReport({ since: '2026-12-21', days: [{ date: '2026-12-21', requests: 5000 }, { date: '2026-12-22', requests: 81000 }],
    clicks: [{ slug: 'n8n', n: 40 }], clicksTotal: 90, votes: 12, submissions: 3, waitlist: 2, feedback: 1, mcp: [{ tool: 'get_tool', n: 7 }], errors: ['analytics: HTTP 403'] }, { n8n: 'n8n' });
  assert.match(md, /\| Tool links followed \| 90 \|/); assert.match(md, /Busiest day: 2026-12-22, 81,000 Functions requests \(81% of the daily limit\)/);
  assert.match(md, /1\. n8n: 40/); assert.match(md, /AI assistant \(MCP\) calls \| 7 \|/); assert.match(md, /- analytics: HTTP 403/);
});

test('the workflow uses only the read-only secrets, never the deploy token, and skips without them', () => {
  const wf = readFileSync(new URL('../.github/workflows/usage-report.yml', import.meta.url), 'utf8');
  assert.ok(!wf.includes('CLOUDFLARE_API_TOKEN'), 'not the deploy token');
  assert.match(wf, /secrets\.CF_READ_TOKEN/); assert.match(wf, /exit 0/);
  assert.ok(!/wrangler|deploy|git push/.test(wf.replace(/never deploys/g, '')));
});
