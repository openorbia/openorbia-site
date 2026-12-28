// One set of definitions for the list's headline numbers (founder's request, 2026-12-26, after an outside review found "322 run free
// with no paid service at all" next to a Free AI Index saying 210 of those offer an optional paid service). Every public page, the
// API description, llms.txt and the research use these counts and these words, so two pages never describe one number differently.
//
//   listed          every tool on the list
//   runsFree        no paid service REQUIRED (paidDeps.level is not 'required'): may still offer an optional paid service or key
//   noPaidAtAll     paidDeps.level 'none': no paid service in the picture at all
//   paidOptional    paidDeps.level 'optional': free to use, with a paid service as one choice
//   paidRequired    needs a paid service or paid API key to be useful
//   noCard / cardRequired / cardUnconfirmed   what the official docs say about a payment card for the free part
//   localAI         can run on your own computer;  openSource   an open-source license
//
// Each number comes with the Free AI Index version it matches (DATA_VERSION): the date of the list the counts describe.

import { TOOLS } from '../public/assets/tools.js';
import { needsPaidService } from '../public/assets/facts.js';
import HISTORY from '../data/free-ai-index.json' with { type: 'json' };

export const DATA_VERSION = HISTORY.entries[HISTORY.entries.length - 1].date;

export const METRIC_LABELS = {
  listed: 'free AI tools listed',
  runsFree: 'run free, no paid service required',
  noPaidAtAll: 'need no paid service at all',
  paidOptional: 'offer a paid service only as an option',
  paidRequired: 'need a paid service or paid API key',
  noCard: 'need no payment card',
  localAI: 'can run on your own computer',
  openSource: 'are open source',
};

export function listMetrics(tools = TOOLS) {
  const level = t => t.facts?.paidDeps?.level || 'none';
  const card = t => t.facts?.cardRequired;
  return {
    listed: tools.length,
    runsFree: tools.filter(t => !needsPaidService(t.facts)).length,
    noPaidAtAll: tools.filter(t => level(t) === 'none').length,
    paidOptional: tools.filter(t => level(t) === 'optional').length,
    paidRequired: tools.filter(t => needsPaidService(t.facts)).length,
    noCard: tools.filter(t => card(t) === 'no').length,
    cardRequired: tools.filter(t => card(t) === 'yes').length,
    cardUnconfirmed: tools.filter(t => !['yes', 'no'].includes(card(t))).length,
    localAI: tools.filter(t => t.localAI).length,
    openSource: tools.filter(t => t.badge === 'os').length,
  };
}

// The sentence used wherever the run-free number needs explaining
export const runsFreeSentence = (m = listMetrics()) => `${m.runsFree} ${METRIC_LABELS.runsFree}: ${m.noPaidAtAll} ${METRIC_LABELS.noPaidAtAll}, and ${m.paidOptional} ${METRIC_LABELS.paidOptional}`;
