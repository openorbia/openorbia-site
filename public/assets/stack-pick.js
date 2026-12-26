// "Build my free AI stack" (/stack/): the questions and the pick, shared by the page (public/assets/stack.js) and the tests.
// A stack is one tool per job, chosen only from checked Launch List facts: never a tool that needs a paid service, never one whose
// card fact is Not confirmed (canFeature), and the visitor's answers filter the rest. Nothing is sent anywhere: it all runs here.

export const ROLES = {
  biz: { label: 'I run a small business', jobs: [['chat', 'Ask an AI anything'], ['documents', 'Chat with your documents'], ['automation', 'Automate busywork'], ['meetings', 'Meeting notes'], ['email', 'Sort your email'], ['images', 'Make and edit images']] },
  job: { label: "I'm looking for a job", jobs: [['resume', 'Tailor your resume'], ['cover-letter', 'Draft cover letters'], ['job-search', 'Find jobs'], ['interview', 'Practice interviews'], ['applications', 'Track applications']] },
  creator: { label: 'I make content', jobs: [['images', 'Images'], ['video', 'Video'], ['music', 'Music'], ['speech', 'Voiceover'], ['transcription', 'Transcripts and subtitles'], ['writing', 'Writing']] },
  dev: { label: 'I build software', jobs: [['code', 'Code with AI'], ['agents', 'Build agents'], ['models', 'Run open models'], ['browser', 'Automate a browser'], ['code-review', 'Review code']] },
  sec: { label: 'I work in security', jobs: [['llm-testing', 'Test AI apps'], ['llm-safety', 'Guard AI apps'], ['pentest', 'Pentest with AI'], ['soc', 'Triage alerts']] },
};
export const COMPUTERS = {
  browser: { label: 'Only a browser or phone', setups: ['Browser, ready to use'] },
  laptop: { label: 'A laptop, I can install apps', setups: ['Browser, ready to use', 'Desktop app'] },
  power: { label: 'I can run servers and the terminal', setups: ['Browser, ready to use', 'Desktop app', 'Install & self-host'] },
};
export const CARDS = { never: 'Never ask for my card', ok: "A card is fine if it isn't charged" };
export const PRIVACY = { any: 'Anywhere is fine', mine: 'Only on my computer or server' };
export const DEFAULTS = { r: 'biz', c: 'laptop', k: 'never', p: 'any' };

// the answers from a query string, each one checked against its own list
export function readAnswers(search) {
  const q = new URLSearchParams(search), pick = (k, list) => (Object.hasOwn(list, q.get(k)) ? q.get(k) : DEFAULTS[k]);
  return { r: pick('r', ROLES), c: pick('c', COMPUTERS), k: pick('k', CARDS), p: pick('p', PRIVACY) };
}
export const answersQuery = a => `?r=${a.r}&c=${a.c}&k=${a.k}&p=${a.p}`;

const paid = t => t.facts.paidDeps && t.facts.paidDeps.level === 'required';
const local = t => /^(Runs on your computer|Your server)/.test(t.facts.dataLocation || '');
export const canFeatureTool = t => !t.founder && t.facts.featureOnHomepage !== false && ['yes', 'no'].includes(t.facts.cardRequired);

export function fits(tool, a) {
  const f = tool.facts;
  return canFeatureTool(tool) && !paid(tool) && COMPUTERS[a.c].setups.includes(f.setup)
    && (a.k === 'ok' || f.cardRequired === 'no') && (a.p === 'any' || local(tool));
}

// -> [{ topic, label, pick, more: [..2] }] in the role's job order; `rank` is the tools in order (most GitHub stars first); a tool
// is the pick for one job only, so a stack is never the same tool five times. A job with nothing that fits says so (pick: null).
export function buildStack(tools, topics, a, rank = tools.map(t => t.slug)) {
  const order = new Map(rank.map((s, i) => [s, i])), used = new Set();
  const sorted = tools.filter(t => fits(t, a)).sort((x, y) => (order.get(x.slug) ?? 1e9) - (order.get(y.slug) ?? 1e9));
  return ROLES[a.r].jobs.map(([topic, label]) => {
    const cands = sorted.filter(t => (topics[t.slug] || []).includes(topic));
    const pick = cands.find(t => !used.has(t.slug)) || null;
    if (pick) used.add(pick.slug);
    return { topic, label, pick, more: cands.filter(t => t !== pick).slice(0, 2) };
  });
}
