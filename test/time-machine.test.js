// AI Time Machine (lib/time-machine.js): past facts are today's facts with later changes undone, and nothing is guessed
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TOOLS } from '../public/assets/tools.js';
import { trackedValue, TRACKED } from '../lib/free-ai-index-data.js';
import { versions, versionOn, factsOn, listOn, listedOn, toolTimeline, renderTimeMachine, renderToolTimeline, timeMachineResponse, toolTimelineResponse, firstDate } from '../lib/time-machine.js';
import HISTORY from '../data/free-ai-index.json' with { type: 'json' };

test('each version\'s tool count matches the record: tools still listed plus tools removed later', () => {
  for (const d of versions()) { const l = listOn(d); assert.equal(l.live.length + l.leftLater.length, l.version.counts.tools, d); }
});

test('on the latest version a tool\'s facts are today\'s; replaying the changes forward from any version gets back to today', () => {
  const last = versions().at(-1);
  for (const t of TOOLS) {
    const now = factsOn(t, last);
    if (!now.listed) continue;
    for (const f of Object.keys(TRACKED)) assert.equal(now.facts[f], trackedValue(t, f), `${t.slug} ${f}`);
  }
  for (const e of HISTORY.entries) for (const c of e.changed) {
    const t = TOOLS.find(x => x.slug === c.slug); if (!t) continue;
    const before = versions()[versions().indexOf(e.date) - 1];
    const was = factsOn(t, before), after = factsOn(t, e.date);
    for (const f of c.fields) { if (was.listed) assert.equal(was.facts[f.field], f.from); assert.equal(after.facts[f.field], f.to); }
  }
});

test('before a tool joined it is "not listed yet"; before the record starts there is no version', () => {
  const t = TOOLS.find(x => listedOn(x.slug) && listedOn(x.slug) > firstDate());
  assert.equal(factsOn(t, firstDate()).listed, false);
  assert.equal(versionOn('2020-01-01'), null);
  assert.ok(toolTimeline(t)[0].joined);
});

test('pages and routes', () => {
  assert.ok(renderTimeMachine(firstDate()).includes('<option value="' + firstDate() + '" selected>'));
  const r = timeMachineResponse({ request: new Request('https://www.openorbia.com/time-machine/?date=1999-01-01') });
  assert.equal(r.status, 200);
  assert.ok(renderToolTimeline(TOOLS[0]).includes('through time'));
  assert.equal(toolTimelineResponse({ params: { slug: 'nope-nope' } }).status, 404);
  assert.ok(renderTimeMachine(versions().at(-1)).includes("We don't track exact prices, usage limits or privacy policies") || renderTimeMachine(versions().at(-1)).includes('We don&#39;t track exact prices'));
});
