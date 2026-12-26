#!/usr/bin/env node
// Prints today's D1 use against the free plan's daily allowance (lib/d1-budget.js) and, in GitHub Actions, sets the step outputs
// level (ok, warn, stop or unknown), share (0 to 1), rows and sample (how many sitemap URLs a check should read: 0 means all).
// Env: CF_READ_TOKEN (read-only: Account Analytics: Read) and CF_ACCOUNT_ID. A read-only GraphQL query; it never writes anything.
import { appendFileSync } from 'node:fs';
import { QUERY, rowsReadOn, budget, SAMPLE_SIZE } from '../lib/d1-budget.js';

const token = process.env.CF_READ_TOKEN, account = process.env.CF_ACCOUNT_ID;
const today = new Date().toISOString().slice(0, 10);
let rows = null;
if (token && account) {
  try {
    const r = await fetch('https://api.cloudflare.com/client/v4/graphql', {
      method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      body: JSON.stringify({ query: QUERY, variables: { accountTag: account, start: today, end: today } }), signal: AbortSignal.timeout(15000),
    });
    const j = await r.json().catch(() => null);
    rows = r.ok ? rowsReadOn(j, today) : null;
    if (rows === null) console.log(`Analytics answered HTTP ${r.status}${j?.errors?.[0]?.message ? `: ${String(j.errors[0].message).slice(0, 160)}` : ''}`);
  } catch (e) { console.log(`Analytics not reached: ${e.name}`); }
} else console.log('CF_READ_TOKEN or CF_ACCOUNT_ID is not set.');
const b = budget(rows);
const pct = b.share === null ? 'unknown' : `${Math.round(b.share * 100)}%`;
console.log(`D1 today (${today} UTC): ${b.rows === null ? 'unknown' : b.rows.toLocaleString('en-US')} rows read, ${pct} of the free 5,000,000. Level: ${b.level}.`);
if (process.env.GITHUB_OUTPUT) {
  appendFileSync(process.env.GITHUB_OUTPUT, `level=${b.level}\nshare=${b.share === null ? '' : b.share.toFixed(3)}\npct=${pct}\nrows=${b.rows ?? ''}\nsample=${b.level === 'warn' || b.level === 'stop' ? SAMPLE_SIZE : 0}\n`);
}
