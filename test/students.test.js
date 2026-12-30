// /students/: free AI tools for students (lib/students.js)
import test from 'node:test';
import assert from 'node:assert/strict';
import { renderStudents, STUDENT_SECTIONS, studentTools, studentFits, studentCounts, dataLabel } from '../lib/students.js';
import { STATIC_PATHS, sitemapXml } from '../lib/seo.js';
import { TOOLS } from '../public/assets/tools.js';

test('/students/ is in the sitemap', () => {
  assert.ok(STATIC_PATHS.includes('/students/'));
  if (typeof sitemapXml === 'function') assert.ok(sitemapXml().includes('https://www.openorbia.com/students/<'));
});

test('every student tool is free with no card, needs no paid service, and runs in a browser or as a desktop app', () => {
  for (const t of TOOLS.filter(studentFits)) {
    assert.equal(t.facts.cardRequired, 'no', t.slug);
    assert.notEqual(t.facts.paidDeps?.level, 'required', t.slug);
    assert.ok(['Browser, ready to use', 'Desktop app'].includes(t.facts.setup), t.slug);
    assert.ok(!/\bAPIs?\b|\bSDK\b/i.test(t.description), t.slug);
  }
});

test('every section has tools, browser tools first', () => {
  for (const sec of STUDENT_SECTIONS) {
    const tools = studentTools(sec);
    assert.ok(tools.length > 0, sec[0]);
    const firstDesktop = tools.findIndex(t => t.facts.setup !== 'Browser, ready to use');
    if (firstDesktop >= 0) assert.ok(tools.slice(firstDesktop).every(t => t.facts.setup !== 'Browser, ready to use'), sec[0]);
  }
});

test('the page says where each tool sends your data, and its counts match the data', () => {
  const html = renderStudents(), n = studentCounts();
  assert.match(html, /<h1>Free AI tools for students/);
  assert.ok(html.includes(`${n.all} AI tools that are free with no card`));
  assert.ok(html.includes(`${n.local} of them keep your data on your own computer`));
  assert.ok(html.includes('Your data goes to the vendor') || html.includes('Your data stays on your computer'));
  assert.equal(dataLabel({ facts: { dataLocation: 'Runs on your computer' } }), 'Your data stays on your computer');
  assert.equal(dataLabel({ facts: { dataLocation: 'Vendor cloud' } }), 'Your data goes to the vendor');
  assert.ok(!/<script>/.test(html), 'no inline scripts');
  assert.ok(html.includes('Check your course&#39;s AI policy') || html.includes("Check your course's AI policy"));
});
