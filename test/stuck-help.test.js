// "Stuck?" help (lib/stuck-help.js): the card on every tool page, the /request/ form it opens with the tool and step filled in, and
// the email that brings each question to OpenOrbia's inbox, with Reply going to the visitor.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { stuckCard, stuckPrefill, stuckTask, stuckHref } from '../lib/stuck-help.js';
import { renderRequest } from '../lib/form-pages.js';
import { renderTool } from '../lib/tool-pages.js';
import { handleRequest, checkRequest, LIMITS } from '../lib/forms.js';
import { requestNoticeEmail, BREVO_URL } from '../lib/email.js';
import { SITEVERIFY_URL } from '../lib/turnstile.js';
import { CONTACT_EMAIL } from '../lib/footer.js';
import { TOOLS, toolBySlug } from '../public/assets/tools.js';
import { createDb } from './helpers/d1.js';

const withSteps = TOOLS.find(t => t.facts.firstResult && t.facts.firstResult.steps.length >= 3);
const without = TOOLS.find(t => !t.facts.firstResult);

test('every tool page has one "Stuck?" card: under the steps when it has them, at the end of the page when not', () => {
  const a = renderTool(withSteps), b = renderTool(without);
  assert.ok(a.indexOf('<aside class="stuck"') > a.indexOf('class="fr-steps"'), 'right under the steps');
  assert.ok(a.includes(`data-stuck-link data-stuck-steps="${withSteps.facts.firstResult.steps.length}"`));
  assert.ok(a.includes('Stuck on a step?') && b.includes(`Stuck setting up ${b.match(/<h1>([^<]+)<\/h1>/)[1]}?`));
  assert.ok(!b.includes('data-stuck-link'), 'no steps to point at');
  assert.ok(stuckCard(without).includes(`href="${stuckHref(without.slug)}"`));
  assert.equal(stuckHref('jan', 2), '/request/?tool=jan&step=2#form');
});

test('the /request/ form fills in only a listed tool and a step it has; anything else is ignored', () => {
  const n = withSteps.facts.firstResult.steps.length;
  assert.deepEqual(Object.keys(stuckPrefill(`/request/?tool=${withSteps.slug}&step=2`)), ['tool', 'step', 'stepText']);
  assert.equal(stuckPrefill(`/request/?tool=${withSteps.slug}&step=2`).step, 2);
  for (const step of ['0', String(n + 1), '-1', '1.5', 'x', '']) assert.equal(stuckPrefill(`/request/?tool=${withSteps.slug}&step=${step}`).step, 0, step);
  for (const tool of ['', 'no-such-tool', '<script>', '../admin', 'Jan']) assert.equal(stuckPrefill(`/request/?tool=${encodeURIComponent(tool)}`), null, tool);
});

test('the prefilled question fits the 300-character box for every step of every tool, with room left to say what happened', () => {
  for (const t of TOOLS) {
    const steps = (t.facts.firstResult && t.facts.firstResult.steps) || [];
    for (let i = 0; i <= steps.length; i++) {
      const text = stuckTask(stuckPrefill(`/request/?tool=${t.slug}&step=${i}`));
      assert.ok(text.length <= LIMITS.task - 120, `${t.slug} step ${i}: ${text.length}`);
      assert.ok(text.endsWith('What happened: '));
    }
  }
});

test('/request/ from a "Stuck?" link names the tool and step, escaped; the plain /request/ page is unchanged', () => {
  const page = renderRequest({ siteKey: 'k', url: `https://www.openorbia.com/request/?tool=${withSteps.slug}&step=1` });
  assert.ok(page.includes(`Stuck with <em>${withSteps.name}</em>?`));
  assert.ok(page.includes(`<p class="stuck-from">About <a href="/tool/${withSteps.slug}/">`));
  assert.match(page, /<textarea id="task" name="task" rows="5" maxlength="300" required>I&#39;m stuck with |<textarea id="task" name="task" rows="5" maxlength="300" required>I'm stuck with /);
  const plain = renderRequest({ siteKey: 'k' });
  assert.ok(plain.includes('Find my <em>free setup</em>.') && !plain.includes('stuck-from'));
  assert.ok(plain.includes('<textarea id="task" name="task" rows="3" maxlength="300" required></textarea>'));
  assert.equal(renderRequest({ siteKey: 'k', url: '/request/?tool=%3Cscript%3E' }), plain, 'a made-up tool changes nothing');
});

test('the checklist script points the link at the first step not yet ticked', () => {
  const src = readFileSync(new URL('../public/assets/first-result.js', import.meta.url), 'utf8');
  const boxes = [0, 1, 2].map(i => ({ dataset: { frStep: String(i) }, checked: i === 0, closest: () => ({ classList: { toggle() {} } }) }));
  const list = { dataset: { frSteps: 'jan' }, querySelectorAll: () => boxes, addEventListener() {} };
  const link = { href: 'https://www.openorbia.com/request/?tool=jan#form' };
  const progress = { hidden: true, textContent: '' };
  const document = { querySelector: s => ({ '[data-fr-steps]': list, '[data-fr-progress]': progress, '[data-stuck-link]': link })[s] || null };
  const localStorage = { getItem: () => '[0]', setItem() {} };
  vm.runInNewContext(src, { document, localStorage, location: { href: 'https://www.openorbia.com/tool/jan/' }, URL, JSON, Number, Set });
  assert.equal(link.href, '/request/?tool=jan&step=2#form');
});

// ---- the email to OpenOrbia ----

const value = (over = {}) => ({ task: "I'm stuck with Jan, step 2. What happened: <b>error</b>", audience: 'biz', no_install: 0, no_card: 1, runs_locally: 1, email: 'asker@example.com', publish_ok: 0, ...over });

test('the notice lists the question and what they need, escaped, and says how to answer', () => {
  const m = requestNoticeEmail(value(), 'Small businesses');
  assert.match(m.subject, /^Stuck: I'm stuck with Jan, step 2/);
  assert.ok(m.subject.length <= 80);
  assert.ok(m.html.includes('&lt;b&gt;error&lt;/b&gt;') && !m.html.includes('<b>error'));
  assert.ok(m.text.includes('It must be: no credit card, runs on their own computer'));
  assert.ok(m.text.includes('Reply to this email to answer them.'));
  const anon = requestNoticeEmail(value({ email: '', task: 'Transcribe my meetings' }), 'Job seekers');
  assert.match(anon.subject, /^Question: /);
  assert.ok(anon.text.includes('They left no email.'));
});

function stubFetch() {
  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push({ url: String(url), init });
    if (String(url) === SITEVERIFY_URL) return new Response(JSON.stringify({ success: true }), { status: 200 });
    return new Response('{}', { status: 201 });
  };
  return { fetchImpl, calls };
}
const post = body => new Request('https://www.openorbia.com/api/request', {
  method: 'POST', body: JSON.stringify(body), headers: { 'content-type': 'application/json', origin: 'https://www.openorbia.com', 'cf-connecting-ip': '1.1.1.1', 'user-agent': 'UA' },
});
const env = () => ({ DB: createDb(), VOTE_SECRET: 'test-secret', TURNSTILE_SECRET_KEY: 'ts-secret', BREVO_API_KEY: 'brevo-key' });
const question = (over = {}) => ({ task: "I'm stuck with Jan, step 2. What happened: it won't start", audience: 'biz', no_install: false, no_card: true, runs_locally: true, email: 'Asker@Example.com', publish_ok: 'no', turnstile: 'good', ...over });

test('each question is emailed to the contact inbox, with Reply going to the visitor', async () => {
  const { fetchImpl, calls } = stubFetch();
  const res = await handleRequest({ request: post(question()), env: env(), now: Date.parse('2026-12-14T10:00:00Z'), fetchImpl });
  assert.equal(res.status, 200);
  const mails = calls.filter(c => c.url === BREVO_URL).map(c => JSON.parse(c.init.body));
  assert.equal(mails.length, 2, 'the confirmation to the visitor, and the notice to OpenOrbia');
  const notice = mails.find(m => m.to[0].email === CONTACT_EMAIL);
  assert.ok(notice);
  assert.equal(notice.replyTo.email, 'asker@example.com');
  assert.match(notice.subject, /^Stuck: /);
});

test('a question with no email still reaches the inbox, and Reply goes to OpenOrbia, not to nobody', async () => {
  const { fetchImpl, calls } = stubFetch();
  await handleRequest({ request: post(question({ email: '' })), env: env(), now: Date.parse('2026-12-14T10:00:00Z'), fetchImpl });
  const mails = calls.filter(c => c.url === BREVO_URL).map(c => JSON.parse(c.init.body));
  assert.equal(mails.length, 1);
  assert.equal(mails[0].to[0].email, CONTACT_EMAIL);
  assert.equal(mails[0].replyTo.email, 'launch@openorbia.com');
});

test('the tool used in these tests is a real listed tool', () => {
  assert.ok(toolBySlug(withSteps.slug) && toolBySlug(without.slug));
});

test('a sent form celebrates in a dialog with a Done button, and nothing flies when motion is turned down', () => {
  const js = readFileSync(new URL('../public/assets/forms.js', import.meta.url), 'utf8');
  const css = readFileSync(new URL('../public/assets/launch.css', import.meta.url), 'utf8');
  assert.ok(js.includes("celebrate(form.dataset.kind === 'submit' ? 'Tool submitted!' : form.dataset.kind === 'claim' ? 'Verified maker ✓' : form.dataset.kind === 'alerts' ? 'Check your inbox' : 'Question sent!'"));
  assert.ok(js.includes("wrap.setAttribute('role', 'dialog'); wrap.setAttribute('aria-modal', 'true')"));
  assert.ok(js.includes("matchMedia('(prefers-reduced-motion: reduce)')") && js.includes('if (!still) {'));
  assert.ok(js.includes("if (ev.key === 'Escape') close();"));
  assert.ok(js.includes("grid.className = 'yay-grid'") && js.includes("bolts.setAttribute('class', 'yay-bolts')"), 'the power grid and the lightning');
  assert.ok(js.indexOf("bolts.setAttribute('class', 'yay-bolts')") > js.indexOf('if (!still) {'), 'no lightning with motion turned down');
  assert.match(css, /@media \(prefers-reduced-motion:reduce\)\{\.yay,\.yay\.yay-out,\.yay-card,\.yay-planet,\.yay-ring,\.yay-moon,\.yay-wave,\.yay-grid,\.yay-grid::after,\.yay-horizon\{animation:none\}/);
});

test('a "Stuck?" question sent with nothing after "What happened:" is refused, and asks for the missing part', () => {
  const tool = TOOLS.find(t => t.facts && t.facts.firstResult && t.facts.firstResult.steps && t.facts.firstResult.steps.length);
  const base = { audience: 'other', publish_ok: 'no' };
  for (const step of [0, 1]) {
    const prefill = stuckTask(stuckPrefill(`/request/?tool=${tool.slug}${step ? '&step=1' : ''}`));
    const empty = checkRequest({ ...base, task: prefill });
    assert.equal(empty.error, 'task');
    assert.match(empty.message, /What happened/);
    assert.equal(checkRequest({ ...base, task: `${prefill}   \n` }).error, 'task', 'spaces after it count as nothing');
    const filled = checkRequest({ ...base, task: `${prefill}the install command says permission denied` });
    assert.equal(filled.error, undefined);
  }
  assert.equal(checkRequest({ ...base, task: 'Transcribe meetings without the cloud' }).error, undefined, 'an ordinary request is unchanged');
});
