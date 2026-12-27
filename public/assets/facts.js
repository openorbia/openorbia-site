// "Free facts": what is free, the catch, and where your data goes.
// One module for both places that show them, so the labels, order and date format are the same everywhere: the
// server-rendered launch pages import it from lib/pages.js, and the Launch List loads it in the browser.

// "unknown" is for tools whose card requirement we could not confirm; it is shown as "Not confirmed"
export const CARD_REQUIRED = ['yes', 'no', 'unknown'];
const CARD_LABELS = { yes: 'Yes', no: 'No', unknown: 'Not confirmed' };
// "account": whether the free version needs an account, only when the tool's own docs say so (2026-12-27); no value = not confirmed,
// and then no row is shown
export const ACCOUNT = ['yes', 'no'];
const ACCOUNT_LABELS = { yes: 'Yes', no: 'No' };
export const DATA_LOCATIONS = ['Runs on your computer', 'Your server', 'Vendor cloud'];
export const SETUPS = ['Browser, ready to use', 'Desktop app', 'Install & self-host'];

// The longest "catch" line, in characters (one honest sentence, so it fits a card)
export const CATCH_MAX = 160;

// A data location is one of the three above, optionally followed by a short note in parentheses, e.g.
// "Runs on your computer (cloud AI only if you pick one)". Anything else is not a data location.
export const DATA_LOCATION_NOTE_MAX = 60;
export const isDataLocation = v => typeof v === 'string' && DATA_LOCATIONS.some(base =>
  v === base || (v.startsWith(base + ' (') && v.endsWith(')') && v.length - base.length - 3 >= 1 && v.length - base.length - 3 <= DATA_LOCATION_NOTE_MAX && !v.slice(base.length + 2, -1).includes('(')));
export const TESTED_BY = 'OpenOrbia';

const LABELS = { freeTier: 'Free tier', cardRequired: 'Card required', account: 'Account required', dataLocation: 'Your data', setup: 'Setup', catch: 'The catch' };
const ORDER = ['freeTier', 'cardRequired', 'account', 'dataLocation', 'setup', 'catch'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const text = v => (typeof v === 'string' ? v.trim() : '');

// The rows to show, in a fixed order. A missing or empty field simply has no row.
// -> [{ key, label, value }]
export function factRows(facts) {
  const f = facts && typeof facts === 'object' ? facts : {};
  const rows = [];
  for (const key of ORDER) {
    const raw = key === 'cardRequired' ? CARD_LABELS[f[key]] : key === 'account' ? ACCOUNT_LABELS[f[key]] : f[key];
    const value = text(raw);
    if (value) rows.push({ key, label: LABELS[key], value });
  }
  return rows;
}

// "2026-11-10" -> "Nov 10, 2026"; anything that is not a real date -> ''
export function formatChecked(date) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(date ?? ''));
  if (!m) return '';
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const real = new Date(Date.UTC(y, mo - 1, d));
  if (real.getUTCFullYear() !== y || real.getUTCMonth() !== mo - 1 || real.getUTCDate() !== d) return '';
  return `${MONTHS[mo - 1]} ${d}, ${y}`;
}

// Only an exact "OpenOrbia" with a real, hand-set testedOn date counts: it is a claim that we ran the tool ourselves, so nothing
// else switches the badge on
export const isTested = facts => !!facts && typeof facts === 'object' && facts.testedBy === TESTED_BY && formatChecked(facts.testedOn) !== '';

// ---- the tool cards (homepage featured tools and the Launch List) ----

export const HOW_WE_CHECK = '/how-we-check/';
const escHtml = s => String(s).replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));

// The three rows every card shows, the same on both pages: Free, Card (Yes / No / Not confirmed) and the Catch. A missing fact says
// "Not confirmed"; the catch is cut to one line on the card (all of it is on the tool page, and screen readers get all of it).
export function cardRows(facts) {
  const f = facts && typeof facts === 'object' ? facts : {};
  const or = v => text(v) || 'Not confirmed';
  return [['Free', or(f.freeTier)], ['Card', CARD_LABELS[f.cardRequired] || 'Not confirmed'], ['Catch', or(f.catch)]];
}

// The homepage's featured cards show five rows, so every card answers the same questions: Free, Card, Paid (the paid service the docs
// name, if any), Setup and the Catch. A missing fact says "Not confirmed". The Launch List keeps the three-row card.
export function cardRowsFull(facts) {
  const f = facts && typeof facts === 'object' ? facts : {};
  const or = v => text(v) || 'Not confirmed';
  return [['Free', or(f.freeTier)], ['Card', CARD_LABELS[f.cardRequired] || 'Not confirmed'], ['Paid', or(paidSummary(f))], ['Setup', or(f.setup)], ['Catch', or(f.catch)]];
}

// The rows, then the trust marks: "✓ Docs checked <date>" when the docs were checked, and "✓ Hands-on tested" only with testedBy
// and testedOn. Both link to /how-we-check/.
export function cardFactsHtml(facts, full = false) {
  const rows = (full ? cardRowsFull(facts) : cardRows(facts)).map(([k, v]) => `<div class="cf-${k.toLowerCase()}"><dt>${k}</dt><dd title="${escHtml(v)}">${escHtml(v)}</dd></div>`).join('');
  const checked = formatChecked(facts && facts.lastChecked);
  const marks = [
    checked ? `<a class="mark mark-docs" href="${HOW_WE_CHECK}"><span aria-hidden="true">✓</span> Docs checked ${checked}</a>` : '',
    isTested(facts) ? `<a class="mark mark-tested" href="${HOW_WE_CHECK}"><span aria-hidden="true">✓</span> Hands-on tested</a>` : '',
  ].join('');
  return `<dl class="cf">${rows}</dl>${marks ? `<p class="marks">${marks}</p>` : ''}`;
}

// ---- paid dependencies ("Free facts from docs"): what a tool needs that costs money, read from its official docs ----

export const PAID_LEVELS = ['none', 'optional', 'required'];
export const FACT_LEVELS = ['basic'];
export const FACT_LEVEL_LABELS = { basic: 'Basic' };
export const NEEDS_PAID_LABEL = 'Needs paid service';

// A tool whose core function does not work without paying for a service gets the "Needs paid service" label
// The green "Free" tag on cards: every tool that does not need a paid service to work (the rest carry NEEDS_PAID_LABEL). Paid
// upgrades are fine and go in the catch; tools whose free part runs out are on /free-to-try/ instead (lib/free-to-try.js).
export const FREE_LABEL = 'Free';
export const OPTIONAL_PAID_LABEL = 'Free, optional paid features';

// The three access levels, worked out from paidDeps.level in the tool's own facts (read from its official docs) and nothing else:
//   none     -> "free":     nothing in the docs needs paying for
//   optional -> "optional": free to use, with a paid add-on or a paid cloud part the docs say is optional
//   required -> "paid":     the core function needs a paid service (NEEDS_PAID_LABEL)
// A tool with no paidDeps has no level: nothing is assumed, and the label says "Not confirmed" where one is needed.
export const ACCESS_LEVELS = { none: 'free', optional: 'optional', required: 'paid' };
export const ACCESS_LABELS = { free: FREE_LABEL, optional: OPTIONAL_PAID_LABEL, paid: NEEDS_PAID_LABEL };
export const accessLevel = facts => {
  const p = facts && typeof facts === 'object' ? facts.paidDeps : null;
  return p && Object.hasOwn(ACCESS_LEVELS, p.level) ? ACCESS_LEVELS[p.level] : '';
};
export const accessLabel = facts => ACCESS_LABELS[accessLevel(facts)] || '';

// The tag on cards and pages. A listing with no paidDeps keeps the plain green "Free" tag it always had (every Launch Week launch is free
// by the program's rules), so this changes nothing for them. A "paid" tool gets its tag from the callers (NEEDS_PAID_LABEL), not here.
export const freeTag = facts => {
  const level = accessLevel(facts);
  if (level === 'paid') return '';
  if (level === 'optional') return `<span class="tg opt">${OPTIONAL_PAID_LABEL}</span>`;
  return `<span class="tg free">${FREE_LABEL}</span>`;
};
// ---- what the maker sells ("accessType"), read from the tool's official pricing page, README or docs ----
// Separate from paidDeps above: paidDeps is what the tool needs that costs money (often someone else's AI key); accessType is
// whether the same maker sells paid plans. Never inferred: when the official pages don't say clearly, it is "not-confirmed".
//   free          -> everything useful is free; the maker sells no paid tier
//   freemium      -> a usable free plan, plus paid tiers or a paid cloud from the same maker (not open source)
//   open-core     -> open source, with paid cloud, enterprise or Pro plans from the same maker
//   not-confirmed -> the official pages don't say clearly
// ---- one pricing status per tool (2026-12-02): what a visitor most needs to know, from accessType and paidDeps together ----
//   free          free to use: nothing from the maker costs money and no paid service is required
//   optional      free, with optional paid features: a free plan with paid tiers, or open source with paid plans
//   paid-service  free itself, but only works with a paid service (for example a paid AI plan)
//   unconfirmed   the official docs don't say clearly; never read as paid
// There is no "paid only": OpenOrbia doesn't list paid-only tools (its listing rule). A tool with no checked accessType falls back to
// paidDeps alone.
export const PRICING = { free: 'Free to use', optional: 'Free, optional paid features', 'paid-service': NEEDS_PAID_LABEL, unconfirmed: 'Pricing not confirmed' };
export function pricingStatus(facts) {
  const f = facts && typeof facts === 'object' ? facts : {};
  if (needsPaidService(f)) return 'paid-service';
  const at = f.accessType;
  if (at === 'not-confirmed') return 'unconfirmed';
  if (at === 'freemium' || at === 'open-core') return 'optional';
  return 'free';
}
// reuses the site's existing tag colours: free (green), opt (yellow), paid (orange)
const PRICING_CLASS = { free: 'free', optional: 'opt', 'paid-service': 'paid', unconfirmed: 'pr-unconfirmed' };
export const pricingTag = facts => { const s = pricingStatus(facts); return `<span class="tg ${PRICING_CLASS[s]}">${PRICING[s]}</span>`; };

export const ACCESS_TYPES = ['free', 'freemium', 'open-core', 'not-confirmed'];
export const ACCESS_TYPE_LABELS = { free: 'Free', freemium: 'Free plan + paid tiers', 'open-core': 'Open source + paid plans', 'not-confirmed': 'Not confirmed' };
export const accessType = facts => {
  const v = facts && typeof facts === 'object' ? facts.accessType : '';
  return ACCESS_TYPES.includes(v) ? v : '';
};
export const accessTypeLabel = facts => ACCESS_TYPE_LABELS[accessType(facts)] || '';
// The small "Plans" tag on /tools/ cards; nothing for a tool without a checked accessType
export const accessTypeTag = facts => {
  const v = accessType(facts);
  return v ? `<span class="tg at at-${v}" title="What the maker sells, from its official pricing page">Plans: ${ACCESS_TYPE_LABELS[v]}</span>` : '';
};

export const needsPaidService = facts => !!facts && typeof facts === 'object' && !!facts.paidDeps && facts.paidDeps.level === 'required';

// -> '' (nothing known) or "None", "Optional: Ollama (free) or your own OpenAI key", "Required: Paid Claude plan or API credits"
export function paidSummary(facts) {
  const p = facts && typeof facts === 'object' ? facts.paidDeps : null;
  if (!p || !PAID_LEVELS.includes(p.level)) return '';
  const what = text(p.what);
  if (p.level === 'none') return 'None';
  return `${p.level === 'required' ? 'Required' : 'Optional'}${what ? `: ${what}` : ''}`;
}
