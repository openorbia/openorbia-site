// The AI Finder (/finder/): a goal in plain words ("make YouTube videos for free") becomes a few steps, and each step gets the best
// free tool for it from the Launch List, with its checked free tier, card, catch and setup. Shared by the page (public/assets/finder.js),
// the server (lib/finder.js, for the ready-made goals) and the tests. The tools are picked exactly as /stack/ picks them (fits() in
// stack-pick.js): only checked facts, never a tool that needs a paid service, never a Not confirmed card fact. Nothing typed is sent
// anywhere: the words are matched here, in the browser.
import { fits, COMPUTERS, CARDS, PRIVACY } from './stack-pick.js?v=b41c280fb3';

// what a tool's own description must say for some steps, so a voiceover step never picks a voice-agent framework
const CHAT = /chat (app|interface)|ai chat|chatting|assistant/i;
const WRITE = /chat (app|interface)|ai chat|chatting|assistant|writ/i;
const GUARD = /safety rules|jailbreak|toxic|personal data|prompt-injection|firewall/i;
const SUBS = /subtitle|caption|transcri/i;
const VOICE = /text-to-speech|reads text aloud|voice generation|audiobook|speech synthesis/i;
const IMG = /(make|create|generat|edit)\w*( and edit)? (ai )?images|image (and video )?generat|diffusion|ai images/i;
const MUSIC = /generat|writes the music|compos|song generator/i;
const PDFTXT = /pdf|ocr|scans|clean text|markdown/i;
const DOCQ = /ask|question|chat with/i;
const TRANS = /translat/i;
const WEB = /web|ai search/i;
const TEST = /\btest|red-team|red team|evaluat|vulnerab|scan/i;
const STT = /transcri|subtitle|caption|speech-to-text|speech recognition/i;

// Ready-made goals. Each step is a job, the TOPICS keys a tool may have for it (best match first) and, for some, what its description
// must say.
export const GOALS = {
  youtube: { label: 'Make YouTube videos', words: ['youtube', 'video', 'videos', 'vlog', 'channel', 'shorts', 'tiktok', 'reels'],
    steps: [['Write the script', ['writing', 'chat'], WRITE], ['Record the voiceover', ['speech'], VOICE], ['Make the video', ['video']],
      ['Design the thumbnail', ['images'], IMG], ['Add subtitles', ['transcription'], SUBS]] },
  podcast: { label: 'Start a podcast', words: ['podcast', 'podcasts', 'episode', 'episodes', 'audio show', 'interview show'],
    steps: [['Plan the episode', ['writing', 'chat'], WRITE], ['Make the intro music', ['music'], MUSIC], ['Add a voice', ['speech'], VOICE],
      ['Transcribe it', ['transcription'], STT], ['Share the clips', ['social']]] },
  social: { label: 'Grow on social media', words: ['social', 'instagram', 'linkedin', 'twitter', 'posts', 'post', 'followers', 'marketing', 'content'],
    steps: [['Write the posts', ['writing', 'chat'], WRITE], ['Make the images', ['images'], IMG], ['Make short videos', ['video']],
      ['Schedule them', ['social', 'linkedin']]] },
  job: { label: 'Get a job', words: ['job', 'jobs', 'resume', 'cv', 'hired', 'career', 'interview', 'interviews', 'cover letter', 'apply'],
    steps: [['Tailor your resume', ['resume']], ['Write cover letters', ['cover-letter']], ['Find jobs', ['job-search']],
      ['Track applications', ['applications']], ['Practice interviews', ['interview']]] },
  business: { label: 'Run a small business with AI', words: ['business', 'shop', 'store', 'customers', 'company', 'startup', 'office', 'clients', 'busywork'],
    steps: [['Ask an AI anything', ['chat'], CHAT], ['Chat with your documents', ['documents'], DOCQ], ['Take meeting notes', ['meetings']],
      ['Answer email', ['email']], ['Automate busywork', ['automation']]] },
  pdf: { label: 'Summarize and translate PDFs', words: ['pdf', 'pdfs', 'summarize', 'summary', 'summarise', 'document', 'documents', 'translate', 'contract', 'papers'],
    steps: [['Pull the text out of the PDF', ['documents'], PDFTXT], ['Summarize it', ['chat', 'documents'], DOCQ], ['Translate it', ['translation'], TRANS]] },
  research: { label: 'Research a topic', words: ['research', 'study', 'studying', 'learn', 'homework', 'thesis', 'report', 'sources', 'student'],
    steps: [['Search the web', ['search'], WEB], ['Read your documents', ['documents'], DOCQ], ['Ask follow-up questions', ['chat'], CHAT],
      ['Turn lectures into text', ['transcription'], STT]] },
  meetings: { label: 'Never take meeting notes again', words: ['meeting', 'meetings', 'notes', 'calls', 'zoom', 'minutes'],
    steps: [['Record and transcribe', ['meetings', 'transcription']], ['Summarize it', ['chat'], CHAT], ['Send the follow-up', ['email']]] },
  chatbot: { label: 'Add a chatbot to your website', words: ['chatbot', 'bot', 'website', 'support', 'help desk', 'customer service', 'faq'],
    steps: [['Build the chatbot', ['chatbot-builder']], ['Feed it your documents', ['documents'], DOCQ], ['Keep it safe', ['llm-safety'], GUARD]] },
  code: { label: 'Build an app with AI', words: ['code', 'coding', 'app', 'apps', 'program', 'software', 'developer', 'build', 'website builder'],
    steps: [['Code with AI', ['code']], ['Review the code', ['code-review']], ['Build an agent', ['agents']], ['Run open models', ['models']]] },
  music: { label: 'Make music', words: ['music', 'song', 'songs', 'beat', 'beats', 'singing', 'lyrics'],
    steps: [['Write the lyrics', ['writing', 'chat'], WRITE], ['Make the music', ['music'], MUSIC], ['Add a voice', ['speech'], VOICE], ['Make a video for it', ['video']]] },
  images: { label: 'Make images and art', words: ['image', 'images', 'art', 'picture', 'pictures', 'photo', 'photos', 'logo', 'drawing', 'design', 'thumbnail'],
    steps: [['Make the image', ['images'], IMG], ['Describe what you want', ['chat'], CHAT]] },
  private: { label: 'Use AI privately, offline', words: ['private', 'privately', 'offline', 'local', 'my computer', 'no cloud', 'privacy', 'secure'],
    steps: [['Chat offline', ['chat', 'local-ai'], CHAT], ['Run open models', ['models']], ['Search your files', ['documents'], DOCQ]], privacy: 'mine' },
  security: { label: 'Test the security of an AI app', words: ['security', 'ai app', 'pentest', 'hack', 'red team', 'vulnerabilities', 'jailbreak'],
    steps: [['Test the AI app', ['llm-testing'], TEST], ['Guard it', ['llm-safety'], GUARD], ['Pentest with AI', ['pentest']], ['Triage alerts', ['soc', 'alert-triage']]] },
};

// single words that point at one job, for goals that match no ready-made goal ("translate my voice notes")
const WORD_JOBS = [
  [['translate', 'translation', 'language'], 'Translate it', ['translation'], TRANS],
  [['transcribe', 'subtitles', 'captions', 'transcript'], 'Turn speech into text', ['transcription'], STT],
  [['voice', 'voiceover', 'narrate', 'speech', 'read aloud'], 'Make a voice', ['speech'], VOICE],
  [['image', 'images', 'picture', 'photo', 'art', 'logo'], 'Make the image', ['images'], IMG],
  [['video', 'videos', 'film'], 'Make the video', ['video']],
  [['music', 'song'], 'Make the music', ['music'], MUSIC],
  [['write', 'writing', 'blog', 'essay', 'article'], 'Write it', ['writing', 'chat'], WRITE],
  [['email', 'emails', 'inbox'], 'Handle email', ['email']],
  [['automate', 'automation', 'workflow'], 'Automate it', ['automation']],
  [['search', 'find'], 'Search the web', ['search'], WEB],
  [['code', 'coding'], 'Code with AI', ['code']],
  [['chat', 'ask', 'question', 'questions'], 'Ask an AI', ['chat'], CHAT],
  [['resume', 'cv'], 'Tailor your resume', ['resume']],
];

export const MAX_GOAL = 200;
const norm = s => ' ' + String(s || '').toLowerCase().slice(0, MAX_GOAL).replace(/[^a-z0-9]+/g, ' ').trim() + ' ';
const has = (text, w) => text.includes(' ' + w + ' ');

const goalScore = (text, key) => { const t = norm(text); return GOALS[key].words.reduce((n, w) => n + (has(t, w) ? (w.includes(' ') ? 2 : 1) : 0), 0); };

// -> the ready-made goal key that best matches the words, or null
export function matchGoal(text) {
  const t = norm(text);
  let best = null, score = 0;
  for (const key of Object.keys(GOALS)) { const s = goalScore(t, key); if (s > score) { best = key; score = s; } }
  return best;
}

// -> the steps for a goal: a ready-made one, or else one step per job word found (at most five), or [] when nothing matched
const wordSteps = text => { const t = norm(text); return WORD_JOBS.filter(([words]) => words.some(w => has(t, w))).map(([, label, topics, need]) => [label, topics, need]).slice(0, 5); };

export function stepsFor(text) {
  // a ready-made goal wins when two or more of its words match, or when one does and the words name fewer than two jobs of their own
  let key = Object.hasOwn(GOALS, text) ? text : matchGoal(text);
  if (key && key !== text && goalScore(text, key) < 2 && wordSteps(text).length >= 2) key = null;
  if (key) return { key, label: GOALS[key].label, steps: GOALS[key].steps, privacy: GOALS[key].privacy };
  return { key: null, label: null, steps: wordSteps(text) };
}

export const FINDER_DEFAULTS = { c: 'laptop', k: 'never', p: 'any' };
// the query string: q (the goal, at most MAX_GOAL characters) and the three options, each one checked against its own list
export function readOptions(search) {
  const q = new URLSearchParams(search), pick = (k, list) => (Object.hasOwn(list, q.get(k)) ? q.get(k) : FINDER_DEFAULTS[k]);
  return { q: String(q.get('q') || '').slice(0, MAX_GOAL), c: pick('c', COMPUTERS), k: pick('k', CARDS), p: pick('p', PRIVACY) };
}
export const optionsQuery = o => `?${new URLSearchParams({ q: o.q || '', c: o.c, k: o.k, p: o.p })}`;
export { COMPUTERS, CARDS, PRIVACY };

// -> [{ label, pick, more: [..2] }]: for each step the first tool in `rank` (most GitHub stars first) that has one of the step's
// topics (the first topic preferred) and fits the options. A tool is the pick for one step only while another tool fits; when the
// only fitting tool is already picked for an earlier step it is picked again (again: true). A step with nothing that fits has
// pick: null, so the page says so instead of padding it.
export function buildWorkflow(tools, topics, plan, o, rank = tools.map(t => t.slug)) {
  const a = { ...o, p: plan.privacy || o.p };
  const order = new Map(rank.map((s, i) => [s, i])), used = new Set();
  const sorted = tools.filter(t => fits(t, a)).sort((x, y) => (order.get(x.slug) ?? 1e9) - (order.get(y.slug) ?? 1e9));
  return plan.steps.map(([label, want, need]) => {
    const cands = want.flatMap(topic => sorted.filter(t => (topics[t.slug] || []).includes(topic)))
      .filter(t => !need || need.test(t.description))
      .filter((t, i, all) => all.indexOf(t) === i);
    const pick = cands.find(t => !used.has(t.slug)) || cands[0] || null;
    const again = !!pick && used.has(pick.slug);
    if (pick) used.add(pick.slug);
    return { label, pick, again, more: cands.filter(t => t !== pick).slice(0, 2) };
  });
}

// "No sign-up" only where the tool's own docs were checked for it (facts.account), never guessed
export const signUp = t => (t.facts.account === 'no' ? 'No sign-up needed' : t.facts.account === 'yes' ? 'Needs an account' : null);
