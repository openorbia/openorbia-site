// Production deploys when a pull request is merged to main (founder's decision, 2026-12-03), or by hand; nothing else reaches openorbia.com (.github/workflows/deploy.yml)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const dir = new URL('../.github/workflows/', import.meta.url);
const read = f => readFileSync(new URL(f, dir), 'utf8');
// the text of the top-level `on:` block (up to the next top-level key)
const triggers = wf => (/^on:\r?\n((?:[ \t]+.*\r?\n|\r?\n|[ \t]*#.*\r?\n)*)/m.exec(wf) || [, ''])[1];
const job = (wf, name) => { const i = wf.indexOf(`\n  ${name}:`); const rest = wf.slice(i + 1); const n = rest.slice(1).search(/\n  [a-z-]+:/); return n < 0 ? rest : rest.slice(0, n + 1); };

test('the Deploy workflow triggers on pull requests, on a push to main only (a merge deploys production) and by hand: no schedule', () => {
  const on = triggers(read('deploy.yml'));
  assert.ok(/^\s+pull_request:/m.test(on), 'previews and CI stay');
  assert.ok(/^\s+workflow_dispatch:/m.test(on), 'production can still be started by hand');
  assert.match(on, /^\s+push:\n\s+branches: \[main\]/m, 'a push to main (a merged pull request) deploys, and only main');
  assert.ok(!/^\s+(schedule|workflow_run|release|repository_dispatch):/m.test(on));
});

test('production runs only from main (a push or a manual run), in the production environment, after the tests', () => {
  const prod = job(read('deploy.yml'), 'production');
  assert.ok(prod.includes("if: (github.event_name == 'push' || github.event_name == 'workflow_dispatch') && github.ref == 'refs/heads/main'"));
  assert.ok(!prod.includes('pull_request'));
  assert.ok(/environment:\s*\n\s+name: production/.test(prod));
  assert.ok(prod.indexOf('npm test') > -1 && prod.indexOf('npm test') < prod.indexOf('pages deploy'), 'tests first');
  assert.ok(prod.includes('--branch main'));
  assert.ok(prod.includes('cancel-in-progress: false'));
});

test('previews are unchanged: pull requests from this repo only, never production', () => {
  const prev = job(read('deploy.yml'), 'preview');
  assert.ok(prev.includes("github.event_name == 'pull_request'"));
  assert.ok(prev.includes('environment:\n      name: preview'));
  assert.ok(prev.includes('--branch "pr-${{ github.event.pull_request.number }}"'));
});

test('no other workflow can deploy: only deploy.yml, seed.yml and migrate.yml use the Cloudflare token, and only deploy.yml runs on a push (to main)', () => {
  for (const f of readdirSync(dir).filter(n => /\.ya?ml$/.test(n))) {
    const wf = read(f), uses = /CLOUDFLARE_API_TOKEN|pages deploy/.test(wf);
    if (!uses) continue;
    assert.ok(['deploy.yml', 'seed.yml', 'migrate.yml'].includes(f), `${f} uses the Cloudflare token`);
    if (f !== 'deploy.yml') assert.ok(!/^\s+push:/m.test(triggers(wf)), `${f} does not run on a push`);
  }
  assert.ok(/^\s+workflow_dispatch:/m.test(triggers(read('seed.yml'))));
  assert.ok(/^\s+workflow_dispatch:/m.test(triggers(read('migrate.yml'))));
  assert.ok(!/pages deploy/.test(read('migrate.yml')), 'the database upgrade never deploys');
});

test('the deployment procedure is documented: a merge deploys, and Run workflow still redeploys', () => {
  const readme = readFileSync(new URL('../README.md', import.meta.url), 'utf8');
  assert.ok(readme.includes('### Deploy to production') && readme.includes('Run workflow') && readme.includes('deploys to production automatically'));
  assert.ok(!readme.includes('production deploys after Khaja approves it in GitHub'));
});
