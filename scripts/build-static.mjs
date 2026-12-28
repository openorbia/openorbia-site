#!/usr/bin/env node
// npm run build:static: renders the static pages (lib/static-pages.js) into public/<path>/index.html with their own route in functions/,
// and writes public/_routes.json and public/_redirects. Run by the Deploy workflow after the tests and before `wrangler pages deploy`;
// the files it writes are in .gitignore. `npm run build:static -- --clean` removes them again.

import { mkdirSync, writeFileSync, readdirSync, existsSync, rmSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { STATIC_DIRS, staticPages, routesJson, redirectsFile } from '../lib/static-pages.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const pub = join(root, 'public');
const fns = join(root, 'functions');

if (process.argv.includes('--clean')) {
  for (const d of STATIC_DIRS) rmSync(join(pub, d), { recursive: true, force: true });
  for (const f of ['_routes.json', '_redirects']) rmSync(join(pub, f), { force: true });
  console.log('Removed the static pages.');
  process.exit(0);
}

for (const d of STATIC_DIRS) if (existsSync(join(pub, d))) rmSync(join(pub, d), { recursive: true, force: true });

let n = 0;
for (const p of staticPages()) {
  const mod = await import(pathToFileURL(join(fns, p.route)).href);
  const res = await mod.onRequestGet({ request: new Request(`https://www.openorbia.com${p.path}`), env: {}, params: p.params, waitUntil() {}, next() {}, data: {} });
  const type = res.headers.get('content-type') || '';
  if (res.status !== 200 || !type.startsWith('text/html')) throw new Error(`${p.path}: ${res.status} ${type} (a static page must render 200 HTML)`);
  const out = join(pub, p.path, 'index.html');
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, await res.text());
  n += 1;
}

const entries = readdirSync(fns).map(name => {
  const dir = statSync(join(fns, name)).isDirectory();
  return { name, dir, index: dir && existsSync(join(fns, name, 'index.js')) };
});
const routes = routesJson(entries);
if (routes.include.length + routes.exclude.length > 100) throw new Error(`_routes.json has ${routes.include.length} rules; Cloudflare allows 100`);
writeFileSync(join(pub, '_routes.json'), `${JSON.stringify(routes, null, 2)}\n`);
writeFileSync(join(pub, '_redirects'), redirectsFile());
console.log(`Built ${n} static pages; _routes.json sends ${routes.include.length} patterns to Functions.`);
