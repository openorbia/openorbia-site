// "Describe what you need" on /tools/: a plain sentence ("I run a small bakery and want to answer customer emails") read as the
// site's own filters, with no AI service and nothing sent anywhere. lib/tools-page.js uses it when no tool has every word of a
// search, so a name or a short search ("ollama", "resume") still works as before.
//
// It recognises three things, each from a fixed list of phrases below:
//   - who it is for: an audience the Tools page already offers (small business, job seeker, security team, developer, ...)
//   - what to do: topics from TOPICS in public/assets/tools.js, named the way /compare/ names them (TASK_LABELS)
//   - must-haves: no card, data stays on your computer or server, no install, self-hosted, open source, works with local AI,
//     no paid service
// Tools are then ranked: matching topics first, then the audience, then the remaining words, ties in the list's own order. A
// must-have is a hard filter. Each result carries the reasons it fits, so the card can say why it is there.

import { ROWS, TOOLS, TOPICS, FOR_OPTIONS, inAudience, slugOf } from '../public/assets/tools.js';
import { searchWords, setupKey } from '../public/assets/launch-filters.js';
import { needsPaidService } from '../public/assets/facts.js';
import { TASK_LABELS } from './compare-index.js';

// who: [audience key, phrases]. Only an audience the Tools page offers is used.
const WHO = [
  ['biz', /\b(small business(es)?|my business|business owner|(my |a )?(shop|store|bakery|restaurant|caf[eé]|salon|agency|studio|clinic|practice|firm|startup|online store|e-?commerce|etsy|shopify)|freelanc\w*|my clients|my customers|customers?)\b/],
  ['job', /\b(job ?seeker|job hunt\w*|looking for (a |my next )?(new )?job|find (a |my next )?(new )?job|unemployed|career change|laid off|my career)\b/],
  ['sec', /\b(security team|blue team|red team|soc analyst|pentester|security engineer|infosec|cyber ?security)\b/],
  ['dev', /\b(developers?|programmers?|software engineers?|coders?|my (code|repo|codebase)|coding)\b/],
  ['research', /\b(researchers?|research(ing)?|students?|thesis|dissertation|academic|papers?|literature review|writers?|journalists?)\b/],
  ['creators', /\b(creators?|youtubers?|youtube channel|podcasters?|my podcast|marketers?|marketing|influencers?|musicians?|artists?|designers?|content)\b/],
];

// what: [topic key, phrases]. The keys are TOPICS / TASK_LABELS keys.
const WHAT = [
  ['email', /\b(e-?mails?|inbox|mailbox|newsletters?)\b/],
  ['chatbot-builder', /\b(chat ?bots?|support bots?|website chat|chat on my (web)?site|customer (support|service|questions)|answer (customer |client )?questions|faqs?)\b/],
  ['transcription', /\b(transcri\w*|speech to text|dictat\w*|subtitles?|captions?)\b/],
  ['meetings', /\b(meetings?|calls? notes|zoom|minutes|note ?taker)\b/],
  ['documents', /\b(documents?|docs|pdfs?|contracts?|invoices?|receipts?|paperwork|files|knowledge base|manuals?|reports?)\b/],
  ['automation', /\b(automat\w*|workflows?|zapier|repetitive|connect (my )?apps|integrations?)\b/],
  ['agents', /\b(agents?|agentic)\b/],
  ['chat', /\b(chat ?gpt|chat with|chatbot alternative|ai assistant|assistant|ask (an )?ai)\b/],
  ['models', /\b(open (source |weight )?models?|llms?|language models?|llama|run models?)\b/],
  ['social', /\b(social media|instagram|tiktok|facebook|tweets?|x posts|social posts|schedule posts?|linkedin posts?)\b/],
  ['search', /\b(web search|search the web|answer engine|with sources|perplexity|look things up)\b/],
  ['images', /\b(images?|pictures?|photos?|logos?|illustrations?|artwork|backgrounds?|product shots?|thumbnails?)\b/],
  ['speech', /\b(text to speech|voice ?overs?|read (it )?aloud|narrat\w*|tts|audiobooks?)\b/],
  ['music', /\b(music|songs?|beats?|soundtracks?|jingles?)\b/],
  ['video', /\b(videos?|clips?|reels?|shorts)\b/],
  ['job-search', /\b(job search|find (a |my next )?(new )?job|job listings?|job boards?|apply (to|for) jobs|job hunt\w*|job openings?)\b/],
  ['resume', /\b(r[eé]sum[eé]s?|cvs?)\b/],
  ['cover-letter', /\b(cover letters?)\b/],
  ['applications', /\b(job applications?|track (my )?applications?|application tracker)\b/],
  ['interview', /\b(interviews?|mock interview)\b/],
  ['linkedin', /\b(linkedin)\b/],
  ['llm-testing', /\b(test (my )?(chat ?bot|llm|ai app|model)s?|jailbreaks?|prompt injections?|red[- ]team\w*|evals?|evaluate (my )?(llm|model|ai))\b/],
  ['llm-safety', /\b(guardrails?|pii|toxic\w*|moderation|ai safety)\b/],
  ['soc', /\b(soc|security operations|siem|incident response|threat hunt\w*)\b/],
  ['alert-triage', /\b(alerts?|triage)\b/],
  ['pentest', /\b(pen ?test\w*|penetration test\w*|vulnerabilit\w*|hack(ing)? (my|our)|ctf)\b/],
  ['code', /\b(code|coding|program(ming)?|software|build (an? )?(app|website|site)|web ?app|scripts?)\b/],
  ['code-review', /\b(code reviews?|review (my )?(code|pull requests?|prs?)|secure code)\b/],
  ['browser', /\b(browse|browser automation|fill (in )?forms|web automation|scrap\w*)\b/],
  ['seo', /\b(seo|search rankings?|rank (higher )?on google|keywords?|blog traffic)\b/],
  ['writing', /\b(grammar|proofread\w*|spelling|essays?|blog posts?|articles?|copywriting|rewrite|rephrase|improve my writing|write better)\b/],
  ['translation', /\b(translat\w*|other languages|multilingual|subtitles in)\b/],
  ['calendar', /\b(calendar|scheduling|schedule (my )?(meetings|day|week)|appointments?|bookings?)\b/],
];

const WHAT_RE = Object.fromEntries(WHAT);

// must-haves: [key, label, phrases]
const MUST = [
  ['nocard', 'No card needed', /\b(no (credit )?card|without (a )?(credit )?card|no payment|without paying|no credit card)\b/],
  ['nopaid', 'No paid service needed', /\b(completely free|totally free|100% free|for free|free of charge|no cost|zero cost|no budget|zero budget|don'?t want to pay|without paying)\b/],
  ['mine', 'Data stays on your computer or server', /\b(private(ly)?|privacy|offline|without (the )?(internet|cloud)|on my (own )?(computer|laptop|pc|mac|machine|server|hardware)|locally|confidential|keep (my )?data|data (stays|stay) )/],
  ['browser', 'No install', /\b(no install(ation)?|without install\w*|in (my |the )?browser|nothing to install|online tool)\b/],
  ['selfhost', 'Self-hosted', /\b(self[- ]?host\w*|my own server|on our server|docker)\b/],
  ['desktop', 'Desktop app', /\b(desktop app|app for (mac|windows|linux))\b/],
  ['os', 'Open source', /\b(open[- ]source|oss)\b/],
  ['local', 'Works with local AI', /\b(local (ai|models?|llms?)|ollama|run (it |ai )?locally)\b/],
];

const AUDIENCE_LABEL = { biz: 'For small businesses', job: 'For job seekers', sec: 'For security teams', dev: 'For developers', research: 'For researchers and writers', creators: 'For creators and marketers' };

// the words a phrase list above already used, so they do not also count as plain search words
const consumed = (text, re) => { const g = new RegExp(re.source, 'g'); return (text.match(g) || []).join(' '); };

// A sentence -> what it asks for. Nothing recognised: null.
export function understand(q) {
  const text = ` ${String(q || '').toLowerCase().replace(/[’']/g, "'").replace(/\s+/g, ' ').trim()} `;
  if (!text.trim()) return null;
  let used = '';
  const who = WHO.find(([k, re]) => Object.hasOwn(FOR_OPTIONS, k) && re.test(text));
  if (who) used += ' ' + consumed(text, who[1]);
  const topics = [];
  for (const [k, re] of WHAT) if (TASK_LABELS[k] && re.test(text)) { topics.push(k); used += ' ' + consumed(text, re); }
  // "write code" is about code, not writing
  if (topics.includes('code') && topics.includes('writing') && !/\b(grammar|proofread|essay|blog|article|copywriting)/.test(text)) topics.splice(topics.indexOf('writing'), 1);
  const must = {};
  for (const [k, , re] of MUST) if (re.test(text)) { must[k] = true; used += ' ' + consumed(text, re); }
  // "test my chatbot" is about testing a chatbot, not building one
  if (topics.includes('llm-testing') && topics.includes('chatbot-builder')) topics.splice(topics.indexOf('chatbot-builder'), 1);
  if (must.browser && (must.selfhost || must.desktop)) { delete must.selfhost; delete must.desktop; }
  if (must.selfhost && must.desktop) delete must.desktop;
  const skip = new Set(searchWords(used));
  const words = searchWords(text.trim()).filter(w => !skip.has(w) && !EXTRA_FILLER.has(w));
  if (!who && !topics.length && !Object.keys(must).length) return null;
  // words: what no phrase above used (they can qualify a tool); rank: every meaningful word (it orders the results)
  const rank = searchWords(text.trim()).filter(w => !EXTRA_FILLER.has(w));
  return { for: who ? who[0] : '', topics, must, words, rank };
}
const EXTRA_FILLER = new Set(['run', 'small', 'answer', 'like', 'would', 'should', 'make', 'our', 'we', 'us', 'something', 'thing', 'things', 'way', 'easy', 'easily', 'quick', 'quickly', 'better', 'more', 'just', 'also', 'without', 'own', 'people', 'work', 'job', 'have', 'has', 'how', 'what', 'which', 'where', 'when', 'who', 'all', 'every', 'each', 'lot', 'lots', 'much', 'many', 'very', 'really', 'from', 'about', 'into', 'out', 'up', 'at', 'by', 'be', 'so', 'this', 'there', 'their', 'them', 'they', 'you', 'your', 'it\'s', 'i\'m', 'im', 'am', 'was', 'been', 'will', 'want', 'wants', 'please']);

// The labels for the "We read this as" line, in reading order: who, what, must-haves
export function understoodLabels(u) {
  if (!u) return [];
  return [
    ...(u.for ? [AUDIENCE_LABEL[u.for] || FOR_OPTIONS[u.for]] : []),
    ...u.topics.map(k => TASK_LABELS[k]),
    ...MUST.filter(([k]) => u.must[k]).map(([, label]) => label),
  ];
}

const base = v => String(v || '').replace(/ \(.*\)$/, '');
const passes = (row, tool, must) => {
  const f = row[8] || {};
  if (must.nocard && f.cardRequired !== 'no') return false;
  if (must.nopaid && needsPaidService(f)) return false;
  if (must.mine && !['Runs on your computer', 'Your server'].includes(base(f.dataLocation))) return false;
  if (must.browser && setupKey(f) !== 'browser') return false;
  if (must.selfhost && setupKey(f) !== 'selfhost') return false;
  if (must.desktop && setupKey(f) !== 'desktop') return false;
  if (must.os && row[4] !== 'os') return false;
  if (must.local && !row[6]) return false;
  return true;
};

// The tools for what `u` asks, best first, each with why it fits: [{ tool, why: [labels] }]. `keep(row)` applies the page's own
// filters (the chips). With topics, only tools with at least one of them; without, tools for the audience or with the words.
export function understoodTools(u, keep = () => true, limit = 24) {
  if (!u) return [];
  const bySlug = new Map(TOOLS.map(t => [t.slug, t]));
  const out = [];
  ROWS.forEach((row, i) => {
    const tool = bySlug.get(slugOf(row[0]));
    if (!tool || !keep(row) || !passes(row, tool, u.must)) return;
    const mine = TOPICS[tool.slug] || [];
    const hay = ` ${row[0]} ${row[2]} ${(row[8] && row[8].task) || ''} `.toLowerCase();
    // a topic counts when the tool is tagged with it, or when its own description or task line uses that topic's words
    const hitTopics = u.topics.filter(k => mine.includes(k) || WHAT_RE[k].test(hay));
    const forHit = !!u.for && inAudience(u.for, row[0], row[3]);
    const hitWords = u.words.filter(w => hay.includes(w)).length;
    if (u.topics.length ? !hitTopics.length : !(forHit || hitWords)) return;
    const rankWords = (u.rank || u.words).filter(w => hay.includes(w)).length;
    const f = row[8] || {};
    const why = [
      ...hitTopics.map(k => TASK_LABELS[k]),
      ...(forHit ? [AUDIENCE_LABEL[u.for] || FOR_OPTIONS[u.for]] : []),
      ...(u.must.nocard ? ['No card needed'] : []),
      ...(u.must.nopaid ? ['No paid service needed'] : []),
      ...(u.must.mine ? [base(f.dataLocation)] : []),
      ...(u.must.browser ? ['No install'] : []),
      ...(u.must.selfhost ? ['Self-hosted'] : []),
      ...(u.must.desktop ? ['Desktop app'] : []),
      ...(u.must.os ? ['Open source'] : []),
      ...(u.must.local ? ['Works with local AI'] : []),
    ];
    out.push({ tool, why, score: hitTopics.reduce((n, k) => n + (mine.includes(k) ? 5 : 3), 0) + (forHit ? 2 : 0) + rankWords, i });
  });
  return out.sort((a, b) => b.score - a.score || a.i - b.i).slice(0, limit).map(({ tool, why }) => ({ tool, why }));
}
