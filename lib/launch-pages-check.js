// The launches a deploy adds: real launches (never samples) in `after` whose slug isn't in `before` (both: data/launches.json contents).
// Used by scripts/check-launch-pages.mjs after each production deploy.
export function newLaunchSlugs(before, after) {
  const had = new Set(((before && before.launches) || []).map(l => l && l.slug));
  return ((after && after.launches) || []).filter(l => l && l.slug && !l.sample && !had.has(l.slug)).map(l => l.slug);
}
