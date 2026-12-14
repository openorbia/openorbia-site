// The homepage, the About page and llms.txt describe OpenOrbia the same way (lib/organization.js), so search engines and AI
// assistants never see two versions of the organization.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ORGANIZATION, WEBSITE } from '../lib/organization.js';
import { aboutJsonLd } from '../lib/about.js';
import { llmsTxt, llmsFullTxt } from '../lib/llms.js';
import { TOOLS } from '../public/assets/tools.js';
import { faqJsonLd } from '../lib/faq.js';

const home = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
const homeGraph = () => {
  const m = home.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
  assert.ok(m, 'the homepage has JSON-LD');
  return JSON.parse(m[1])['@graph'];
};

test('the homepage Organization and WebSite match lib/organization.js', () => {
  const graph = homeGraph();
  assert.deepEqual(graph.find(n => n['@type'] === 'Organization'), ORGANIZATION);
  assert.deepEqual(graph.find(n => n['@type'] === 'WebSite'), WEBSITE);
});

test('the About page defines the organization it is about', () => {
  const graph = aboutJsonLd()['@graph'];
  const page = graph.find(n => n['@type'] === 'AboutPage');
  assert.equal(page.mainEntity['@id'], ORGANIZATION['@id']);
  assert.deepEqual(graph.find(n => n['@type'] === 'Organization'), ORGANIZATION);
  assert.deepEqual(graph.find(n => n['@type'] === 'WebSite'), WEBSITE);
});

test('llms.txt and llms-full.txt carry the About OpenOrbia profile with the live tool count', () => {
  for (const txt of [llmsTxt(), llmsFullTxt()]) {
    assert.ok(txt.includes('\nAbout OpenOrbia:\n'), 'the profile sits above the H2 sections');
    assert.ok(txt.includes(`- Tools listed: ${TOOLS.length},`), 'the count comes from the Launch List');
    assert.ok(txt.includes(`- Founder: ${ORGANIZATION.founder.name}`));
    assert.match(txt, /https:\/\/www\.openorbia\.com\/api\/tools\.json/);
  }
});

test('the FAQ answers who founded OpenOrbia and whether it has an API, in its structured data too', () => {
  const qs = faqJsonLd().mainEntity;
  const founded = qs.find(q => q.name === 'Who founded OpenOrbia?');
  assert.ok(founded && founded.acceptedAnswer.text.includes(`founded by ${ORGANIZATION.founder.name} in ${ORGANIZATION.foundingDate}`));
  assert.ok(qs.find(q => q.name === 'Does OpenOrbia have an API?'));
  assert.ok(qs.find(q => q.name === 'Is OpenOrbia free?'));
});

test("the founder's published articles are on the About page and in llms.txt, each with its real link", async () => {
  const { PRESS } = await import('../lib/press.js');
  const { renderAbout } = await import('../lib/about.js');
  const about = renderAbout();
  assert.ok(PRESS.length >= 1);
  for (const a of PRESS) {
    assert.match(a.url, /^https:\/\/[^/]+\/.+/);
    assert.match(a.date, /^\d{4}-\d{2}-\d{2}$/);
    assert.equal(a.by, ORGANIZATION.founder.name);
    assert.ok(about.includes(`href="${a.url}" rel="noopener" target="_blank"`), a.url);
    assert.ok(llmsTxt().includes(a.url) && llmsFullTxt().includes(a.url), a.url);
  }
});
