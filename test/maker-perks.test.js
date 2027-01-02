// Ready makers pick first, maker referrals, launch buddies and the share kit at booking (2026-12-30)
import test from 'node:test';
import assert from 'node:assert/strict';
import { weekSlots, openSlot, readyOnly, SLOTS_PER_WEEK, READY_RESERVED } from '../lib/slots.js';
import { checkSubmission, withFacts, submitReceipt, bookingPost, saveSubmission } from '../lib/forms.js';
import { renderKit, weekNeighbours } from '../lib/launch-kit.js';
import { renderSubmit } from '../lib/form-pages.js';

const NOW = Date.parse('2027-01-05T12:00:00Z');
const first = weekSlots({ now: NOW, booked: {}, lineup: {} })[0].date;
const late = weekSlots({ now: NOW, booked: {}, lineup: {} })[10].date;   // no launches in data/launches.json yet

test('the last slots of a week are kept for ready launches', () => {
  const almost = weekSlots({ now: NOW, booked: { [first]: SLOTS_PER_WEEK - READY_RESERVED }, lineup: {} })[0];
  assert.equal(almost.left, READY_RESERVED);
  assert.equal(almost.openLeft, 0);
  assert.ok(readyOnly(almost));
  assert.equal(openSlot([almost], first), null);
  assert.equal(openSlot([almost], first, true), almost);
  const open = weekSlots({ now: NOW, booked: {}, lineup: {} })[0];
  assert.equal(open.openLeft, SLOTS_PER_WEEK - READY_RESERVED);
  assert.equal(openSlot([open], first), open);
  const full = weekSlots({ now: NOW, booked: { [first]: SLOTS_PER_WEEK }, lineup: {} })[0];
  assert.equal(openSlot([full], first, true), null);
});

test('a week with only reserved slots says so on the submit page', () => {
  const slots = weekSlots({ now: NOW, booked: { [first]: SLOTS_PER_WEEK - 2 }, lineup: {} });
  const html = renderSubmit({ siteKey: 'k', slots });
  assert.ok(html.includes('Ready launches only'));
  assert.ok(html.includes(`the last ${READY_RESERVED} slots of each week`));
  assert.ok(html.includes('name="referred_by"'));
});

test('booking a reserved slot needs the assets link, with a clear message', async () => {
  const db = {
    prepare: sql => ({
      bind: () => ({
        all: async () => ({ results: /FROM submissions WHERE week_date/.test(sql) ? Array.from({ length: SLOTS_PER_WEEK - 1 }, (_, i) => ({ week_date: late, url: `https://t${i}.dev`, tool_name: `T${i}` })) : [] }),
        run: async () => ({}),
      }),
    }),
  };
  const base = { tool_name: 'X', url: 'https://x.dev', maker_name: 'A', email: 'a@x.dev', free_kind: 'open_source', card_required: 'no', paid_level: 'none', week_date: late };
  const no = await saveSubmission(db, base, NOW);
  assert.equal(no.field, 'week_date');
  assert.match(no.error, /ready launches/);
  const yes = await saveSubmission(db, { ...base, assets_link: 'https://drive.example/folder' }, NOW);
  assert.equal(yes.week, late);
  assert.ok(yes.token);
});

test('a referral is checked, limited and kept with what is free', () => {
  const base = { tool_name: 'X', url: 'https://x.dev', maker_name: 'A', email: 'a@x.dev', free_kind: 'open_source', card_required: 'no', paid_level: 'none' };
  assert.equal(checkSubmission({ ...base, referred_by: ' ThumbGate ' }).value.referred_by, 'ThumbGate');
  assert.equal(checkSubmission({ ...base, referred_by: 'x'.repeat(81) }).error, 'referred_by');
  assert.match(withFacts({ free_tier: 'MIT', referred_by: 'ThumbGate' }).free_tier, /Referred by: ThumbGate/);
});

test('the booking receipt carries a share post that never asks for votes', () => {
  const r = submitReceipt({ v: { tool_name: 'Acme' }, saved: { week: first, token: 't' }, now: NOW, slots: [] });
  assert.ok(r.share.startsWith('Acme launches on OpenOrbia in Launch Week'));
  assert.ok(r.share.includes('https://www.openorbia.com/launches/'));
  assert.ok(!/vote|upvote/i.test(bookingPost('A', 7, 'Monday, January 4')));
  assert.equal(submitReceipt({ v: { tool_name: 'Acme' }, saved: {}, now: NOW }).share, '');
});

test('the maker kit lists the week neighbours once the lineup is announced, never asking for votes', () => {
  const me = { slug: 'me', name: 'Me', tagline: 't', launch_date: '2030-01-07', launch_week: 9, category: 'dev', maker_name: 'M' };
  const others = [me, { slug: 'b', name: 'Bee', tagline: 'Bee tool', launch_date: '2030-01-07' }, { slug: 'c', name: 'Sea', tagline: 's', launch_date: '2030-01-14' }];
  assert.deepEqual(weekNeighbours(me, others).map(l => l.slug), ['b']);
  const after = renderKit({ launch: me, now: Date.parse('2030-01-06T12:00:00Z'), neighbours: weekNeighbours(me, others) });
  assert.ok(after.includes('href="/launch/b/">Bee</a>'));
  assert.ok(after.includes('Did another maker send you?'));
  const before = renderKit({ launch: me, now: Date.parse('2029-12-01T12:00:00Z'), neighbours: weekNeighbours(me, others) });
  assert.ok(!before.includes('href="/launch/b/"'));
  const sec = after.match(/kit-buddies-h[\s\S]*?<\/section>/)[0];
  assert.ok(!/upvote|vote for/i.test(sec.replace(/don’t trade votes/, '')));
});
