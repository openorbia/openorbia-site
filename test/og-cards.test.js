// Share cards for tool pages (lib/og-cards.js, scripts/build-og.mjs)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { TOOLS } from '../public/assets/tools.js';
import { toolCardImage, cardFingerprint, cardPath } from '../lib/og-cards.js';
import { renderTool } from '../lib/tool-pages.js';

const CARDS = JSON.parse(readFileSync(new URL('../data/og-cards.json', import.meta.url), 'utf8'));
const pub = p => new URL(`../public${p}`, import.meta.url);

test('every card in the manifest is a real 1200 x 630 JPEG, and no card is left for a tool no longer listed', () => {
  const slugs = new Set(TOOLS.map(t => t.slug));
  for (const slug of Object.keys(CARDS)) {
    assert.ok(slugs.has(slug), `${slug}: listed`);
    const buf = readFileSync(pub(`/og/tool/${slug}.jpg`));
    assert.equal(buf[0], 0xff); assert.equal(buf[1], 0xd8, `${slug}: JPEG`);
    let i = 2, size = null;   // the SOF0/SOF2 marker carries height then width
    while (i < buf.length && !size) { if (buf[i] !== 0xff) { i++; continue; } const m = buf[i + 1], len = buf.readUInt16BE(i + 2); if (m === 0xc0 || m === 0xc2) size = [buf.readUInt16BE(i + 7), buf.readUInt16BE(i + 5)]; i += 2 + len; }
    assert.deepEqual(size, [1200, 630], `${slug}: size`);
  }
  for (const f of readdirSync(pub('/og/tool/'))) assert.ok(CARDS[f.replace(/\.jpg$/, '')], `${f}: in the manifest`);
});

test('a tool page uses its own card only while the card is up to date, and the site image otherwise', () => {
  const t = TOOLS.find(x => CARDS[x.slug] === cardFingerprint(x));
  assert.ok(t, 'at least one card is current');
  const html = renderTool(t);
  assert.ok(html.includes(`<meta property="og:image" content="https://www.openorbia.com${cardPath(t)}">`));
  assert.ok(html.includes(`<meta name="twitter:image" content="https://www.openorbia.com${cardPath(t)}">`));
  assert.ok(html.includes(`<meta property="og:image:alt" content="Is ${t.name.replace(/&/g, '&amp;')} free?`));
  assert.equal(toolCardImage({ ...t, description: t.description + ' (changed)' }), null, 'a changed description drops the card');
  assert.equal(toolCardImage(t, {}), null, 'no card: the site image');
});
