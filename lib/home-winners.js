// GET /api/winners: the #1 launch in each category of the most recent closed Launch Week, for the homepage "Launch Week N winners"
// section (public/assets/winners.js). Ranks come from lib/results.js through lib/winners.js, exactly as on the results page and the
// Hall of Fame: launches with the same number of upvotes share first place. A launch with no upvotes never counts as a winner, and at
// most MAX_TIED share a category's line, so a week nobody voted in shows no winners rather than everyone. Read-only.

import { categoryName } from './html.js';
import { listWeek } from './launches.js';
import { podiums, closedWeeks } from './winners.js';

export const MAX_TIED = 3;

// launches of one closed week -> [{ category, category_name, tied, more, launches: [{ slug, name, tagline, votes }] }]
export function topOfEachCategory(launches) {
  return podiums(launches)
    .map(({ category, entries }) => {
      const first = entries.filter(e => e.rank === 1 && e.launch.votes > 0);
      return { category, category_name: categoryName(category), tied: first.length > 1, more: Math.max(0, first.length - MAX_TIED),
        launches: first.slice(0, MAX_TIED).map(({ launch: l }) => ({ slug: l.slug, name: l.name, tagline: l.tagline, votes: l.votes })) };
    })
    .filter(c => c.launches.length);
}

export async function winnersApiResponse({ env, now = Date.now() }) {
  const send = (status, body, cache = 'no-store') => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': cache } });
  if (!env.DB) return send(503, { ok: false, error: 'Winners are unavailable.' });
  try {
    const [latest] = await closedWeeks(env.DB, now);
    if (!latest) return send(200, { ok: true, week: null, categories: [] }, 'public, max-age=300');
    const categories = topOfEachCategory(await listWeek(env.DB, latest.week));
    return send(200, { ok: true, week: latest.week, results_url: `/launches/week-${latest.week}/results/`, hall_of_fame_url: '/hall-of-fame/', categories }, 'public, max-age=300');
  } catch {
    return send(500, { ok: false, error: 'Something went wrong.' });
  }
}
