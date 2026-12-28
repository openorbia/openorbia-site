// How much of the free plan's daily D1 allowance is used today. Cloudflare's free plan allows 5 million rows read a day for the whole
// account (both databases), and once that is spent every read fails until 00:00 UTC (the outage of 2026-12-26). The numbers come
// from the GraphQL Analytics API, dataset d1AnalyticsAdaptiveGroups, field rowsRead (Cloudflare docs, D1 > Observability > Metrics
// and analytics, "Query via the GraphQL API"). Reading analytics costs no D1 rows.
//
//   ok    under 50%: the checks run in full
//   warn  50% or more: the founder gets an issue (an email from GitHub); the checks read only a sample of the sitemap
//   stop  60% or more: the same, and the merge queue waits for tomorrow (00:00 UTC)

export const FREE_ROWS_READ_PER_DAY = 5_000_000;
export const WARN_SHARE = 0.5;
export const STOP_SHARE = 0.6;
export const SAMPLE_SIZE = 40;   // sitemap pages a check reads when the budget is tight

export const QUERY = `query($accountTag: string!, $start: Date, $end: Date) { viewer { accounts(filter: { accountTag: $accountTag }) {
  d1AnalyticsAdaptiveGroups(limit: 10000, filter: { date_geq: $start, date_leq: $end }) { sum { rowsRead } dimensions { date } } } } }`;

// -> total rows read on `date` across the account's databases, from a GraphQL answer; null when the answer has no data
export function rowsReadOn(answer, date) {
  const groups = answer?.data?.viewer?.accounts?.[0]?.d1AnalyticsAdaptiveGroups;
  if (!Array.isArray(groups)) return null;
  return groups.filter(g => g?.dimensions?.date === date).reduce((n, g) => n + Number(g?.sum?.rowsRead || 0), 0);
}

// -> { rows, share, level: 'ok' | 'warn' | 'stop' | 'unknown' }. Unknown (no token, an API error) never blocks anything.
export function budget(rows) {
  if (typeof rows !== 'number' || !Number.isFinite(rows) || rows < 0) return { rows: null, share: null, level: 'unknown' };
  const share = rows / FREE_ROWS_READ_PER_DAY;
  return { rows, share, level: share >= STOP_SHARE ? 'stop' : share >= WARN_SHARE ? 'warn' : 'ok' };
}

// n URLs spread evenly over the list (first and last included), in their order; the whole list when it is short
export function sample(urls, n = SAMPLE_SIZE) {
  if (!Number.isInteger(n) || n <= 0 || urls.length <= n) return urls.slice();
  if (n === 1) return [urls[0]];
  const out = [];
  for (let i = 0; i < n; i++) out.push(urls[Math.round(i * (urls.length - 1) / (n - 1))]);
  return [...new Set(out)];
}

// SITEMAP_SAMPLE in the environment: a positive whole number, or 0 for every URL
export const sampleSize = env => { const n = Number(env?.SITEMAP_SAMPLE); return Number.isInteger(n) && n > 0 ? n : 0; };
