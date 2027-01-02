// Launch slots (lib/slots.js): a maker picks a Launch Week with room, follows it on a private status page (lib/submit-status.js), and
// the founder moves it in the admin Submissions view (lib/admin-api.js). 12 slots a week (25 until 2026-12-31), badge makers first (the founder, 2026-12-25).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createDb } from './helpers/d1.js';
import { weekSlots, weekNumber, weekRange, lineupCounts, bookedCounts, openSlot, SLOTS_PER_WEEK, STATUSES, TIMELINE } from '../lib/slots.js';
import { saveSubmission, checkSubmission, newStatusToken, submitMessage } from '../lib/forms.js';
import { renderStatus, statusResponse, statusUrl, TOKEN_RE } from '../lib/submit-status.js';
import { renderSubmit } from '../lib/form-pages.js';
import { handleAdmin } from '../lib/admin-api.js';
import { confirmationEmail } from '../lib/email.js';

const NOW = Date.parse('2026-12-25T12:00:00Z');
const tool = (over = {}) => ({
  tool_name: 'Tool', url: 'https://example.com', maker_name: 'Maker', email: 'm@example.com', category: '', license: '', free_tier: '',
  card_required: 'no', setup: '', paid_level: 'none', paid_deps: '', assets_link: '', free_kind: 'open_source', description: '', image_url: '',
  week_date: '2027-03-01', badge_url: '', ...over,
});

test('week numbers and labels follow Launch Week 1 (Nov 23, 2026)', () => {
  assert.equal(weekNumber('2026-11-23'), 1);
  assert.equal(weekNumber('2027-02-15'), 13);
  assert.equal(weekNumber('nope'), 0);
  assert.equal(weekRange('2027-01-18'), 'Jan 18 – 24');
  assert.equal(weekRange('2027-01-25'), 'Jan 25 – 31');
  assert.equal(weekRange('2027-02-22'), 'Feb 22 – 28');
  assert.equal(weekRange('2027-03-29'), 'Mar 29 – Apr 4');
});

test('each week has 12 slots, minus the lineup in data/launches.json and the bookings still in play', () => {
  assert.equal(SLOTS_PER_WEEK, 12);
  const slots = weekSlots({ now: NOW, lineup: { '2027-01-18': 18, '2027-01-11': 30 }, booked: { '2027-01-18': 7, '2027-01-25': 3 } });
  assert.equal(slots.length, 12);
  assert.ok(slots.every((s, i) => i === 0 || Date.parse(s.date) - Date.parse(slots[i - 1].date) === 7 * 86400000), 'Mondays in a row');
  const by = Object.fromEntries(slots.map(s => [s.date, s]));
  assert.equal(by['2027-01-11'].left, 0); assert.ok(by['2027-01-11'].full);
  assert.equal(by['2027-01-18'].left, 0); assert.ok(by['2027-01-18'].full);
  assert.equal(by['2027-01-25'].left, 9);
  assert.equal(openSlot(slots, '2027-01-18'), null);
  assert.equal(openSlot(slots, '2027-01-25').week, 10);
  // the first week offered is the next one whose asset deadline has not passed
  assert.ok(Date.parse(slots[0].date) > NOW);
  assert.ok(Object.values(lineupCounts()).every(n => Number.isInteger(n) && n > 0));
});

test('declined and launched submissions free their slot; the rest hold it', async () => {
  const db = createDb();
  for (const status of ['new', 'checking', 'needs_changes', 'confirmed', 'declined', 'launched']) {
    await db.prepare("INSERT INTO submissions (tool_name, url, maker_name, email, category, license, free_tier, card_required, setup, paid_level, status, week_date) VALUES ('t', 'https://x.com', 'm', 'm@x.com', '', '', '', 'no', '', 'none', ?, '2027-02-15')").bind(status).run();
  }
  assert.deepEqual(await bookedCounts(db), { '2027-02-15': 4 });
  assert.deepEqual(await bookedCounts(null), {});
});

test('a maker books a week with room, gets a private status link, and a full week is refused without saving', async () => {
  const db = createDb();
  const checked = checkSubmission({ ...tool(), week_date: '2027-02-15', badge_url: 'https://github.com/me/tool' });
  assert.ok(checked.value, JSON.stringify(checked));
  const saved = await saveSubmission(db, checked.value, NOW);
  assert.equal(saved.week, '2027-02-15');
  assert.match(saved.token, TOKEN_RE);
  const row = { ...(await db.prepare('SELECT week_date, status_token, badge_url, status FROM submissions').first()) };
  assert.deepEqual(row, { week_date: '2027-02-15', status_token: saved.token, badge_url: 'https://github.com/me/tool', status: 'new' });
  assert.match(submitMessage(NOW, saved), /Launch Week 13/);

  // fill week 13 to 12 and try again
  const inLineup = lineupCounts()['2027-02-15'] || 0;   // maker launches already in data/launches.json hold slots too
  for (let i = 1 + inLineup; i < SLOTS_PER_WEEK; i++) await saveSubmission(db, tool({ week_date: '2027-02-15', assets_link: 'https://drive.example/f' }), NOW);   // ready launches can take the last 5 too
  const full = await saveSubmission(db, tool({ week_date: '2027-02-15' }), NOW);
  assert.equal(full.field, 'week_date');
  assert.match(full.error, /full/);
  assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM submissions').first()).n, SLOTS_PER_WEEK - inLineup);

  // a week in the past, or not a Monday on the list, is refused too
  assert.ok((await saveSubmission(db, tool({ week_date: '2026-12-07' }), NOW)).error);
  assert.ok(checkSubmission({ ...tool(), week_date: 'soon' }).error);
  assert.ok(checkSubmission({ ...tool(), badge_url: 'http://plain.example' }).error);
  // no week picked is refused while any week has room (the founder, 2026-12-29: no "let OpenOrbia pick")
  const none = await saveSubmission(db, tool({ week_date: '' }), NOW);
  assert.deepEqual([none.field, none.code], ['week_date', 'week_required']);
  // only when every listed week is full does a tool join the queue without one
  const allFull = Object.fromEntries(weekSlots({ now: NOW, booked: {} }).map(w => [w.date, SLOTS_PER_WEEK]));
  const queued = createDb();
  for (const [date, n] of Object.entries(allFull)) for (let i = 0; i < n; i++) await saveSubmission(queued, tool({ week_date: date, assets_link: 'https://drive.example/f' }), NOW);
  assert.equal((await saveSubmission(queued, tool({ week_date: '' }), NOW)).week, '');
});

test('status tokens are random and url-safe; the email carries the link', () => {
  const a = newStatusToken(), b = newStatusToken();
  assert.notEqual(a, b);
  assert.match(a, TOKEN_RE);
  assert.equal(statusUrl(a), `https://www.openorbia.com/submit/status/?t=${a}`);
  const mail = confirmationEmail('submit', 'Tool', statusUrl(a));
  assert.ok(mail.text.includes(statusUrl(a)));
  assert.ok(!confirmationEmail('submit', 'Tool').text.includes('status page'));
});

test('the status page shows the tool, week, step and note, never the maker, and is noindex and uncached', async () => {
  const db = createDb();
  const { token } = await saveSubmission(db, tool({ tool_name: 'Rocket <b>', week_date: '2027-02-15', maker_name: 'Secret Name', email: 'hidden@example.com' }), NOW);
  await db.prepare("UPDATE submissions SET status = 'checking', review_note = 'Please link your pricing page.'").run();
  const res = await statusResponse({ request: new Request(statusUrl(token)), env: { DB: db } });
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('cache-control'), 'no-store');
  const html = await res.text();
  assert.ok(html.includes('Rocket &lt;b&gt;'));
  assert.match(html, /<li class="ck-now" aria-current="step"><i aria-hidden="true">•<\/i><div><b>Facts checked<\/b>/);
  assert.ok(html.includes('Week 13, Feb 15 – 21 is held for you'));
  assert.ok(html.includes('Please link your pricing page.'));
  assert.ok(html.includes('<meta name="robots" content="noindex">'));
  assert.ok(!html.includes('Secret Name') && !html.includes('hidden@example.com'));

  for (const t of ['', 'short', `${token}x`.replace(/.$/, '!'), 'A'.repeat(24)]) {
    const r = await statusResponse({ request: new Request(`https://www.openorbia.com/submit/status/?t=${encodeURIComponent(t)}`), env: { DB: db } });
    assert.equal(r.status, 404, t);
  }
  assert.ok(TIMELINE.every(k => STATUSES[k]));
  assert.match(renderStatus({ tool_name: 'X', status: 'declined', review_note: '' }), /Not listed/);
});

test('/submit/ offers the weeks with room, full weeks greyed out, and the badge field for a faster review', () => {
  const slots = weekSlots({ now: NOW, lineup: { '2027-01-18': 25 }, booked: {} });
  const html = renderSubmit({ siteKey: 'k', slots });
  assert.ok(!html.includes('slot-wk">Auto<') && !html.includes('value="" checked'), 'no "let OpenOrbia pick" choice: a maker picks a week');
  const first = slots.find(s => !s.full);
  assert.ok(html.includes(`value="${first.date}" required aria-describedby="week_date-hint">`), 'the first open week carries required');
  assert.equal(html.split(' required aria-describedby="week_date-hint"').length - 1, 1, 'only once');
  assert.ok(html.includes('<label class="slot full"><input class="slot-in" type="radio" name="week_date" value="2027-01-18" disabled><span class="slot-wk">Week 9</span><span class="slot-dt">Jan 18 – 24</span><span class="slot-bar f10"'));
  assert.ok(html.includes('value="2027-02-15"><span class="slot-wk">Week 13</span><span class="slot-dt">Feb 15 – 21</span><span class="slot-bar f0" aria-hidden="true"><i></i></span><span class="slot-left">12 of 12 left</span>'));
  const hot = renderSubmit({ siteKey: 'k', slots: weekSlots({ now: NOW, lineup: { '2027-01-25': 6 }, booked: {} }) });
  assert.ok(hot.includes('<label class="slot hot">') && hot.includes('<span class="slot-tag">Almost full</span>'), 'three or fewer open slots left is marked');
  const ready = renderSubmit({ siteKey: 'k', slots: weekSlots({ now: NOW, lineup: { '2027-01-25': 10 }, booked: {} }) });
  assert.ok(ready.includes('<label class="slot ready">') && ready.includes('<span class="slot-tag">Ready launches only</span>'), 'only reserved slots left is marked');
  assert.ok(!/style="/.test(html.slice(html.indexOf('class="slots"'), html.indexOf('</fieldset>', html.indexOf('class="slots"')))), 'no inline styles');
  assert.ok(html.includes('id="badge_url"'));
  assert.ok(!renderSubmit({ siteKey: 'k' }).includes('name="week_date"'), 'no picker without slots');
});

test('admin: the queue puts badge makers first, a move into a full week is refused, and every change is audited', async () => {
  const db = createDb();
  const env = { DB: db, ADMIN_EMAILS: 'admin@example.com', ADMIN_DEV_EMAIL: 'admin@example.com', VOTE_SECRET: 'test-secret-0123456789abcdef' };
  await saveSubmission(db, tool({ tool_name: 'Plain' }), NOW);
  await saveSubmission(db, tool({ tool_name: 'Badged', badge_url: 'https://github.com/me/x' }), NOW);
  const call = (path, body) => handleAdmin({
    request: new Request(`http://localhost:8788/api/admin/${path}`, body ? { method: 'POST', headers: { 'content-type': 'application/json', origin: 'http://localhost:8788' }, body: JSON.stringify(body) } : {}),
    env, now: NOW,
  });
  const list = await (await call('submissions')).json();
  assert.deepEqual(list.submissions.map(s => s.tool_name), ['Badged', 'Plain']);
  assert.equal(list.weeks.length, 12);

  const id = list.submissions.find(s => s.tool_name === 'Plain').id;
  const ok = await call('submissions/update', { id, status: 'confirmed', week_date: '2027-02-15', note: 'All facts check out.' });
  assert.equal(ok.status, 200);
  assert.deepEqual({ ...(await db.prepare('SELECT status, week_date, review_note FROM submissions WHERE id = ?').bind(id).first()) }, { status: 'confirmed', week_date: '2027-02-15', review_note: 'All facts check out.' });
  assert.equal((await db.prepare("SELECT COUNT(*) AS n FROM admin_audit_log WHERE action = 'submission.update'").first()).n, 1);

  for (let i = 1; i < SLOTS_PER_WEEK; i++) await saveSubmission(db, tool({ week_date: '2027-02-22', assets_link: 'https://drive.example/f' }), NOW);
  assert.equal((await call('submissions/update', { id, week_date: '2027-02-22' })).status, 200, 'one slot left');
  const other = list.submissions.find(s => s.tool_name === 'Badged').id;
  assert.equal((await call('submissions/update', { id: other, week_date: '2027-02-22' })).status, 409);
  assert.equal((await call('submissions/update', { id, status: 'launched-ish' })).status, 400);
  assert.equal((await call('submissions/update', { id, note: 'x'.repeat(501) })).status, 400);
});

test('"Why did you build it?": optional, up to 600 characters, saved with the submission and on the form', async () => {
  const db = createDb();
  const checked = checkSubmission({ ...tool(), maker_story: '  I kept paying for tools I only needed once.  ' });
  assert.equal(checked.value.maker_story, 'I kept paying for tools I only needed once.');
  await saveSubmission(db, checked.value, NOW);
  assert.equal(db.rows('SELECT maker_story FROM submissions')[0].maker_story, 'I kept paying for tools I only needed once.');
  assert.equal(checkSubmission({ ...tool(), maker_story: 'x'.repeat(601) }).error, 'maker_story');
  assert.equal(checkSubmission({ ...tool() }).value.maker_story, '');
  assert.match(renderSubmit({ siteKey: 'x' }), /<textarea id="maker_story" name="maker_story" rows="4" maxlength="600">/);
});

test('the status checklist: what is done and what is next, from the status, the week and whether the launch is in the site data', async () => {
  const { checklist } = await import('../lib/submit-status.js');
  const data = (await import('../data/launches.json', { with: { type: 'json' } })).default;
  const states = row => Object.fromEntries(checklist(row).map(i => [i.key, i.state]));
  const base = { tool_name: 'X', url: 'https://brand-new-tool-2027.example', review_note: '', badge_url: '' };
  assert.deepEqual(states({ ...base, status: 'new', week_date: '' }), { sent: 'done', facts: 'now', week: 'todo', assets: 'todo', page: 'todo' });
  assert.deepEqual(states({ ...base, status: 'needs_changes', week_date: '2027-02-15' }), { sent: 'done', facts: 'wait', week: 'todo', assets: 'todo', page: 'todo' });
  const confirmed = checklist({ ...base, status: 'confirmed', week_date: '2027-02-15' });
  assert.deepEqual(Object.fromEntries(confirmed.map(i => [i.key, i.state])), { sent: 'done', facts: 'done', week: 'done', assets: 'now', page: 'todo' });
  assert.match(confirmed.find(i => i.key === 'assets').text, /^Due by Monday, Feb 8: a square logo/);
  const l = data.launches.find(x => x.repo_url);
  const ready = checklist({ ...base, url: l.repo_url, status: 'confirmed', week_date: l.launch_date || '2027-02-15' });
  assert.equal(ready.find(i => i.key === 'assets').state, 'done');
  const page = ready.find(i => i.key === 'page');
  assert.equal(page.state, 'done');
  assert.match(page.href, /^\/(launch|tool)\//);
  assert.match(renderStatus({ ...base, url: l.repo_url, status: 'launched', week_date: '' }), /See your launch page/);
  assert.doesNotMatch(renderStatus({ ...base, status: 'declined' }), /class="checklist"/);
});

test('smaller weeks: from Jan 18, 2027 no week has more than 12 launches or more than 8 editor\'s picks, and picks leave maker slots free', async () => {
  const { MAX_PICKS } = await import('../lib/slots.js');
  const data = JSON.parse((await import('node:fs')).readFileSync(new URL('../data/launches.json', import.meta.url), 'utf8'));
  const by = {};
  for (const l of data.launches) if (l.launch_date >= '2027-01-18') (by[l.launch_date] ??= []).push(l);
  for (const [date, list] of Object.entries(by)) {
    assert.ok(list.length <= SLOTS_PER_WEEK, `${date}: ${list.length} launches`);
    assert.ok(list.filter(l => l.pick).length <= MAX_PICKS, `${date}: too many picks`);
  }
  assert.ok(data.launches.every(l => l.pick === undefined || l.pick === true), 'pick is true or absent');
  const counts = lineupCounts([{ launch_date: '2027-02-15', pick: true }, { launch_date: '2027-02-15' }]);
  assert.equal(counts['2027-02-15'], 1, 'a pick does not take a maker slot');
});

// 2027-01-02: a booking whose tool is already in that week's lineup held a second slot until the founder marked it "Live" by hand
test('a booking already in the lineup (same week, same link or name) is counted once, not twice', async () => {
  const { inLineup: inL } = await import('../lib/slots.js');
  const ls = [{ slug: 'a', name: 'Alpha Tool', repo_url: 'https://github.com/me/alpha', website_url: 'https://alpha.dev/', launch_date: '2030-06-03' },
              { slug: 'p', name: 'Pick', repo_url: 'https://github.com/x/pick', launch_date: '2030-06-03', pick: true }];
  assert.equal(inL({ week_date: '2030-06-03', url: 'http://www.GitHub.com/me/alpha/', tool_name: 'x' }, ls), true);
  assert.equal(inL({ week_date: '2030-06-03', url: 'https://other.dev', tool_name: 'alpha tool' }, ls), true);
  assert.equal(inL({ week_date: '2030-06-10', url: 'https://github.com/me/alpha', tool_name: 'Alpha Tool' }, ls), false);
  assert.equal(inL({ week_date: '2030-06-03', url: 'https://github.com/x/pick', tool_name: 'Pick' }, ls), false);
  const db = createDb();
  await db.prepare("INSERT INTO submissions (tool_name, url, maker_name, email, category, license, free_tier, card_required, setup, paid_level, week_date, status) VALUES ('Alpha Tool','https://github.com/me/alpha','m','m@example.com','','MIT','all','no','','none','2030-06-03','confirmed'), ('Beta','https://beta.dev','m','m@example.com','','MIT','all','no','','none','2030-06-03','new')").run();
  assert.deepEqual(await bookedCounts(db, ls), { '2030-06-03': 1 });
});
