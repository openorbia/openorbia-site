// The deployed commit. The deploy workflow (.github/workflows/deploy.yml) overwrites this file with the commit's SHA just before
// `wrangler pages deploy`, so each deploy is told apart at runtime; in the repository and in tests it stays 'dev'.
// lib/final-cache.js puts it in its cache keys, so a deploy that changes a final page's code shows the new page at once instead of
// the previous deploy's cached copy for up to 6 hours (2026-12-30: /best-of-2026/ kept its old layout after a deploy).
export const BUILD_ID = 'dev';
