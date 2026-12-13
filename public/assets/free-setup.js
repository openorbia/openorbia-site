// "Find my free setup": instant matches from the checked Launch List facts, computed in the browser. Nothing typed is sent anywhere.
// It only ranks by how many of the person's words appear in a tool's own description, task and free-tier text; it never picks a "best" tool.
import { TOOLS } from './tools.js?v=6d804d7bfe';

const STOP = new Set('a an and are as at be by can do for from get have how i in into is it its me my of on or our so that the their them this to use using want we with without you your need make my free ai tool tools'.split(' '));

export const words = text => [...new Set(String(text || '').toLowerCase().replace(/[^a-z0-9+#\s-]/g, ' ').split(/\s+/)
  .map(w => w.replace(/^-+|-+$/g, '')).filter(w => w.length > 2 && !STOP.has(w)))];

const stem = w => (w.length > 4 ? w.replace(/(ing|ed|es|s)$/, '') : w);
const haystack = t => `${t.name} ${t.description} ${t.facts.task || ''} ${t.facts.freeTier || ''}`.toLowerCase();

const needsCard = t => t.facts.cardRequired !== 'no';
const isLocal = t => t.localAI || /your (computer|laptop)|on-device|locally/i.test(t.facts.dataLocation || '');

// A match needs at least one of the person's words; the constraints (no card, runs on my computer, who it is for) must all hold.
export function suggest(text, { noCard = false, runsLocally = false, audience = '' } = {}, tools = TOOLS, limit = 3) {
  const ws = words(text).map(stem);
  if (!ws.length) return [];
  return tools
    .filter(t => (!noCard || !needsCard(t)) && (!runsLocally || isLocal(t)) && (!audience || !['biz', 'job', 'sec'].includes(audience) || t.category === audience))
    .map(t => { const h = haystack(t); return { t, score: ws.filter(w => h.includes(w)).length + (ws.some(w => t.name.toLowerCase().includes(w)) ? 1 : 0) }; })
    .filter(x => x.score > 0)
    .sort((a, b) => b.score - a.score || a.t.name.localeCompare(b.t.name))
    .slice(0, limit)
    .map(x => x.t);
}
