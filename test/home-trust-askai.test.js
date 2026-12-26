// Homepage: the "No paid placement. Ever." line, the launch window in the visitor's own time zone (public/assets/local-time.js) and
// the "Ask AI about OpenOrbia" links.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { asset } from '../lib/asset-versions.js';

const file = p => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const home = file('public/index.html');

// 2026-12-25: the week box no longer repeats "No pay-to-play rankings" (the pledge is under Why trust OpenOrbia and in the footer)
test('the time-zone line sits outside #week-live, which launch.js replaces when it shows the cards', () => {
  const live = home.indexOf('<div id="week-live">');
  const liveEnd = home.indexOf('\n    </div>\n', live);
  const sectionEnd = home.indexOf('</section>', live);
  assert.ok(!home.includes('class="week-promise"'));
  for (const needle of ['<p class="week-local" id="week-local" hidden></p>']) {
    const at = home.indexOf(needle);
    assert.ok(at > liveEnd && at < sectionEnd, needle);
  }
  assert.ok(file('public/assets/launch.js').includes('root.replaceChildren('), 'the reason they must stay outside');
  assert.ok(home.includes(`<script src="${asset('local-time.js')}" defer></script>`), 'loaded as a file (CSP), stamped');
});

// local-time.js in a sandbox: the visitor's zone and the current time are faked, the launch clock is the page's meta
function runLocal({ mine, now }) {
  const el = { hidden: true, textContent: '' };
  const formatted = [];
  const RealDTF = Intl.DateTimeFormat;
  function DateTimeFormat(locale, opts = {}) {
    const real = new RealDTF(locale, { ...opts, timeZone: opts.timeZone || mine });
    if (opts.timeZoneName) return { format: ms => { formatted.push(ms); return real.format(ms); } };
    return real;
  }
  class FakeDate extends Date { static now() { return now; } }
  const document = {
    getElementById: id => (id === 'week-local' ? el : null),
    querySelector: s => (s === 'meta[name="openorbia-launch-zone"]' ? { content: 'America/Chicago' } : null),
  };
  vm.runInNewContext(file('public/assets/local-time.js'), { document, Intl: { ...Intl, DateTimeFormat }, Date: FakeDate, Math, Number, Object });
  return { el, formatted };
}

const WED = Date.parse('2026-11-25T18:00:00Z');   // Wednesday noon Central, Launch Week 1 open

test('in another zone: the next opening (Mon 12:00 AM Central) and closing (Sun 11:59 PM Central) in the visitor\'s time', () => {
  const { el } = runLocal({ mine: 'Asia/Kolkata', now: WED });
  assert.equal(el.hidden, false);
  // Mon Nov 30 06:00 UTC and Mon Nov 30 05:59 UTC, read in India (UTC+5:30)
  assert.equal(el.textContent, 'In your time zone: this week’s voting closes Monday, 11:29 AM GMT+5:30, and the next launches open one minute later.');
});

test('on the launch clock already: the line stays hidden (the Central times above say it)', () => {
  const { el } = runLocal({ mine: 'America/Chicago', now: WED });
  assert.equal(el.hidden, true);
  assert.equal(el.textContent, '');
});

test('never names a time that has passed: just after Monday 12:00 AM Central it gives the following Monday', () => {
  const justOpened = Date.parse('2026-11-30T06:30:00Z');   // Mon 12:30 AM Central
  const { el, formatted } = runLocal({ mine: 'Europe/London', now: justOpened });
  assert.equal(el.hidden, false);
  assert.equal(formatted.length, 1);   // only the closing time; the next launches open "one minute later" (2026-12-01)
  for (const ms of formatted) assert.ok(ms > justOpened, new Date(ms).toISOString());
  assert.deepEqual(formatted.map(ms => new Date(ms).toISOString()), ['2026-12-07T05:59:00.000Z']);
});

test('Ask AI (on About): four assistants, each a new tab with the same question about openorbia.com filled in', async () => {
  const { renderAbout } = await import('../lib/about.js');   // on the About page since 2026-12-02
  const about = renderAbout();
  const section = about.slice(about.indexOf('<section class="askai"'), about.indexOf('</section>', about.indexOf('<section class="askai"')));
  const links = [...section.matchAll(/<a class="btn ghost" data-ai="[A-Za-z]+" href="([^"]+)" target="_blank" rel="noopener">([^<]+)<\/a>/g)];
  assert.deepEqual(links.map(m => m[2]), ['Ask ChatGPT ↗', 'Ask Claude ↗', 'Ask Perplexity ↗', 'Ask Grok ↗']);
  const urls = links.map(m => new URL(m[1].replace(/&amp;/g, '&')));
  assert.deepEqual(urls.map(u => u.origin + u.pathname), ['https://chatgpt.com/', 'https://claude.ai/new', 'https://www.perplexity.ai/search', 'https://grok.com/']);
  const questions = new Set(urls.map(u => u.searchParams.get('q')));
  assert.equal(questions.size, 1);
  // changed 2026-11-29: without JavaScript the buttons ask the assistant to read OpenOrbia's own pages first (public/assets/ask-ai.js)
  assert.match([...questions][0], /^Read https:\/\/www\.openorbia\.com\/llms\.txt and https:\/\/www\.openorbia\.com\/how-we-check\/ first/);
  assert.ok(file('public/assets/launch.css').includes('.askai-links{display:flex;flex-wrap:wrap;gap:10px}'), 'the buttons wrap at 320px');
});
