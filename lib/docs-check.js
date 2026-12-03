// A DRAFT docs-check of one submitted tool: what its own pages say about the Free facts, with a quote and a source for each.
//
//   node ops/scripts/docs-check.mjs https://github.com/you/tool [--maker maker.json] [--out draft.md]
//
// The founder checks every fact against the official docs before a tool is listed (CLAUDE.md, README). This only does the reading: it
// fetches the tool's homepage, pricing, docs and privacy pages (its own site) or its GitHub README and licence, picks out the sentences
// that bear on each fact, and lines them up beside what the maker said. A line is "found" when a quote on the page backs it, and
// UNCONFIRMED when nothing was found. Nothing here is a verdict, nothing is written to the listing, nothing is sent, and no project code
// is ever fetched as code or run. Pages are untrusted text: they are only searched for words and quoted back, never obeyed.
//
// Every fetch goes through the same address rules as /api/lookup (https only, public host names, redirects re-checked, size and time
// limits), and only pages on the tool's own site (or its repository's README) are read.

import { safeFetch, readCapped, pageWords, pricingSignal, pricingLink, githubRepo, checkTarget, clean, decodeEntities, MAX_PAGE_BYTES } from './lookup.js';

export const MAX_PAGES = 6;
const PAGE_MS = 8000;
const ACCEPT_HTML = 'text/html,application/xhtml+xml';

// ---- picking sentences out of a page ----

// The whole sentence around the first match of each pattern when it is at most 220 characters; a longer one is cut to ±70 characters
// at word edges (with …): -> [short quote]
export function quotes(text, patterns, max = 2) {
  const out = [];
  const edge = i => /[.!?]\s/.test(text.slice(Math.max(0, i - 2), i));   // a sentence starts here
  for (const re of patterns) {
    const m = re.exec(text);
    if (!m) continue;
    const end = m.index + m[0].length;
    let from = m.index, to = end;
    while (from > 0 && !edge(from)) from--;
    while (to < text.length && !/[.!?]/.test(text[to - 1])) to++;
    let whole = to - from <= 220;
    if (!whole) { from = Math.max(0, m.index - 70); to = Math.min(text.length, end + 70); }
    let q = text.slice(from, to);
    if (!whole && from) q = q.replace(/^\S*\s/, '');
    if (!whole && to < text.length) q = q.replace(/\s\S*$/, '');
    const quote = `${!whole && from ? '…' : ''}${clean(q, 240)}${!whole && to < text.length ? '…' : ''}`;
    if (!out.includes(quote)) out.push(quote);
    if (out.length >= max) break;
  }
  return out;
}

const CARD_NO = [/\bno credit card\b[^.]{0,30}/i, /\bno card (?:is )?(?:needed|required)\b/i, /\bwithout (?:a|any) (?:credit )?card\b/i];
// "No credit card required" says the opposite of "credit card required", so each pattern refuses a "no" or "not" just before it
const CARD_YES = [/(?<!\b(?:no|not|without) )(?<!\bwithout a )credit card (?:is )?(?:required|needed)\b/i, /(?<!\b(?:no|not|without)(?: a)?(?: credit)? )\b(?:card|payment method) (?:is )?required\b/i, /(?<!\b(?:no|not|without) )\benter (?:a|your) (?:credit )?card\b/i];
const PAID_DEP = [
  /\b(?:bring your own|requires?|needs?)[^.]{0,40}\b(?:api[- ]?key|subscription|paid (?:plan|account|service))\b[^.]{0,40}/i,
  /\b(?:openai|anthropic|gemini|google ai|mistral|cohere|elevenlabs)[^.]{0,20}api[- ]?key\b[^.]{0,30}/i,
  /\bpaid (?:plan|tier|subscription) (?:is )?(?:required|needed)\b/i,
];
const LOCAL = [
  /\b(?:runs?|works?|run it)[^.]{0,20}\b(?:locally|on[- ]device|offline|on your (?:own )?(?:machine|computer|hardware))\b[^.]{0,40}/i,
  /\b(?:100% |fully |entirely )?(?:local|offline|on-device)[ -](?:first|only|ai|models?)\b/i,
  /\bself[- ]host(?:ed|ing)?\b[^.]{0,40}/i,
  /\b(?:ollama|llama\.cpp|lm studio|local models?)\b[^.]{0,40}/i,
];
const DATA = [
  /\b(?:we|it|nothing)[^.]{0,20}\b(?:never|does not|doesn't|do not|don't)[^.]{0,20}\b(?:store|collect|send|upload|share|sell)\b[^.]{0,60}/i,
  /\byour (?:data|files|prompts|code|notes)[^.]{0,30}\b(?:stay|stays|never leave|never leaves|remain|remains)\b[^.]{0,40}/i,
  /\bsends? (?:your )?(?:data|prompts|code|files|queries|text)[^.]{0,60}/i,
  /\b(?:data|information|content|prompts?)\b[^.]{0,40}\b(?:is |are )?(?:stored|processed|retained|transmitted|sent)\b[^.]{0,60}/i,
  /\b(?:servers?|cloud)\b[^.]{0,30}\b(?:located|hosted|based|stored)\b[^.]{0,40}/i,
  /\b(?:third[- ]part(?:y|ies)|sub-?processors?)\b[^.]{0,60}/i,
  /\b(?:we )?(?:do not|don't|never) train\b[^.]{0,50}/i,
  /\b(?:telemetry|analytics|tracking)\b[^.]{0,50}/i,
];
// what the page says about where data goes: only a plain statement sets a draft value (the founder still reads it)
const DATA_STAYS = [/\b(?:never|not) (?:leaves?|sent|send|upload|uploaded|collect|collected|store|stored)\b/i, /\b(?:stays?|remains?) (?:on|in) (?:your|the) (?:device|machine|computer|browser)\b/i, /\bon[- ]device\b/i, /\b100% (?:local|private)\b/i];
const DATA_SENT = [/\b(?:sends?|sent|transmitted|processed)\b[^.]{0,40}\b(?:to|on) (?:our|the|openai|anthropic|a) (?:servers?|cloud|api|provider|service)\b/i, /\bour (?:servers|cloud)\b/i];
const LIMITS = [
  /\bfree (?:plan|tier)\b[^.]{0,30}\b(?:includes?|limited to|up to|allows?|gets? you)\b[^.]{0,90}/i,
  /\b\d[\d,]*\s*(?:requests|messages|credits|tokens|projects|users|seats|queries|minutes|gb|mb)\s*(?:per|a|\/)\s*(?:day|month|hour|week)\b/i,
  /(?<!\bnot )\b(?:limited|capped|rate[- ]limited) (?:to|at)\b[^.]{0,60}/,
];

// ---- a README: the install section's first code block, verbatim, with its heading cited ----

export function installBlock(markdown) {
  const lines = String(markdown).split('\n');
  for (let i = 0; i < lines.length; i++) {
    const h = /^(#{1,4})\s+(.*)$/.exec(lines[i]);
    if (!h || !/\b(install|installation|download|quick ?start|get(?:ting)? started|usage|run)\b/i.test(h[2])) continue;
    // up to the next heading of the same or a higher level, so "## Download" reaches the code under its "### macOS"
    const stop = new RegExp(`^#{1,${h[1].length}}\\s`);
    for (let j = i + 1; j < lines.length && !stop.test(lines[j]); j++) {
      if (!/^\s*(```|~~~)/.test(lines[j])) continue;
      const fence = lines[j].trim().slice(0, 3), body = [];
      for (let k = j + 1; k < lines.length && !lines[k].trim().startsWith(fence); k++) body.push(lines[k]);
      const text = body.join('\n').trim();
      if (text) return { section: clean(h[2], 80), commands: text.split('\n').slice(0, 8).map(l => l.slice(0, 200)).join('\n') };
    }
  }
  return null;
}

// README prose only: link lists (integrations, community projects) and code are not what the tool says about itself
export function readmeText(markdown) {
  return String(markdown).replace(/```[\s\S]*?```/g, ' ').split('\n').filter(l => !/^\s*[-*+]\s*\[/.test(l))
    .join(' ').replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/<[^>]*>/g, ' ').replace(/[#*_`>|]/g, ' ').replace(/\s+/g, ' ').trim();
}

// ---- fetching ----

async function getText(url, { fetchImpl, accept, raw = false }) {
  const signal = AbortSignal.timeout(PAGE_MS);
  try {
    const { res, url: final } = await safeFetch(url, { fetchImpl, signal, accept });
    if (!res.ok) { try { res.body && res.body.cancel(); } catch { /* closed */ } return null; }
    const type = (res.headers.get('content-type') || '').toLowerCase();
    if (!raw && !/^(text\/html|application\/xhtml\+xml)\b/.test(type)) return null;
    const { bytes } = await readCapped(res, MAX_PAGE_BYTES);
    return { url: final, body: new TextDecoder().decode(bytes) };
  } catch { return null; }
}

// links on the tool's own site whose text or path says docs / privacy / terms
function ownLinks(html, base) {
  let host;
  try { host = new URL(base).hostname.replace(/^www\./, ''); } catch { return {}; }
  const found = {};
  for (const m of String(html).matchAll(/<a\b([^>]*)>([\s\S]{0,200}?)<\/a\s*>/gi)) {
    const href = /href\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(m[1]);
    if (!href) continue;
    let u;
    try { u = new URL(decodeEntities(href[1] ?? href[2]), base); } catch { continue; }
    if (u.protocol !== 'https:' || u.hostname.replace(/^www\./, '') !== host) continue;
    u.hash = ''; u.search = '';
    const label = clean(decodeEntities(m[2]), 40).toLowerCase();
    const path = u.pathname.toLowerCase();
    const kind = /^(docs|documentation|get started|getting started|quickstart|quick start|install|download)$/.test(label) || /^\/(docs?|documentation|get-started|quickstart)\/?$/.test(path) ? 'docs'
      : /^privacy( policy)?$/.test(label) || /^\/privacy(-policy)?\/?$/.test(path) ? 'privacy'
      : /^terms( of (service|use))?$/.test(label) || /^\/(terms|tos)(-of-service)?\/?$/.test(path) ? 'terms' : '';
    if (kind && !found[kind] && checkTarget(u.toString()).url) found[kind] = u.toString();
  }
  return found;
}

// ---- the draft ----

// link: https website or GitHub repository; maker: what the maker answered (free_kind, card_required, paid_level, license), optional.
// -> { link, pages: [{kind, url}], facts: [{ fact, value, status, evidence: [{quote, url}] }], flags: [string], install }
export async function draftCheck(link, { maker = {}, fetchImpl = fetch, ghToken = '' } = {}) {
  const t = checkTarget(link);
  if (t.error) throw new Error(t.error);
  const gh = githubRepo(t.url);
  if (gh && gh.error) throw new Error(gh.error);
  const pages = [];   // { kind, url, text (case kept), words (lower case), markdown? }
  const skipped = [];
  let site = '';   // the tool's own host, set by its first web page: a page that redirects to another site is not the tool's and is not read
  const hostOf = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };
  const same = (a, b) => a === b || a.endsWith(`.${b}`) || b.endsWith(`.${a}`);
  const add = (kind, got, markdown = false) => {
    if (got && !markdown) { site ||= hostOf(got.url); if (!same(hostOf(got.url), site)) { skipped.push(got.url); return; } }
    if (got && pages.length < MAX_PAGES) pages.push({ kind, url: got.url, markdown, text: markdown ? readmeText(got.body) : pageWords(got.body, 200000, true), html: markdown ? '' : got.body });
  };
  let repo = null, install = null, license = '';

  if (gh) {
    const api = await getText(`https://api.github.com/repos/${gh.owner}/${gh.repo}`, { fetchImpl, accept: 'application/vnd.github+json', raw: true });
    try { repo = api ? JSON.parse(api.body) : null; } catch { repo = null; }
    const readme = await getText(`https://api.github.com/repos/${gh.owner}/${gh.repo}/readme`, { fetchImpl, accept: 'application/vnd.github.raw', raw: true });
    add('README', readme && { url: `https://github.com/${gh.owner}/${gh.repo}#readme`, body: readme.body }, true);
    if (readme) install = installBlock(readme.body);
    license = repo && repo.license && repo.license.spdx_id && repo.license.spdx_id !== 'NOASSERTION' ? repo.license.spdx_id : '';
    const home = repo && typeof repo.homepage === 'string' && repo.homepage && checkTarget(repo.homepage).url;
    if (home) {
      const got = await getText(home, { fetchImpl, accept: ACCEPT_HTML });
      add('homepage', got);
      if (got) { const p = pricingLink(got.body, got.url); if (p) add('pricing', await getText(p, { fetchImpl, accept: ACCEPT_HTML })); }
    }
  } else {
    const got = await getText(t.url, { fetchImpl, accept: ACCEPT_HTML });
    add('homepage', got);
    if (got) {
      const p = pricingLink(got.body, got.url);
      if (p) add('pricing', await getText(p, { fetchImpl, accept: ACCEPT_HTML }));
      const own = ownLinks(got.body, got.url);
      const origin = new URL(got.url).origin;
      // a page the homepage does not link is tried once at its usual address (same site)
      if (!p) add('pricing', await getText(`${origin}/pricing`, { fetchImpl, accept: ACCEPT_HTML }));
      if (!own.privacy) own.privacy = `${origin}/privacy`;
      for (const k of ['docs', 'privacy', 'terms']) if (own[k]) add(k, await getText(own[k], { fetchImpl, accept: ACCEPT_HTML }));
    }
  }
  if (!pages.length) throw new Error('None of the tool\'s pages could be read (offline, blocked or not a web page).');

  const find = (patterns, max = 2) => pages.flatMap(p => quotes(p.text, patterns, max).map(quote => ({ quote, url: p.url }))).slice(0, max + 1);
  const facts = [];
  const fact = (name, value, evidence) => facts.push({ fact: name, value: evidence.length || value ? value : '', status: evidence.length ? 'found' : 'UNCONFIRMED', evidence });

  // free: the licence, or what the pages say about price
  const words = pages.filter(p => !p.markdown).map(p => p.text.toLowerCase()).join(' ');
  const price = pricingSignal(words);
  const priceVerdict = license ? 'free' : price.verdict;
  const priceEvidence = [
    ...(license ? [{ quote: `GitHub licence: ${license}`, url: `https://github.com/${gh.owner}/${gh.repo}` }] : []),
    ...find([...(price.evidence.length ? price.evidence.map(e => new RegExp(e.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i')) : [])], 2),
  ];
  fact('Free: what is free', { free: 'free (open source or a free plan)', free_and_paid: 'a free part and paid plans: the limits need reading', paid: 'looks paid: no free plan found', unclear: '' }[priceVerdict], priceEvidence);

  const cardNo = find(CARD_NO, 1), cardYes = find(CARD_YES, 1);
  fact('Card needed for the free part', cardYes.length ? 'yes' : cardNo.length ? 'no' : '', cardYes.length ? cardYes : cardNo);
  const dep = find(PAID_DEP, 2), local = find(LOCAL, 2);
  fact('Needs a paid service (or your own key)', dep.length ? 'maybe: the page mentions an API key, plan or subscription' : '', dep);
  fact('Runs locally or can be self-hosted', local.length ? 'mentioned' : '', local);
  const data = find(DATA, 3), limits = find(LIMITS, 3);
  const stays = data.some(d => DATA_STAYS.some(re => re.test(d.quote))), sent = data.some(d => DATA_SENT.some(re => re.test(d.quote)));
  fact('Free: limits', limits.length ? 'stated on the page: read the quotes' : '', limits);
  fact('Where data goes', stays && sent ? 'both stated: read the quotes' : stays ? 'the page says it stays on your device' : sent ? "the page says it is sent to the maker's or a provider's servers" : '', data);
  if (install) facts.push({ fact: 'Setup (verbatim from the docs)', value: install.commands, status: 'found', evidence: [{ quote: `README section "${install.section}"`, url: pages[0].url }] });
  else facts.push({ fact: 'Setup (verbatim from the docs)', value: '', status: 'UNCONFIRMED', evidence: [] });
  if (repo) {
    const months = repo.pushed_at ? Math.round((Date.now() - Date.parse(repo.pushed_at)) / (30 * 864e5)) : null;
    facts.push({ fact: 'Maintenance', value: `${repo.archived ? 'ARCHIVED, ' : ''}last push ${String(repo.pushed_at || '').slice(0, 10) || 'unknown'}${months !== null && months > 6 ? ` (${months} months ago: rule is the last 6)` : ''}`, status: 'found', evidence: [{ quote: 'GitHub repository data', url: `https://github.com/${gh.owner}/${gh.repo}` }] });
  }

  // what the maker said against what the pages say
  const flags = [];
  const say = (cond, msg) => { if (cond) flags.push(msg); };
  say(maker.card_required === 'no' && cardYes.length, `Maker says no card is needed, but a page says: ${cardYes[0] && cardYes[0].quote}`);
  say(maker.card_required === 'yes' && cardNo.length && !cardYes.length, `Maker says a card is needed, but a page says: ${cardNo[0] && cardNo[0].quote}`);
  say(maker.paid_level === 'none' && dep.length, `Maker says no paid service is needed, but a page says: ${dep[0] && dep[0].quote}`);
  say(maker.free_kind === 'free_plan' && priceVerdict === 'paid', 'Maker says it has a free plan, but the pages look paid: no free plan found');
  say(maker.free_kind === 'open_source' && !license && !words.includes('open source') && !words.includes('open-source') && !pages.some(p => /open[- ]source/i.test(p.text)), 'Maker says open source, but no licence or "open source" was found');
  say(maker.license && license && maker.license.toLowerCase() !== license.toLowerCase(), `Maker says licence ${maker.license}, GitHub says ${license}`);
  say(repo && repo.archived, 'The repository is archived');
  say(skipped.length, `A link on the site redirected to another site and was not read: ${skipped.slice(0, 3).join(', ')}`);
  const notes = !pages.some(p => p.kind === 'pricing') && !gh ? ['No pricing page was found on the site: read its pricing by hand'] : [];

  return { link: t.url, pages: pages.map(({ kind, url }) => ({ kind, url })), facts, flags, notes, checked: new Date().toISOString().slice(0, 10) };
}

// ---- the written draft (Markdown) ----

const cell = s => String(s || '').replace(/\|/g, '&#124;').replace(/\s+/g, ' ');
export function renderDraft(d) {
  const rows = d.facts.map(f => {
    const ev = f.evidence.map(e => `"${cell(e.quote)}" (${e.url})`).join('<br>') || 'nothing found on the pages read';
    const code = f.fact.startsWith('Setup') && f.value ? `<pre>${cell(f.value).slice(0, 300)}</pre>` : cell(f.value) || '-';
    return `| ${f.fact} | ${code} | ${f.status} | ${ev} |`;
  });
  return [
    `# Draft docs-check: ${d.link}`, '',
    `**DRAFT, ${d.checked}.** Read by keyword from the tool's own pages. Nothing here is checked or approved: verify every line against the official docs before the tool is listed. "found" means a quote on the page backs the line, not that the line is right; UNCONFIRMED means nothing was found.`, '',
    `Pages read: ${d.pages.map(p => `${p.kind} (${p.url})`).join(', ')}`, '',
    d.flags.length ? `## Check these first\n\n${d.flags.map(f => `- ${f}`).join('\n')}\n` : '## Nothing contradicts what the maker said\n',
    d.notes && d.notes.length ? `Notes: ${d.notes.join('; ')}\n` : '',
    '| Fact | Draft value | Status | Evidence (quote, source) |', '|---|---|---|---|', ...rows, '',
  ].join('\n');
}
