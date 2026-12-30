// /submit/ (submit a tool) and /request/ ("Find me a free tool"). Server-rendered so the Turnstile site key comes from the environment
// (TURNSTILE_SITE_KEY, a public value). public/assets/forms.js sends the form as JSON to /api/submit or /api/request.
//
// /submit/ starts with one link: public/assets/submit-lookup.js asks /api/lookup (lib/lookup.js) about it and fills in the form, then shows
// the rest. Without JavaScript the whole form is simply shown, as before (and the noscript note offers email for the spam check).

import { esc } from './html.js';
import { layout } from './layout.js';
import { CATEGORIES, SETUPS, AUDIENCES, LIMITS } from './forms.js';
import { TOOLS } from '../public/assets/tools.js';
import { asset } from './asset-versions.js';
import { CONTACT_EMAIL } from './footer.js';
import { weekSlots, bookedCounts, readyOnly, SLOTS_PER_WEEK, READY_RESERVED } from './slots.js';
import { stuckPrefill, stuckTask } from './stuck-help.js';

const EMAIL = 'launch@openorbia.com';

// mark: a visible * after the label when the control is required (the control carries required, which screen readers announce)
const field = (id, label, control, hint = '', mark = false) =>
  `<div class="ff"><label for="${id}">${esc(label)}${mark && / required[ >]/.test(control) ? '<span class="ff-req" aria-hidden="true"> *</span>' : ''}</label>${control}${hint ? `<p class="ff-hint" id="${id}-hint">${esc(hint)}</p>` : ''}<p class="ff-err" id="${id}-err" role="alert" hidden></p></div>`;
const input = (id, { type = 'text', max, required = true, placeholder = '', autocomplete = '', hint = false, count = false } = {}) =>
  `<input id="${id}" name="${id}" type="${type}"${max ? ` maxlength="${max}"` : ''}${count ? ' data-count' : ''}${required ? ' required' : ''}${placeholder ? ` placeholder="${esc(placeholder)}"` : ''}${autocomplete ? ` autocomplete="${autocomplete}"` : ''}${hint ? ` aria-describedby="${id}-hint"` : ''}>`;
const textarea = (id, max, rows = 3, required = true, value = '') => `<textarea id="${id}" name="${id}" rows="${rows}" maxlength="${max}"${required ? ' required' : ''}>${esc(value)}</textarea>`;
const select = (id, table, { placeholder = 'Choose one', required = true } = {}) =>
  `<select id="${id}" name="${id}"${required ? ' required' : ''}><option value="">${esc(placeholder)}</option>${Object.entries(table).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join('')}</select>`;

const turnstile = siteKey => siteKey
  ? `<div class="cf-turnstile" data-sitekey="${esc(siteKey)}" data-theme="dark"></div><script src="${asset('turnstile.js')}" defer></script>`
  : '';

// one quick tap: a required choice as a row of radio buttons (labels: the words on each button, in the table's order)
const taps = (name, legend, labels) => `<fieldset class="ff taps"><legend>${esc(legend)}<span class="ff-req" aria-hidden="true"> *</span></legend><p class="ff-err" id="${name}-err" role="alert" hidden></p><div class="checks">${
  Object.entries(labels).map(([k, v], i) => `<label class="check"><input type="radio" name="${name}" value="${k}"${i === 0 ? ' required' : ''}> ${esc(v)}</label>`).join('')}</div></fieldset>`;

// a group of fields under a small heading
const group = (legend, fields) => `<fieldset class="fgroup"><legend>${esc(legend)}</legend>\n    ${fields.join('\n    ')}\n    </fieldset>`;

// the numbered steps in the panel beside a form
const steps = items => `<ol class="steps">${items.map(([title, text]) => `<li><b>${esc(title)}</b><span>${esc(text)}</span></li>`).join('')}</ol>`;

// lead: what comes first and stays in view (the link step on /submit/); everything after it, buttons and spam check included, is in
// .after-link, which submit-lookup.js hides until the link is looked up (data-check-later: Turnstile waits until it is shown)
function shell({ kind, siteKey, title, intro, fields, button, alt, side, before = '', lead = '' }) {
  const ready = !!siteKey;
  const rest = `${fields}
    <div class="hp" aria-hidden="true"><label>Company<input name="company" tabindex="-1" autocomplete="off"></label></div>
    ${turnstile(siteKey)}
    <div class="form-actions"><button class="btn pri" type="submit" id="form-btn">${esc(button)}</button>${alt}</div>`;
  return `<div class="hwc">
  <header class="hwc-head"><span class="badge"><i></i>${esc(kind === 'submit' ? 'For makers' : 'Free setup finder')}</span>
  <h1>${title}</h1>
  <p class="hwc-sub">${intro}</p></header>
  <div class="form-grid">
  <div class="form-col">
  ${ready ? `<form class="form" id="form" data-kind="${kind}" action="/api/${kind}" method="post" novalidate>
    ${before}${lead ? `${lead}
    <div class="after-link" id="after-link" data-check-later>
    ${rest}
    </div>` : rest}
    <p class="form-msg" id="form-msg" role="status" aria-live="polite"></p>
    <noscript><p class="form-msg err">This form needs JavaScript for its spam check. You can email ${esc(EMAIL)} instead.</p></noscript>
  </form>` : `<p class="form-msg err">This form is not switched on yet. Please email <a href="mailto:${EMAIL}">${EMAIL}</a>.</p>`}
  <p class="fine">We store only what you type here. No IP address, no cookies.</p>
  </div>
  ${side}
  </div>
</div>
<script src="${asset('forms.js')}" defer></script>${kind === 'submit' ? `\n<script src="${asset('submit-lookup.js')}" defer></script>` : ''}${kind === 'request' ? `\n<script type="module" src="${asset('request-suggest.js')}"></script>` : ''}`;
}

// The Launch Week picker (lib/slots.js): each upcoming week with the slots left. A maker must pick one (the founder's decision,
// 2026-12-29: no "let OpenOrbia pick"); a full week can't be chosen
function weekPicker(slots) {
  if (!slots.length) return '';
  // Square tiles: week number, dates, a fill meter (tenths, as a class: the page sets no inline styles) and the slots left
  const firstOpen = slots.find(s => !s.full);
  const tile = s => {
    const fill = Math.min(10, Math.round((s.taken / SLOTS_PER_WEEK) * 10));
    const ready = readyOnly(s), hot = !s.full && !ready && s.openLeft <= 5;
    return `<label class="slot${s.full ? ' full' : ready ? ' ready' : hot ? ' hot' : ''}"><input class="slot-in" type="radio" name="week_date" value="${esc(s.date)}"${s.full ? ' disabled' : ''}${s === firstOpen ? ' required aria-describedby="week_date-hint"' : ''}>` +
      `<span class="slot-wk">Week ${s.week}</span><span class="slot-dt">${esc(s.label)}</span>` +
      `<span class="slot-bar f${fill}" aria-hidden="true"><i></i></span>` +
      `<span class="slot-left">${s.full ? 'Full' : `${s.left} of ${SLOTS_PER_WEEK} left`}</span>${ready ? '<span class="slot-tag">Ready launches only</span>' : hot ? '<span class="slot-tag">Almost full</span>' : ''}</label>`;
  };
  return `<fieldset class="ff taps weeks"><legend>Pick your Launch Week <span class="req" aria-hidden="true">*</span></legend><p class="ff-hint" id="week_date-hint">Each week has ${SLOTS_PER_WEEK} free slots. Pick one: yours is held while we check your tool, and confirmed once it passes. Ready makers pick first: the last ${READY_RESERVED} slots of each week are kept for submissions that include the assets link (your logo and screenshots).</p><p class="ff-err" id="week_date-err" role="alert" hidden></p>` +
    `<div class="slots">${slots.map(tile).join('')}</div></fieldset>`;
}

export function renderSubmit({ siteKey = '', boost = false, slots = [] } = {}) {
  const paidNote = 'Needed if you answered Optional or Required: for example, an AI API key.';
  const f = (id, label, control, hint = '') => field(id, label, control, hint, true);
  // step 1: the link, with the "Fill in" button and the preview card that submit-lookup.js shows (hidden without JavaScript)
  const lead = `<div class="ff ff-link"><label for="url">Your GitHub repo or website<span class="ff-req" aria-hidden="true"> *</span></label>` +
    `<div class="link-row">${input('url', { type: 'url', max: LIMITS.url, placeholder: 'https://github.com/you/your-tool', hint: true })}<button class="btn pri" type="button" id="lookup-btn" hidden>Fill in from this link</button></div>` +
    '<p class="ff-hint" id="url-hint">Paste your GitHub repository or your tool’s website. We read that public page to fill in the form, and keep nothing until you send it.</p><p class="ff-err" id="url-err" role="alert" hidden></p></div>\n    ' +
    '<p class="lookup-msg" id="lookup-msg" role="status" aria-live="polite"></p>\n    ' +
    '<p class="lookup-dup" id="lookup-dup" role="status" hidden></p>\n    ' +
    '<section class="lookup-card" id="lookup-card" aria-labelledby="lookup-h" hidden><img class="lc-img" id="lc-img" alt="" width="56" height="56" hidden>' +
    '<div class="lc-body"><h2 class="lc-name" id="lookup-h"></h2><p class="lc-desc" id="lc-desc"></p><ul class="lc-facts" id="lc-facts"></ul><p class="lc-price" id="lc-price" hidden></p>' +
    '<p class="lc-note">Filled in from your link as a starting point: edit anything below. None of it is checked yet. Before your tool is listed, we check every fact against your official docs.</p></div></section>\n    ' +
    '<section class="paid-gate" id="paid-gate" aria-labelledby="paid-h" hidden><h2 id="paid-h">This looks like a paid tool</h2><p id="paid-why"></p>' +
    `<p>OpenOrbia lists only tools that are open source or have a real free plan. If yours has one, email <a id="paid-mail" href="mailto:${EMAIL}">${EMAIL}</a> with a link to it and we will look.</p>` +
    '<p class="paid-actions"><a class="btn pri" id="paid-btn" href="mailto:' + EMAIL + '">Email ' + EMAIL + '</a><button class="linkish" type="button" id="paid-override">Our guess is wrong: fill in the form anyway</button></p></section>\n    ' +
    '<p class="lookup-skip" id="lookup-skip" hidden><button class="linkish" type="button" id="lookup-skip-btn">Or fill in the form yourself</button></p>';
  const fields = [
    group('Your tool', [
      f('tool_name', 'Tool name', input('tool_name', { max: LIMITS.tool_name })),
      f('description', 'One-line description (optional)', input('description', { max: LIMITS.description, required: false, hint: true, count: true }), 'What it does, in one sentence. Under 60 characters works best: it becomes your launch tagline.'),
      f('license', 'License (optional)', input('license', { max: LIMITS.license, required: false, placeholder: 'MIT, Apache-2.0, or the name of your free plan', hint: true }), 'An open-source license, or the name of the free plan.'),
    ]),
    group('Three quick questions', [
      taps('free_kind', 'Is it open source, or does it have a real free plan?', { open_source: 'Open source', free_plan: 'A real free plan' }),
      taps('card_required', 'Is a card needed for the free part?', { no: 'No', yes: 'Yes', unknown: 'Not sure' }),
      taps('paid_level', 'Does it need a paid service?', { none: 'No', optional: 'Optional', required: 'Required' }),
      f('paid_deps', 'Which paid service? (optional)', textarea('paid_deps', LIMITS.paid_deps, 2, false), paidNote),
      f('pricing_url', 'Your pricing or free-plan page (optional)', input('pricing_url', { type: 'url', max: LIMITS.pricing_url, required: false, placeholder: 'https://yourtool.com/pricing', hint: true }), 'The page that says what is free. We check your listing against it, so this speeds up your review.'),
      f('catch_note', "What's the catch? (optional)", textarea('catch_note', LIMITS.catch_note, 2, false), 'The one limit people should know before trying it, in a sentence. For example: "60 free minutes, one time" or "Needs your own free Gemini key". Every listing shows one.'),
    ]),
    group('Your launch', [
      weekPicker(slots),
      f('maker_story', 'Why did you build it? (optional)', textarea('maker_story', LIMITS.maker_story, 4, false), 'The problem or moment that made you start. A few sentences in your own words: people back builders, not just launches. It opens the Discussion on your launch page.'),
      f('badge_url', 'Faster review: where did you add the OpenOrbia badge? (optional)', input('badge_url', { type: 'url', max: LIMITS.badge_url, required: false, placeholder: 'https://github.com/you/your-tool', hint: true }), 'Tools that show the badge on their site or README are reviewed first. Get it from the makers page (Featured on OpenOrbia badge). Listing stays free either way.'),
    ].filter(Boolean)),
    group('About you', [
      f('maker_name', 'Your name', input('maker_name', { max: LIMITS.maker_name, autocomplete: 'name' })),
      f('email', 'Your email', input('email', { type: 'email', max: LIMITS.email, autocomplete: 'email', hint: true }), "We write to this address about your submission. It is never shown on the site."),
      '<label class="check updates-ok"><input type="checkbox" name="updates_ok" id="updates_ok"> Email me when my launch goes live and when the final results are in. You can stop these anytime from your status link.</label>',
    ]),
    `<details class="more" id="more"><summary>More details</summary><div class="more-body">
    ${[
      field('category', 'Who is it for? (optional)', select('category', CATEGORIES, { placeholder: 'Not sure', required: false })),
      field('setup', 'Setup (optional)', select('setup', SETUPS, { placeholder: 'Not sure', required: false })),
      field('free_tier', "What's free (optional)", textarea('free_tier', LIMITS.free_tier, 3, false), 'What people can use at no cost, and the main limits.'),
      field('image_url', 'Logo or image link (optional)', input('image_url', { type: 'url', max: LIMITS.image_url, required: false, placeholder: 'https://', hint: true }), 'Filled in from your page when it has one.'),
      field('assets_link', 'Assets link (optional)', input('assets_link', { type: 'url', max: LIMITS.assets_link, required: false, placeholder: 'https:// link to a shared folder', hint: true }), 'A folder with your logo and screenshots, for the launch page. Add it now and you can also book the slots kept for ready launches; or send them later.'),
      field('referred_by', 'Did another maker send you? (optional)', input('referred_by', { max: LIMITS.referred_by, required: false, placeholder: 'Their tool’s name on OpenOrbia', hint: true }), 'As a thank-you, their next launch is reviewed first. It never affects your listing or anyone’s votes.'),
    ].join('\n    ')}
    </div></details>`,
  ].join('\n    ');
  const side = `<aside class="form-side" aria-labelledby="next-h"><h2 id="next-h">What happens next</h2>
    ${steps([
      ['We check your facts', 'We read your docs and pricing and confirm what is free, the catch, the setup and where data goes.'],
      ['Your tool page goes up', 'A permanent page with the free facts and a real link to your repo or site.'],
      ['You launch on a Monday', 'The community upvotes during Launch Week, and the top tools are featured.'],
    ])}
    <div class="side-rules side-assets"><h3>For your launch page</h3><ul><li>A square logo, PNG, 512 px or larger</li><li>3 to 5 screenshots, 1280 × 800 or larger</li><li>A tagline of 60 characters or fewer</li><li>Send them a week before your Launch Week (the exact date is on your status page)</li></ul></div>
    <div class="side-rules"><h3>We list tools that</h3><ul><li>have an open license or a real free plan</li><li>were updated in the last 6 months</li><li>use AI as a core feature</li><li>have a public website or repository</li></ul></div>
    <p class="side-free">Free to launch. No paid rankings, ever.</p>
    <p class="fine">We reply within 2 days with a decision or any questions. If a tool does not qualify, we say why, and you can resubmit once it does. You can ask for a correction to your listing at any time, and add screenshots and a longer description after you submit.</p>
    <p class="fine">Launching is always free. Our separate, optional <a href="/directories/">directory submission service</a> does not affect your listing, launch eligibility, ranking or votes.</p>
    <p class="fine">Write to <a href="mailto:${EMAIL}">${EMAIL}</a> about a launch or a correction, and <a href="mailto:${CONTACT_EMAIL}">${CONTACT_EMAIL}</a> about anything else.</p>
  </aside>`;
  const body = shell({
    kind: 'submit', before: '<p class="ff-req-note">Fields marked <span aria-hidden="true">*</span> are required.</p>\n    ', lead, siteKey, title: 'Submit a <em>tool</em>.',
    intro: 'Free AI tools: open source, or a real free plan with no trial and no card to sign up. Paste your link and we fill in what we can, you answer three quick questions, and we check every fact against your official docs before your tool is listed.',
    fields, side, button: 'Submit tool',
    alt: `<a class="btn ghost" href="mailto:${EMAIL}">Or email ${EMAIL}</a>`,
  });
  // shown by forms.js after a tool is sent, only while Launchpad Boost is switched on (lib/boost.js)
  const offer = boost ? '\n<aside class="boost-offer" id="boost-offer" hidden><h2>Launchpad Boost</h2><p>Once your tool is listed, you can put it in the homepage spotlight for 7 days, labeled Promoted. Boosting never affects whether a tool is listed.</p><a class="btn ghost" href="/boost/">See Launchpad Boost</a></aside>' : '';
  return layout({
    title: 'Submit a free AI tool for Launch Week | OpenOrbia', path: '/submit/', body: body + offer,
    description: 'Submit a free AI tool to OpenOrbia: open source, or a real free plan, no trial or card to sign up. We check every listing against its official docs.',
  });
}

// url: the page address, so a tool page's "Stuck?" card (lib/stuck-help.js) can fill in the tool and the step
export function renderRequest({ siteKey = '', url = '' } = {}) {
  const stuck = url ? stuckPrefill(url) : null;
  const constraint = (id, label) => `<label class="check"><input type="checkbox" name="${id}" id="${id}"> ${esc(label)}</label>`;
  const fields = [
    stuck ? `<p class="stuck-from">About <a href="/tool/${esc(stuck.tool.slug)}/">${esc(stuck.tool.name)}</a>${stuck.step ? `, step ${stuck.step}` : ''}. Add what you tried and what you saw, like an error message.</p>` : '',
    field('task', stuck ? 'Where are you stuck?' : 'What do you want to do?', textarea('task', LIMITS.task, stuck ? 5 : 3, true, stuck ? stuckTask(stuck) : ''), stuck ? 'Leave your email below so we can write back.' : 'For example: transcribe my team meetings without sending audio to the cloud.'),
    field('audience', 'Who is it for?', select('audience', AUDIENCES)),
    `<fieldset class="ff"><legend>It must be</legend><div class="checks">${constraint('no_install', 'No install (works in the browser)')}${constraint('no_card', 'No credit card')}${constraint('runs_locally', 'Runs on my own computer')}</div></fieldset>`,
    `<div class="suggest" id="suggest" aria-live="polite" hidden><h2>Listed tools that may fit</h2><ul></ul><p class="sg-none" hidden>Nothing on the list matches yet. Send your question and we will look.</p><p class="fine">Matched from each tool's checked facts, on this page only. Nothing you type here is sent until you press Send my question. We rank nothing as best.</p></div>`,
    field('email', 'Your email (optional)', input('email', { type: 'email', max: LIMITS.email, required: false, autocomplete: 'email', hint: true }), 'Only if you want us to write back. We never publish it.'),
    `<fieldset class="ff"><legend>May we publish your question, without your email, to help others?</legend><p class="ff-err" id="publish_ok-err" role="alert" hidden></p><div class="checks">` +
      `<label class="check"><input type="radio" name="publish_ok" value="yes" required> Yes</label><label class="check"><input type="radio" name="publish_ok" value="no"> No</label></div></fieldset>`,
  ].filter(Boolean).join('\n    ');
  const side = `<aside class="form-side" aria-labelledby="next-h"><h2 id="next-h">How it works</h2>
    ${steps([
      ['You tell us the task', 'In your own words. Say if it must run in the browser, without a card, or on your own computer.'],
      [`We search ${TOOLS.length} checked tools`, 'Every listed tool has its free part, the catch and the setup checked against its docs.'],
      ['We write back', 'If you left an email. With your OK, we also publish the question so others find the answer.'],
    ])}
    <p class="fine">Want to look yourself? <a href="/tools/">Browse all tools</a>.</p>
  </aside>`;
  const body = shell({
    kind: 'request', siteKey, title: stuck ? `Stuck with <em>${esc(stuck.tool.name)}</em>?` : 'Find my <em>free setup</em>.',
    intro: stuck
      ? `Tell us where you got stuck. A person reads every question and writes back by email, with an answer checked against ${esc(stuck.tool.name)}’s official docs.`
      : 'Tell us what you need to get done. We look through the tools we list for free ones that fit, and write back if you leave an email.',
    fields, side, button: 'Send my question',
    alt: '<a class="btn ghost" href="/tools/">Browse all tools</a>',
  });
  return layout({
    title: 'Find my free setup: ask for a free AI tool | OpenOrbia', path: '/request/', body,
    description: 'Tell OpenOrbia what you need to get done, and we will look for a free AI tool that fits: open source, or a real free plan with no trial.',
  });
}

const page = html => new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
export const submitResponse = async (env, now = Date.now()) => page(renderSubmit({
  siteKey: env && env.TURNSTILE_SITE_KEY, boost: !!env && env.BOOST_ENABLED === '1', slots: weekSlots({ now, booked: await bookedCounts(env && env.DB) }),
}));
export const requestResponse = (env, url = '') => page(renderRequest({ siteKey: env && env.TURNSTILE_SITE_KEY, url }));
