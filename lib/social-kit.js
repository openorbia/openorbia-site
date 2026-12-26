// The weekly social kit (scripts/build-social.mjs): what goes on the Monday images and in the post text. Built only from the
// launches in data/launches.json and the winners /api/winners reports (the same ranks as the results page). Nothing is posted:
// the founder posts it.

const SITE = 'https://www.openorbia.com';
const CATEGORY_NAMES = { biz: 'Small businesses', job: 'Job seekers', sec: 'Security teams', dev: 'Developers' };

// the week whose lineup opens next (today included) -> { week, date, launches }, or null
export function nextLineup(launches, opensAt, now = Date.now()) {
  const dates = [...new Set(launches.filter(l => !l.sample).map(l => l.launch_date))].sort();
  const date = dates.find(d => opensAt(d) + 24 * 3600e3 > now);
  if (!date) return null;
  const list = launches.filter(l => !l.sample && l.launch_date === date);
  return { week: list[0].launch_week, date, launches: list };
}

const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

// winners: the /api/winners body; lineup: nextLineup() -> { x, linkedin } post texts
export function postTexts(winners, lineup) {
  const won = winners && winners.week && winners.categories.length
    ? winners.categories.map(c => `${CATEGORY_NAMES[c.category] || c.category_name}: ${c.launches.map(l => `${l.name} (${plural(l.votes, 'upvote')})`).join(', ')}${c.tied ? ', tied' : ''}`)
    : [];
  const resultsUrl = winners && winners.week ? `${SITE}/launches/week-${winners.week}/results/` : null;
  const names = lineup ? lineup.launches.slice(0, 6).map(l => l.name) : [];
  const more = lineup ? Math.max(0, lineup.launches.length - names.length) : 0;
  const x = [
    won.length ? `Launch Week ${winners.week} winners on OpenOrbia 🏆\n\n${won.map(w => `• ${w}`).join('\n')}\n\n${resultsUrl}` : null,
    lineup ? `Launch Week ${lineup.week} is live: ${plural(lineup.launches.length, 'free AI tool')}, every free tier checked against the docs.\n\n${names.join(', ')}${more ? ` and ${more} more` : ''}\n\nVote: ${SITE}/launches/` : null,
  ].filter(Boolean);
  const linkedin = [
    won.length ? `Congratulations to the Launch Week ${winners.week} winners on OpenOrbia:\n\n${won.map(w => `🏆 ${w}`).join('\n')}\n\nFull results: ${resultsUrl}` : null,
    lineup ? `This week, ${plural(lineup.launches.length, 'free AI tool')} launch on OpenOrbia. We checked each one's free tier, whether it needs a card, and the catch against its official docs, so you don't have to.\n\n${lineup.launches.map(l => `• ${l.name}: ${l.tagline}`).join('\n')}\n\nVoting is open all week: ${SITE}/launches/` : null,
  ].filter(Boolean).join('\n\n---\n\n');
  return { x, linkedin };
}
