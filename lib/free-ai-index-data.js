// The counts and the version diff behind the Free AI Index, shared by scripts/build-index.mjs (which runs them on every past version
// of the Launch List) and lib/free-ai-index.js (which runs them on today's). Plain functions of a TOOLS array: no imports, so they
// work on any version of the data.

export const RECHECK_DAYS = 92; // "at least every 3 months" (RECHECK_POLICY in lib/how-we-check.js)

// The Free facts a version can change, with the words the Index uses for them
export const TRACKED = {
  freeTier: 'Free tier',
  cardRequired: 'Card required',
  paidDeps: 'Paid service needed',
  license: 'License',
  setup: 'Setup',
  dataLocation: 'Your data',
  catch: 'The catch',
};

export const trackedValue = (t, key) => value(t, key);
const value = (t, key) => {
  if (key === 'license') return t.license || null;
  const f = t.facts || {};
  if (key === 'paidDeps') return f.paidDeps?.level || null;
  if (key === 'cardRequired') return ['yes', 'no'].includes(f.cardRequired) ? f.cardRequired : 'not confirmed';
  return f[key] || null;
};

const ISO = /^\d{4}-\d{2}-\d{2}$/;

// The numbers the Index shows for one version, as of `at` (ms) for the re-check window
export function indexCounts(tools, at) {
  const c = { tools: tools.length, audiences: { biz: 0, job: 0, sec: 0 }, card: { no: 0, yes: 0, notConfirmed: 0 }, paidService: { none: 0, optional: 0, required: 0, notStated: 0 }, localAI: 0, openSource: 0, checkedWithin3Months: 0 };
  for (const t of tools) {
    if (Object.hasOwn(c.audiences, t.category)) c.audiences[t.category]++;
    const card = value(t, 'cardRequired');
    c.card[card === 'not confirmed' ? 'notConfirmed' : card]++;
    const paid = value(t, 'paidDeps');
    c.paidService[Object.hasOwn(c.paidService, paid) ? paid : 'notStated']++;
    if (t.localAI) c.localAI++;
    if (t.badge === 'os') c.openSource++;
    const checked = t.facts?.lastChecked;
    if (ISO.test(checked || '') && at - Date.parse(`${checked}T12:00:00Z`) <= RECHECK_DAYS * 864e5) c.checkedWithin3Months++;
  }
  return c;
}

// What changed between two versions (prev null: the first version, where every tool counts as added)
export function diffVersions(prev, next) {
  const before = new Map((prev || []).map(t => [t.slug, t]));
  const after = new Map(next.map(t => [t.slug, t]));
  const added = next.filter(t => !before.has(t.slug)).map(t => ({ slug: t.slug, name: t.name }));
  const removed = (prev || []).filter(t => !after.has(t.slug)).map(t => ({ slug: t.slug, name: t.name }));
  const changed = [];
  let rechecked = 0;
  if (prev) for (const t of next) {
    const old = before.get(t.slug);
    if (!old) continue;
    const fields = Object.keys(TRACKED).filter(k => value(old, k) !== value(t, k)).map(k => ({ field: k, from: value(old, k), to: value(t, k) }));
    if (fields.length) changed.push({ slug: t.slug, name: t.name, fields });
    if ((t.facts?.lastChecked || '') > (old.facts?.lastChecked || '')) rechecked++;
  }
  return { added, removed, changed, rechecked };
}

// A short fingerprint of tools.js, ignoring the asset version stamp (npm run stamp) and line endings, so the test can tell when
// data/free-ai-index.json was built from an older version of the data
export function toolsSourceHash(source) {
  const s = String(source).replace(/\r\n/g, '\n').replace(/\?v=[0-9a-z]+/g, '');
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, '0');
}
