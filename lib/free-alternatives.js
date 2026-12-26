// "Free alternatives with no paid key" on a tool page (founder's request, 2026-12-26: evidence-based alternatives, not just a filter).
// Shown on the pages of tools that need a paid service, or whose free part needs a card or doesn't say. Each suggestion:
//   - does the same job: it shares at least one task topic with the tool (TOPICS in public/assets/tools.js; "local-ai" is a property,
//     not a task, so it never counts as the same job)
//   - is free to run: no paid service or key required, and its docs say no card is needed
//   - comes with its reasons, all from its checked facts: the shared tasks, no card, no paid key, where your data goes, open source
// Ordered by how many tasks it shares, then by the freedoms it adds (runs on your computer, open source), then by name, so the answer
// is the same on every visit. Never the founder's own tools, nor tools the founder keeps off the homepage. Regional availability is
// not tracked, so it is never a reason.

import { TOOLS, TOPICS, canFeature } from '../public/assets/tools.js';
import { needsPaidService } from '../public/assets/facts.js';

const TASKS = slug => (TOPICS[slug] || []).filter(k => k !== 'local-ai');
const local = t => /^(Runs on your computer|Your server)/.test(t.facts?.dataLocation || '');
export const topicWords = k => k.replace(/-/g, ' ');

export const wantsFreeAlternatives = tool => needsPaidService(tool.facts) || tool.facts?.cardRequired !== 'no';

export function freeAlternatives(tool, count = 3) {
  const mine = new Set(TASKS(tool.slug));
  if (!mine.size) return [];
  return TOOLS.filter(t => t.slug !== tool.slug && canFeature(t) && !needsPaidService(t.facts) && t.facts.cardRequired === 'no')
    .map(t => ({ t, shared: TASKS(t.slug).filter(k => mine.has(k)) }))
    .filter(x => x.shared.length)
    .map(x => ({ ...x, bonus: (local(x.t) ? 1 : 0) + (x.t.badge === 'os' ? 1 : 0) }))
    .sort((a, b) => b.shared.length - a.shared.length || b.bonus - a.bonus || a.t.name.localeCompare(b.t.name))
    .slice(0, count)
    .map(({ t, shared }) => ({ tool: t, reasons: [`Same job: ${shared.map(topicWords).join(', ')}`, 'No card', (t.facts.paidDeps?.level || 'none') === 'none' ? 'No paid service at all' : 'No paid key required (one is optional)', ...(local(t) ? [t.facts.dataLocation.startsWith('Your server') ? 'Runs on your own server' : 'Runs on your computer'] : []), ...(t.badge === 'os' ? ['Open source'] : [])] }));
}
