// The facts each comparison column shows, in one fixed order. One module for both places that use it: the /compare/<a>-vs-<b>/ pages
// (lib/compare.js, on the server) and the pick-your-own table on /compare/ (compare-picker.js, in the browser). Each value is exactly
// what the tool page shows; a missing one says "Not confirmed".
import { factRows, paidSummary, accessLabel, accessTypeLabel } from './facts.js?v=893d940c6e';

export const NOT_CONFIRMED = 'Not confirmed';

export function compareRows(tool) {
  const f = tool.facts, shown = Object.fromEntries(factRows(f).map(r => [r.key, r.value]));
  return [
    ['Access', accessLabel(f)],
    ['Plans', accessTypeLabel(f)],
    ['Free tier', shown.freeTier],
    ['Card required', shown.cardRequired],
    ['Account needed', f.account === 'no' ? 'No account needed' : f.account === 'yes' ? 'Yes, an account' : null],
    ['Your data', shown.dataLocation],
    ['Setup', shown.setup],
    ['Paid service', paidSummary(f)],
    ['License', tool.license],
    ['Local AI', tool.localAI ? 'Works with local AI' : 'Not listed'],
    ['The catch', shown.catch],
  ].map(([label, value]) => [label, value || NOT_CONFIRMED]);
}
