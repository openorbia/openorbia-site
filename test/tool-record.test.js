// The check record on every tool page (lib/tool-record.js): status and dates from the Free facts, history from the Free AI Index
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toolRecord, toolHistory, recordSection, RECENT_DAYS } from '../lib/tool-record.js';
import { renderTool } from '../lib/tool-pages.js';
import { TOOLS } from '../public/assets/tools.js';

const NOW = Date.parse('2026-12-01T18:00:00Z');
const HIST = { entries: [
  { date: '2026-10-30', added: [{ slug: 'old', name: 'Old' }], removed: [], changed: [] },
  { date: '2026-11-20', added: [{ slug: 'new', name: 'New' }], removed: [], changed: [{ slug: 'old', name: 'Old', fields: [{ field: 'cardRequired', from: 'no', to: 'yes' }, { field: 'setup', from: 'A', to: 'B' }] }] },
] };
const tool = (slug, facts) => ({ slug, name: slug, facts: { cardRequired: 'no', lastChecked: '2026-11-14', ...facts } });

test('status: checked, card not confirmed, or re-check due once the 3 months are up; a fact we cannot confirm is never read as paid', () => {
  assert.deepEqual([toolRecord(tool('x'), NOW, HIST).status, toolRecord(tool('x'), NOW, HIST).nextReview], ['Checked against the official docs', '2027-02-14']);
  assert.equal(toolRecord(tool('x', { cardRequired: 'unknown' }), NOW, HIST).status, 'Checked; card requirement not confirmed');
  const late = toolRecord(tool('x', { lastChecked: '2026-08-01' }), NOW, HIST);
  assert.equal(late.status, 'Re-check due'); assert.equal(late.overdue, true);
  assert.equal(toolRecord(tool('x', { lastChecked: undefined }), NOW, HIST).status, 'Re-check due');
  for (const t of TOOLS) assert.ok(!/paid/i.test(toolRecord(t, NOW).status), t.slug);
});

test('history: newest first, from the first version on, each changed fact from -> to', () => {
  assert.deepEqual(toolHistory('old', HIST).map(h => h.text), [
    'Card required changed from “no” to “yes”', 'Setup changed from “A” to “B”', 'Listed when this record starts']);
  assert.deepEqual(toolHistory('new', HIST).map(h => [h.date, h.text]), [['2026-11-20', 'Added to the list']]);
  assert.deepEqual(toolHistory('nobody', HIST), []);
});

test(`a change to what a tool costs within ${RECENT_DAYS} days is flagged; other changes and older ones are not`, () => {
  assert.match(toolRecord(tool('old'), NOW, HIST).recentChange.text, /^Card required changed/);
  assert.equal(toolRecord(tool('old'), Date.parse('2027-01-30T12:00:00Z'), HIST).recentChange, null);
  const setupOnly = { entries: [{ date: '2026-11-25', added: [], removed: [], changed: [{ slug: 'x', fields: [{ field: 'setup', from: 'A', to: 'B' }] }] }] };
  assert.equal(toolRecord(tool('x'), NOW, setupOnly).recentChange, null);
});

test('every tool page has one check record, escaped, linking the Free AI Index change log, with the real history', () => {
  for (const t of TOOLS) {
    const html = renderTool(t);
    assert.equal(html.split('aria-labelledby="rec-h"').length - 1, 1, t.slug);
    assert.ok(html.includes('<a href="/free-ai-index/changes/">Free AI Index change log</a>'), t.slug);
    assert.ok(!/tested/i.test(recordSection(t)), 'a docs check is never called testing');
  }
  const evil = recordSection(tool('e'), NOW, { entries: [{ date: '2026-11-20', added: [], removed: [], changed: [{ slug: 'e', fields: [{ field: 'catch', from: '<script>', to: 'x' }] }] }] });
  assert.ok(!evil.includes('<script>') && evil.includes('&lt;script&gt;'));
});

// Added 2026-12-01: free-plan change alerts, one Atom feed per tool at /feeds/changes-<slug>.xml, linked from every check record
test('every tool has a change-alerts feed: valid Atom, one entry per change with its own id, linked from its check record', async () => {
  const { changesFeed, changesResponse } = await import('../lib/change-feed.js');
  const feed = changesFeed(tool('old'), toolHistory('old', HIST));
  assert.ok(feed.startsWith('<?xml version="1.0" encoding="utf-8"?>\n<feed xmlns="http://www.w3.org/2005/Atom">'));
  const ids = [...feed.matchAll(/<entry>[\s\S]*?<id>([^<]+)<\/id>/g)].map(m => m[1]);
  assert.equal(ids.length, 3); assert.equal(new Set(ids).size, 3, 'each change its own id');
  assert.ok(feed.includes('<title>old: Card required changed from “no” to “yes”</title>'));
  const res = changesResponse('changes-ollama.xml');
  assert.equal(res.status, 200); assert.match(res.headers.get('content-type'), /application\/atom\+xml/);
  assert.equal(changesResponse('changes-no-such-tool.xml').status, 404);
  assert.equal(changesResponse('tools.xml'), null, 'other feeds are left to lib/feeds.js');
  for (const t of TOOLS) assert.ok(renderTool(t).includes(`<a href="/feeds/changes-${t.slug}.xml">Get alerts when this tool's listing changes</a>`), t.slug);
});

test('one site-wide change feed: valid Atom, newest first, unique ids, capped at 100, served at /feeds/changes.xml', async () => {
  const { allChangesFeed, changesResponse } = await import('../lib/change-feed.js');
  const feed = allChangesFeed([tool('old'), tool('new')], slug => (slug === 'old' ? toolHistory('old', HIST) : []));
  assert.ok(feed.startsWith('<?xml version="1.0" encoding="utf-8"?>\n<feed xmlns="http://www.w3.org/2005/Atom">'));
  const ids = [...feed.matchAll(/<entry>[\s\S]*?<id>([^<]+)<\/id>/g)].map(m => m[1]);
  assert.ok(ids.length > 0);
  assert.equal(new Set(ids).size, ids.length, 'each change its own id');
  const dates = [...feed.matchAll(/<entry>[\s\S]*?<updated>([^<]+)<\/updated>/g)].map(m => m[1]);
  assert.deepEqual(dates, [...dates].sort().reverse(), 'newest first');
  const many = allChangesFeed(TOOLS, () => Array.from({ length: 3 }, (_, n) => ({ date: '2026-12-0' + (n + 1), field: 'f' + n, text: 'changed' })));
  assert.equal([...many.matchAll(/<entry>/g)].length, 100);
  const res = changesResponse('changes.xml');
  assert.equal(res.status, 200); assert.match(res.headers.get('content-type'), /application\/atom\+xml/);
});
