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
import { stuckPrefill, stuckTask } from './stuck-help.js';

const EMAIL = 'launch@openorbia.com';

// mark: a visible * after the label when the control is required (the control carries required, which screen readers announce)
const field = (id, label, control, hint = '', mark = false) =>
  `<div class="ff"><label for="${id}">${esc(label)}${mark && / required[ >]/.test(control) ? '<span class="ff-req" aria-hidden="true"> *</span>' : ''}</label>${control}${hint ? `<p class="ff-hint" id="${id}-hint">${esc(hint)}</p>` : ''}<p class="ff-err" id="${id}-err" role="alert" hidden></p></div>`;
const input = (id, { type = 'text', max, required = true, placeholder = '', autocomplete = '', hint = false } = {}) =>
  `<input id="${id}" name="${id}" type="${type}"${max ? ` maxlength="${max}"` : ''}${required ? ' required' : ''}${placeholder ? ` placeholder="${esc(placeholder)}"` : ''}${autocomplete ? ` autocomplete="${autocomplete}"` : ''}${hint ? ` aria-describedby="${id}-hint"` : ''}>`;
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
  <header class="hwc-head"><span class="badge"><i></i>${esc(kind === 'request' ? 'Free setup finder' : 'For makers')}</span>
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

export function renderSubmit({ siteKey = '', boost = false } = {}) {
  const paidNote = 'Needed if you answered Optional or Required: for example, an AI API key.';
  const f = (id, label, control, hint = '') => field(id, label, control, hint, true);
  // step 1: the link, with the "Fill in" button and the preview card that submit-lookup.js shows (hidden without JavaScript)
  const lead = `<div class="ff ff-link"><label for="url">Your GitHub repo or website<span class="ff-req" aria-hidden="true"> *</span></label>` +
    `<div class="link-row">${input('url', { type: 'url', max: LIMITS.url, placeholder: 'https://github.com/you/your-tool', hint: true })}<button class="btn pri" type="button" id="lookup-btn" hidden>Fill in from this link</button></div>` +
    '<p class="ff-hint" id="url-hint">Paste your GitHub repository or your tool’s website. We read that public page to fill in the form, and keep nothing until you send it.</p><p class="ff-err" id="url-err" role="alert" hidden></p></div>\n    ' +
    '<p class="lookup-msg" id="lookup-msg" role="status" aria-live="polite"></p>\n    ' +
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
      f('description', 'One-line description (optional)', input('description', { max: LIMITS.description, required: false, hint: true }), 'What it does, in one sentence.'),
      f('license', 'License (optional)', input('license', { max: LIMITS.license, required: false, placeholder: 'MIT, Apache-2.0, or the name of your free plan', hint: true }), 'An open-source license, or the name of the free plan.'),
    ]),
    group('Three quick questions', [
      taps('free_kind', 'Is it open source, or does it have a real free plan?', { open_source: 'Open source', free_plan: 'A real free plan' }),
      taps('card_required', 'Is a card needed for the free part?', { no: 'No', yes: 'Yes', unknown: 'Not sure' }),
      taps('paid_level', 'Does it need a paid service?', { none: 'No', optional: 'Optional', required: 'Required' }),
      f('paid_deps', 'Which paid service? (optional)', textarea('paid_deps', LIMITS.paid_deps, 2, false), paidNote),
    ]),
    group('About you', [
      f('maker_name', 'Your name', input('maker_name', { max: LIMITS.maker_name, autocomplete: 'name' })),
      f('email', 'Your email', input('email', { type: 'email', max: LIMITS.email, autocomplete: 'email', hint: true }), "We write to this address about your submission. It is never shown on the site."),
    ]),
    `<details class="more" id="more"><summary>More details</summary><div class="more-body">
    ${[
      field('category', 'Who is it for? (optional)', select('category', CATEGORIES, { placeholder: 'Not sure', required: false })),
      field('setup', 'Setup (optional)', select('setup', SETUPS, { placeholder: 'Not sure', required: false })),
      field('free_tier', "What's free (optional)", textarea('free_tier', LIMITS.free_tier, 3, false), 'What people can use at no cost, and the main limits.'),
      field('image_url', 'Logo or image link (optional)', input('image_url', { type: 'url', max: LIMITS.image_url, required: false, placeholder: 'https://', hint: true }), 'Filled in from your page when it has one.'),
      field('assets_link', 'Assets link (optional)', input('assets_link', { type: 'url', max: LIMITS.assets_link, required: false, placeholder: 'https:// link to a shared folder', hint: true }), 'A folder with your logo and screenshots, for the launch page. You can also send them later.'),
    ].join('\n    ')}
    </div></details>`,
  ].join('\n    ');
  const side = `<aside class="form-side" aria-labelledby="next-h"><h2 id="next-h">What happens next</h2>
    ${steps([
      ['We check your facts', 'We read your docs and pricing and confirm what is free, the catch, the setup and where data goes.'],
      ['Your tool page goes up', 'A permanent page with the free facts and a real link to your repo or site.'],
      ['You launch on a Monday', 'The community upvotes during Launch Week, and the top tools are featured.'],
    ])}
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

// /claim/?tool=<slug>: what a maker gets, and the form. Only promises things OpenOrbia already does.
export function renderClaim({ siteKey = '', url = '' } = {}) {
  let slug = '';
  try { slug = new URL(url).searchParams.get('tool') || ''; } catch { /* no address: nothing is picked */ }
  const tool = TOOLS.find(t => t.slug === slug);
  const options = [...TOOLS].sort((a, b) => a.name.localeCompare(b.name))
    .map(t => `<option value="${esc(t.slug)}"${t.slug === slug ? ' selected' : ''}>${esc(t.name)}</option>`).join('');
  const f = (id, label, control, hint = '') => field(id, label, control, hint, true);
  const fields = [
    f('tool', 'Your tool', `<select id="tool" name="tool" required><option value="">Choose your tool</option>${options}</select>`),
    f('maker_name', 'Your name', input('maker_name', { max: LIMITS.maker_name, autocomplete: 'name' })),
    f('email', 'Your email', input('email', { type: 'email', max: LIMITS.email, autocomplete: 'email', hint: true }), 'We reply to this address. It is never shown on the site.'),
    f('proof', 'A link that shows you maintain it', input('proof', { type: 'url', max: LIMITS.proof, placeholder: 'https://github.com/you', hint: true }), 'For example your GitHub profile, a commit of yours, or a page on the tool’s own site that names you.'),
    f('changes', 'Anything wrong on your listing? (optional)', textarea('changes', LIMITS.changes, 3, false)),
  ].join('\n    ');
  const side = `<aside class="form-side" aria-labelledby="next-h"><h2 id="next-h">What you get</h2>
    ${steps([
      ['A listing that is right', 'Tell us what is wrong or out of date. We check it against your official docs and fix it.'],
      ['A badge for your site', 'Add the free OpenOrbia badge to your website or README.'],
      ['A Launch Week slot, free', 'Put your tool, or a new version, in front of voters on a Monday.'],
    ])}
    <p class="fine"><a href="/embed/">Get the badge</a> · <a href="/makers/">How launching works</a></p>
    <p class="fine">Claiming is free. It does not change your ranking, and nobody can buy a rank or a vote.</p>
  </aside>`;
  const body = shell({
    kind: 'claim', siteKey, title: tool ? `Is <em>${esc(tool.name)}</em> yours?` : 'Claim your <em>listing</em>.',
    intro: 'Your tool is listed on OpenOrbia. Tell us you maintain it, fix anything that is wrong, and get what comes with it. A person checks every claim.',
    fields, side, button: 'Claim listing', alt: `<a class="btn ghost" href="mailto:${EMAIL}">Or email ${EMAIL}</a>`,
  });
  return layout({
    title: 'Claim your tool’s listing | OpenOrbia', path: '/claim/', body,
    description: 'Maintain a tool listed on OpenOrbia? Claim the listing for free, correct its facts and get a badge for your site.',
  });
}

export const claimResponse = (env, url = '') => page(renderClaim({ siteKey: env && env.TURNSTILE_SITE_KEY, url }));

const page = html => new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
export const submitResponse = env => page(renderSubmit({ siteKey: env && env.TURNSTILE_SITE_KEY, boost: !!env && env.BOOST_ENABLED === '1' }));
export const requestResponse = (env, url = '') => page(renderRequest({ siteKey: env && env.TURNSTILE_SITE_KEY, url }));
