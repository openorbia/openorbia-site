#!/usr/bin/env node
// Reads usage counts from Cloudflare with a READ-ONLY token and writes a report: node scripts/usage-report.mjs <out-dir>
// Env: CF_READ_TOKEN (Account Analytics: Read + D1: Read, nothing else) and CF_ACCOUNT_ID. Writes <out-dir>/weekly.md, and
// <out-dir>/quota.md only when the last full day used 70% or more of the free plan's daily Functions requests. Never writes anything
// to Cloudflare: the D1 queries are fixed SELECTs (lib/usage-report.js) and the analytics call is a GraphQL query.

import { writeFileSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { QUERIES, quotaState, quotaIssue, weeklyReport } from '../lib/usage-report.js';
import { TOOLS } from '../public/assets/tools.js';

const out = process.argv[2] || 'usage-report';
const token = process.env.CF_READ_TOKEN, account = process.env.CF_ACCOUNT_ID;
if (!token || !account) { console.log('CF_READ_TOKEN or CF_ACCOUNT_ID is not set: nothing to read.'); process.exit(0); }
const dbId = readFileSync(new URL('../wrangler.toml', import.meta.url), 'utf8').match(/database_name = "openorbia-db"\s*\ndatabase_id = "([0-9a-f-]+)"/)[1];
const API = 'https://api.cloudflare.com/client/v4';
const headers = { authorization: `Bearer ${token}`, 'content-type': 'application/json' };
const day = ms => new Date(ms).toISOString().slice(0, 10);
const since = day(Date.now() - 7 * 864e5), until = day(Date.now() - 864e5);
const errors = [];

async function sql(name, params) {
  const r = await fetch(`${API}/accounts/${account}/d1/database/${dbId}/query`, { method: 'POST', headers, body: JSON.stringify({ sql: QUERIES[name], params }) });
  const j = await r.json().catch(() => null);
  if (!r.ok || !j || !j.success) { errors.push(`database, ${name}: HTTP ${r.status}`); return []; }
  return j.result?.[0]?.results || [];
}

// Functions requests per day. Pages Functions are counted as Workers invocations of the project's script.
async function requestsPerDay() {
  const query = `query($a: String!, $from: Date!, $to: Date!) { viewer { accounts(filter: { accountTag: $a }) {
    pagesFunctionsInvocationsAdaptiveGroups(limit: 100, filter: { date_geq: $from, date_leq: $to }) { sum { requests } dimensions { date } } } } }`;
  const r = await fetch(`${API}/graphql`, { method: 'POST', headers, body: JSON.stringify({ query, variables: { a: account, from: since, to: until } }) });
  const j = await r.json().catch(() => null);
  const rows = j?.data?.viewer?.accounts?.[0]?.pagesFunctionsInvocationsAdaptiveGroups;
  if (!r.ok || !rows) { errors.push(`analytics: HTTP ${r.status}${j?.errors?.[0]?.message ? `, ${String(j.errors[0].message).slice(0, 160)}` : ''}`); return []; }
  const by = {};
  for (const x of rows) by[x.dimensions.date] = (by[x.dimensions.date] || 0) + Number(x.sum.requests || 0);
  return Object.entries(by).map(([date, requests]) => ({ date, requests })).sort((a, b) => a.date.localeCompare(b.date));
}

const sinceTs = `${since} 00:00:00`;
const [days, clicks, clicksTotal, votes, submissions, waitlist, feedback, mcp] = await Promise.all([
  requestsPerDay(), sql('clicks', [since]), sql('clicksTotal', [since]), sql('votes', [sinceTs]), sql('submissions', [sinceTs]),
  sql('waitlist', [sinceTs]), sql('feedback', [sinceTs]), sql('mcp', [since])]);
const one = rows => rows[0]?.n ?? 0;
mkdirSync(out, { recursive: true });
const names = Object.fromEntries(TOOLS.map(t => [t.slug, t.name]));
writeFileSync(join(out, 'weekly.md'), weeklyReport({ since, days, clicks, clicksTotal: one(clicksTotal), votes: one(votes), submissions: one(submissions), waitlist: one(waitlist), feedback: one(feedback), mcp, errors }, names));
const q = quotaState(days);
if (q && q.warn) writeFileSync(join(out, 'quota.md'), quotaIssue(q));
console.log(`usage report written; last full day ${q ? `${q.requests} requests (${Math.round(q.share * 100)}%)` : 'unknown'}; ${errors.length} read errors`);
