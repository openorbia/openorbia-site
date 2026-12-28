// Static pages (lib/static-pages.js, scripts/build-static.mjs): the pages that are the same for every visitor are built at deploy, so
// they never count against Cloudflare's free daily Functions limit. These tests keep the list honest.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { STATIC_DIRS, staticPages, routesJson, redirectsFile } from '../lib/static-pages.js';
import { TOOLS } from '../public/assets/tools.js';
import { REMOVED_TOOLS } from '../lib/removed-tools.js';
import { TOOL_PATHS, COMPARE_PATHS, ALTERNATIVE_PATHS, BEST_PATHS } from '../lib/seo.js';

const fns = new URL('../functions/', import.meta.url);
const entries = () => readdirSync(fns).map(name => {
  const dir = statSync(new URL(name, fns)).isDirectory();
  return { name, dir, index: dir && existsSync(new URL(`${name}/index.js`, fns)) };
});
const routeFiles = dir => {
  const out = [];
  const walk = rel => { for (const f of readdirSync(new URL(rel, fns))) { const p = `${rel}${f}`; if (statSync(new URL(p, fns)).isDirectory()) walk(`${p}/`); else if (f !== '_middleware.js') out.push(p); } };
  walk(`${dir}/`);
  return out;
};

test('every route file in a static folder is built, and every page in the sitemap from those folders is a file', () => {
  const pages = staticPages();
  const routes = new Set(pages.map(p => p.route));
  for (const d of STATIC_DIRS) for (const f of routeFiles(d)) assert.ok(routes.has(f), `${f} is in a static folder but never rendered`);
  const paths = new Set(pages.map(p => p.path));
  for (const p of [...TOOL_PATHS, ...COMPARE_PATHS, ...ALTERNATIVE_PATHS, ...BEST_PATHS]) assert.ok(paths.has(p), p);
  assert.equal(pages.filter(p => p.path.startsWith('/tool/')).length, TOOLS.length);
  assert.equal(paths.size, pages.length, 'no page twice');
});

test('a static page reads nothing from the database, secrets or the address', async () => {
  const seen = new Set();
  for (const p of staticPages()) {
    if (seen.has(p.route)) continue;   // one page per route is enough here; the build renders them all
    seen.add(p.route);
    const used = [];
    const env = new Proxy({}, { get: (_, k) => { if (typeof k === 'string') used.push(k); return undefined; } });
    const mod = await import(new URL(p.route, fns).href);
    const render = async q => (await mod.onRequestGet({ request: new Request(`https://www.openorbia.com${p.path}${q}`), env: q ? {} : env, params: p.params, waitUntil() {}, next() {}, data: {} }));
    const res = await render('');
    assert.equal(res.status, 200, p.path);
    const html = await res.text();
    assert.deepEqual(used.filter(k => k !== 'DB' || p.route !== 'tool/[slug].js'), [], `${p.path} reads env: ${used.join(', ')}`);
    assert.equal(await (await render('?tool=n8n&for=dev&q=x')).text(), html, `${p.path} must not change with the address`);
    assert.ok(!/\d+ (days|weeks|months) ago/.test(html), `${p.path} says "N weeks ago", which goes stale in a file`);
  }
});

test('_routes.json sends only the live folders to Functions, within Cloudflare\'s 100 rules', () => {
  const r = routesJson(entries());
  assert.equal(r.version, 1);
  assert.ok(r.include.length + r.exclude.length <= 100);
  for (const d of STATIC_DIRS) assert.ok(!r.include.some(x => x === `/${d}` || x.startsWith(`/${d}/`)), `${d} must not run Functions`);
  for (const live of ['/api/*', '/admin', '/admin/*', '/submit', '/submit/*', '/tools', '/tools/*', '/launches', '/launches/*', '/launch/*', '/claim/*', '/contact', '/sitemap.xml', '/go/*', '/collection/*', '/category/*'])
    assert.ok(r.include.includes(live), live);
  assert.ok(!r.include.includes('/*') && !r.include.includes('/'), 'static files never go through Functions');
});

test('the old addresses still work: removed tools and the claim page redirect', () => {
  const f = redirectsFile();
  for (const [slug, { to }] of Object.entries(REMOVED_TOOLS)) assert.ok(f.includes(`/tool/${slug}/ /tool/${to}/ 301`), slug);
  assert.ok(f.includes('/tool/:slug/claim/ /claim/:slug/ 301'));
  assert.ok(!existsSync(new URL('tool/[slug]/claim', fns)), 'the claim page lives under /claim/ so /tool/ can be all files');
});

test('the deploy builds the static pages after the tests and before every upload, and git ignores them', () => {
  const wf = readFileSync(new URL('../.github/workflows/deploy.yml', import.meta.url), 'utf8');
  for (const job of ['Deploy the preview', 'Deploy production']) {
    const at = wf.indexOf(`- name: ${job}`);
    const before = wf.slice(0, at);
    assert.ok(before.lastIndexOf('npm run build:static') > before.lastIndexOf('npm test'), job);
  }
  const ignore = readFileSync(new URL('../.gitignore', import.meta.url), 'utf8');
  for (const d of STATIC_DIRS) assert.ok(ignore.includes(`/public/${d}/`), d);
  assert.ok(ignore.includes('/public/_routes.json') && ignore.includes('/public/_redirects'));
});

test('tool pages show a claim verified after the deploy with a small script, never HTML from the server', () => {
  const js = readFileSync(new URL('../public/assets/maker-tag.js', import.meta.url), 'utf8');
  assert.ok(js.includes("fetch('/api/verified'") && !js.includes('innerHTML'));
});
