// Production deploys only by hand: a merge or push to main must never reach openorbia.com (.github/workflows/deploy.yml)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const dir = new URL('../.github/workflows/', import.meta.url);
const read = f => readFileSync(new URL(f, dir), 'utf8');
// the text of the top-level `on:` block (up to the next top-level key)
const triggers = wf => (/^on:\r?\n((?:[ \t]+.*\r?\n|\r?\n|[ \t]*#.*\r?\n)*)/m.exec(wf) || [, ''])[1];
const job = (wf, name) => { const i = wf.indexOf(`\n  ${name}:`); const rest = wf.slice(i + 1); const n = rest.slice(1).search(/\n  [a-z-]+:/); return n < 0 ? rest : rest.slice(0, n + 1); };

test('the Deploy workflow triggers on pull requests and by hand only: no push, no schedule', () => {
  const on = triggers(read('deploy.yml'));
  assert.ok(/^\s+pull_request:/m.test(on), 'previews and CI stay');
  assert.ok(/^\s+workflow_dispatch:/m.test(on), 'production can be started by hand');
  assert.ok(!/^\s+push:/m.test(on), 'a push or merge to main does not deploy');
  assert.ok(!/^\s+(schedule|workflow_run|release|repository_dispatch):/m.test(on));
});

test('production runs only from a manual run on main, in the production environment, after the tests', () => {
  const prod = job(read('deploy.yml'), 'production');
  assert.ok(prod.includes("if: github.event_name == 'workflow_dispatch' && github.ref == 'refs/heads/main'"));
  assert.ok(!prod.includes("github.event_name == 'push'") && !prod.includes('pull_request'));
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

test('no other workflow can deploy: only deploy.yml and seed.yml use the Cloudflare token, and neither runs on a push', () => {
  for (const f of readdirSync(dir).filter(n => /\.ya?ml$/.test(n))) {
    const wf = read(f), uses = /CLOUDFLARE_API_TOKEN|pages deploy/.test(wf);
    if (!uses) continue;
    assert.ok(['deploy.yml', 'seed.yml'].includes(f), `${f} uses the Cloudflare token`);
    assert.ok(!/^\s+push:/m.test(triggers(wf)), `${f} does not run on a push`);
  }
  assert.ok(/^\s+workflow_dispatch:/m.test(triggers(read('seed.yml'))));
});

test('the manual deployment procedure is documented', () => {
  const readme = readFileSync(new URL('../README.md', import.meta.url), 'utf8');
  assert.ok(readme.includes('### Deploy to production') && readme.includes('Run workflow') && readme.includes('does **not** deploy'));
  assert.ok(!readme.includes('production deploys after Khaja approves it in GitHub'));
});
