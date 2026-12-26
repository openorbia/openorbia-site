// POST /api/lookup (lib/lookup.js): the paste-a-link step on /submit/. Every network call goes to a stub; nothing here reaches the internet.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  checkTarget, githubRepo, fromGitHub, parseMeta, clean, decodeEntities, sniffImage, lookup, handleLookup,
  LOOKUP_LIMIT, MAX_PAGE_BYTES, MAX_IMAGE_BYTES, MAX_REDIRECTS, TIMEOUT_MS,
} from '../lib/lookup.js';
import { onRequestPost, onRequest } from '../functions/api/lookup.js';
import { createDb } from './helpers/d1.js';

const NOW = Date.parse('2026-12-02T18:00:00Z');
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
const html = (body, extra = {}) => new Response(body, { status: 200, headers: { 'content-type': 'text/html; charset=utf-8', ...extra } });
const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json' } });
const redirect = (to, status = 302) => new Response(null, { status, headers: { location: to } });

// a stand-in for fetch: routes maps a URL to a Response (or a function of the request); every call is recorded
function stub(routes) {
  const calls = [];
  const fetchImpl = async (url, init = {}) => {
    calls.push({ url: String(url), init });
    const r = routes[String(url)];
    if (!r) throw new Error(`unexpected fetch ${url}`);
    return typeof r === 'function' ? r(init) : r.clone();
  };
  return { fetchImpl, calls };
}

const REPO = {
  name: 'orbit-notes', full_name: 'example/orbit-notes', description: 'Private notes with a local AI <b>model</b>', homepage: 'https://orbit.example.com',
  stargazers_count: 1234, pushed_at: '2026-11-20T09:30:00Z', topics: ['ai', 'notes', 'Bad Topic', 'local-first'], archived: false,
  license: { key: 'mit', name: 'MIT License', spdx_id: 'MIT' }, owner: { login: 'example', avatar_url: 'https://avatars.githubusercontent.com/u/1?v=4' },
};
const API = 'https://api.github.com/repos/example/orbit-notes';
const AVATAR = 'https://avatars.githubusercontent.com/u/1?v=4';

// ---- which links may be fetched ----

test('only https links with a public host name are accepted', () => {
  for (const ok of ['https://github.com/example/orbit-notes', 'https://orbit.example.com/', 'https://Orbit.Example.com:443/a?b=1#top', 'https://xn--bcher-kva.example.org/']) {
    assert.ok(checkTarget(ok).url, ok);
  }
  assert.equal(checkTarget('https://orbit.example.com/#top').url, 'https://orbit.example.com/', 'the #fragment is dropped');
  const refused = {
    'http://orbit.example.com': /https/, 'ftp://orbit.example.com': /https/, 'javascript:alert(1)': /https/, 'file:///etc/passwd': /https/,
    'data:text/html,hi': /https/, 'orbit.example.com': /full link/, '': /Paste a link/, [`https://a.com/${'x'.repeat(300)}`]: /too long/,
    'https://user:pw@orbit.example.com': /user name or password/, 'https://orbit.example.com:8443/': /standard https port/,
  };
  for (const [link, why] of Object.entries(refused)) assert.match(checkTarget(link).error || '', why, link);
});

test('IP addresses are refused in every spelling, IPv4 and IPv6', () => {
  for (const link of ['https://127.0.0.1/', 'https://10.0.0.1/', 'https://192.168.1.1/', 'https://169.254.169.254/latest/meta-data/', 'https://8.8.8.8/',
    'https://2130706433/', 'https://0x7f000001/', 'https://0177.0.0.1/', 'https://127.1/', 'https://0/',
    'https://[::1]/', 'https://[fd00::1]/', 'https://[::ffff:127.0.0.1]/', 'https://[fe80::1]/']) {
    assert.match(checkTarget(link).error || '', /not an IP address/, link);
  }
});

test('localhost, single-label, internal and reserved hosts, wildcard-DNS services and openorbia.com itself are refused', () => {
  for (const link of ['https://localhost/', 'https://LOCALHOST./', 'https://app.localhost/', 'https://intranet/', 'https://printer.local/', 'https://db.internal/',
    'https://router.lan/', 'https://nas.home.arpa/', 'https://x.corp/', 'https://site.test/', 'https://a.invalid/', 'https://hidden.onion/',
    'https://127.0.0.1.nip.io/', 'https://10.0.0.1.sslip.io/', 'https://foo.localtest.me/', 'https://lvh.me/', 'https://www.openorbia.com/', 'https://www.openorbia.com/api/lookup',
    'https://openorbia.pages.dev/', 'https://bad_host.com/', 'https://-bad.com/', 'https://a.123/']) {
    assert.ok(checkTarget(link).error, link);
  }
});

// ---- GitHub ----

test('GitHub links: the repository is read from the path; other github.com pages are not a repository', () => {
  assert.deepEqual(githubRepo('https://github.com/example/orbit-notes'), { owner: 'example', repo: 'orbit-notes' });
  assert.deepEqual(githubRepo('https://www.github.com/example/orbit-notes.git'), { owner: 'example', repo: 'orbit-notes' });
  assert.deepEqual(githubRepo('https://github.com/example/orbit-notes/tree/main/docs?x=1'), { owner: 'example', repo: 'orbit-notes' });
  assert.equal(githubRepo('https://gitlab.com/example/orbit-notes'), null);
  assert.equal(githubRepo('https://notgithub.com/example/orbit-notes'), null);
  for (const link of ['https://github.com/example', 'https://github.com/', 'https://github.com/topics/ai', 'https://github.com/orgs/example', 'https://github.com/example/..', 'https://github.com/-bad/x']) {
    assert.ok(githubRepo(link).error, link);
  }
});

test('GitHub data: license, stars, last push, topics, website and avatar, each checked and cut to size', () => {
  const r = fromGitHub(REPO, { owner: 'example', repo: 'orbit-notes' });
  assert.deepEqual(r, {
    source: 'github', url: 'https://github.com/example/orbit-notes', name: 'orbit-notes', description: 'Private notes with a local AI model', license: 'MIT',
    website: 'https://orbit.example.com/', image: AVATAR, stars: 1234, updated: '2026-11-20T09:30:00Z', topics: ['ai', 'notes', 'local-first'], archived: false,
  });
  const odd = fromGitHub({ license: { spdx_id: 'NOASSERTION', name: 'Custom <i>Free</i> License' }, homepage: 'http://insecure.example.com', stargazers_count: -3, pushed_at: 'yesterday', topics: 'ai', owner: { avatar_url: 'https://127.0.0.1/a.png' }, full_name: '../../x' }, { owner: 'a', repo: 'b' });
  assert.equal(odd.license, 'Custom Free License');
  assert.equal(odd.website, '', 'an http homepage is dropped');
  assert.equal(odd.stars, null);
  assert.equal(odd.updated, '');
  assert.deepEqual(odd.topics, []);
  assert.equal(odd.image, '', 'an avatar on a refused host is dropped');
  assert.equal(odd.url, 'https://github.com/a/b');
  assert.equal(odd.name, 'b');
  assert.equal(fromGitHub({ ...REPO, license: null }, { owner: 'example', repo: 'orbit-notes' }).license, '');
});

test('a GitHub link calls the public REST API without a token and returns the repository facts, with the avatar as a data: URL', async () => {
  const { fetchImpl, calls } = stub({ [API]: json(REPO), [AVATAR]: new Response(PNG, { headers: { 'content-type': 'image/png' } }) });
  const r = await lookup('https://github.com/example/orbit-notes/', { fetchImpl });
  assert.equal(calls[0].url, API);
  assert.equal(calls[0].init.headers.accept, 'application/vnd.github+json');
  assert.ok(calls[0].init.headers['user-agent'], 'GitHub requires a User-Agent');
  assert.ok(!('authorization' in calls[0].init.headers), 'no token');
  assert.equal(calls[0].init.redirect, 'manual');
  assert.equal(r.name, 'orbit-notes');
  assert.equal(r.stars, 1234);
  assert.match(r.image_data, /^data:image\/png;base64,/);
});

test('GitHub answers: 404 says not found, 403 and 429 say GitHub is busy, broken JSON is unreadable', async () => {
  for (const [res, code, status] of [[json({ message: 'Not Found' }, 404), 'not_found', 404], [json({}, 403), 'github_busy', 503], [json({}, 429), 'github_busy', 503],
    [new Response('{not json', { status: 200 }), 'unreadable', 422], [json({}, 500), 'unreachable', 502]]) {
    const { fetchImpl } = stub({ [API]: res });
    await assert.rejects(lookup('https://github.com/example/orbit-notes', { fetchImpl }), e => e.code === code && e.status === status, code);
  }
  const { fetchImpl, calls } = stub({});
  await assert.rejects(lookup('https://github.com/example', { fetchImpl }), e => e.code === 'not_a_repo');
  assert.equal(calls.length, 0);
});

// ---- websites ----

const PAGE = `<!doctype html><html><head>
<!-- <title>Commented out</title> -->
<script>document.title = "<title>From a script</title>"; var s = '<meta property="og:title" content="Script">';</script>
<title>Orbit Notes | Private notes with AI</title>
<meta name="description" content="Plain description">
<meta property="og:description" content="Private notes &amp; a local AI &#8212; nothing leaves your laptop.">
<meta property='og:image' content='/img/logo.png'>
</head><body><title>Not this one</title><meta property="og:title" content="Body meta"></body></html>`;

test('website meta: <title>, description and og: tags, ignoring comments, scripts and the body; entities decoded; relative image resolved', () => {
  const m = parseMeta(PAGE, 'https://orbit.example.com/about/');
  assert.deepEqual(m, { name: 'Orbit Notes', description: 'Private notes & a local AI — nothing leaves your laptop.', image: 'https://orbit.example.com/img/logo.png' });
  const og = parseMeta('<head><meta property="og:site_name" content="Orbit"><meta property="og:title" content="Orbit Notes - home"><meta name="description" content="Desc"></head>', 'https://o.example.com/');
  assert.deepEqual(og, { name: 'Orbit', description: 'Desc', image: '' });
  assert.equal(parseMeta('<title>Orbit Notes - home</title><meta property="og:title" content="Orbit Notes: notes">', 'https://o.example.com/').name, 'Orbit Notes');
  assert.equal(parseMeta('<meta property="og:title" content="Home"><title>Home \\ Orbit</title>', 'https://o.example.com/').name, 'Orbit', 'a generic "Home" is skipped');
  assert.equal(parseMeta('<title>Welcome</title>', 'https://www.orbit.example.com/').name, 'orbit', 'only generic words: the site name');
  assert.deepEqual(parseMeta('', 'https://o.example.com/'), { name: 'o', description: '', image: '' });
  assert.equal(parseMeta('<meta property="og:image" content="http://o.example.com/a.png">', 'https://o.example.com/').image, '', 'an http image is dropped');
  assert.equal(parseMeta('<meta property="og:image" content="https://169.254.169.254/a.png">', 'https://o.example.com/').image, '', 'an image on a refused host is dropped');
  assert.equal(parseMeta('<meta property="og:image" content="javascript:alert(1)">', 'https://o.example.com/').image, '');
  assert.equal(parseMeta('<meta name="constructor" content="x"><meta name="__proto__" content="y"><title>Fine</title>', 'https://o.example.com/').name, 'Fine');
});

test('escaping: markup, control and direction characters never come back, whatever the page says, and lengths are cut', () => {
  const evil = `<head><title>&lt;script&gt;alert(1)&lt;/script&gt;Orbit\u202e\u0007</title><meta name="description" content="<img src=x onerror=alert(1)>Notes &#x3c;b&#x3e; ${'x'.repeat(400)}"></head>`;
  const m = parseMeta(evil, 'https://o.example.com/');
  for (const v of [m.name, m.description]) {
    // eslint-disable-next-line no-control-regex
    assert.ok(!/[<>\u0000-\u001f\u202e]/.test(v), v);
  }
  assert.ok(m.description.length <= 160);
  assert.equal(clean('a\u0000b\u2028c <i>d</i>  e', 50), 'a b c d e');
  assert.equal(decodeEntities('&#0;&#xD800;&#x110000;&bogus;&amp;'), '&bogus;&');
});

test('a website link is fetched with redirects followed by hand; the image is kept only when it is a real PNG, JPEG, GIF or WebP', async () => {
  const { fetchImpl, calls } = stub({
    'https://orbit.example.com/': redirect('/home'),
    'https://orbit.example.com/home': html(PAGE),
    'https://orbit.example.com/img/logo.png': new Response(PNG, { headers: { 'content-type': 'image/png' } }),
  });
  const r = await lookup('https://orbit.example.com/', { fetchImpl });
  assert.deepEqual(calls.map(c => c.url), ['https://orbit.example.com/', 'https://orbit.example.com/home', 'https://orbit.example.com/img/logo.png']);
  assert.ok(calls.every(c => c.init.redirect === 'manual' && c.init.method === 'GET' && c.init.signal));
  assert.equal(r.source, 'website');
  assert.equal(r.url, 'https://orbit.example.com/home');
  assert.equal(r.website, 'https://orbit.example.com/home');
  assert.equal(r.name, 'Orbit Notes');
  assert.equal(r.license, '');
  assert.equal(r.stars, null);
  assert.match(r.image_data, /^data:image\/png;base64,/);

  const svg = '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>';
  assert.equal(sniffImage(new TextEncoder().encode(svg)), '', 'SVG is never accepted');
  const { fetchImpl: f2 } = stub({ 'https://orbit.example.com/home': html(PAGE), 'https://orbit.example.com/img/logo.png': new Response(svg, { headers: { 'content-type': 'image/png' } }) });
  assert.equal((await lookup('https://orbit.example.com/home', { fetchImpl: f2 })).image_data, '', 'an SVG named .png is dropped');
  const big = new Uint8Array(MAX_IMAGE_BYTES + 10); big.set(PNG);
  const { fetchImpl: f3 } = stub({ 'https://orbit.example.com/home': html(PAGE), 'https://orbit.example.com/img/logo.png': new Response(big) });
  assert.equal((await lookup('https://orbit.example.com/home', { fetchImpl: f3 })).image_data, '', 'an image over the limit is dropped');
});

test('redirects: at most 3, and each hop is checked again before it is followed (no http, no IPs, no localhost)', async () => {
  const chain = { 'https://a.example.com/': redirect('https://b.example.com/'), 'https://b.example.com/': redirect('https://c.example.com/', 301), 'https://c.example.com/': redirect('https://d.example.com/', 308), 'https://d.example.com/': html('<title>D</title>') };
  assert.equal((await lookup('https://a.example.com/', { fetchImpl: stub(chain).fetchImpl })).name, 'D', `${MAX_REDIRECTS} redirects are followed`);
  const four = { ...chain, 'https://d.example.com/': redirect('https://e.example.com/'), 'https://e.example.com/': html('<title>E</title>') };
  const s4 = stub(four);
  await assert.rejects(lookup('https://a.example.com/', { fetchImpl: s4.fetchImpl }), e => e.code === 'too_many_redirects');
  assert.ok(!s4.calls.some(c => c.url.startsWith('https://e.')), 'the fourth redirect is not followed');
  for (const to of ['http://b.example.com/', 'https://127.0.0.1/', 'https://localhost/admin', 'https://[::1]/', 'https://169.254.169.254/latest/meta-data/', 'https://intranet/', 'file:///etc/passwd']) {
    const s = stub({ 'https://a.example.com/': redirect(to) });
    await assert.rejects(lookup('https://a.example.com/', { fetchImpl: s.fetchImpl }), e => e.code === 'bad_redirect', to);
    assert.equal(s.calls.length, 1, `${to} is never fetched`);
  }
  await assert.rejects(lookup('https://a.example.com/', { fetchImpl: stub({ 'https://a.example.com/': new Response(null, { status: 302 }) }).fetchImpl }), e => e.code === 'bad_redirect');
});

test('size: at most 1 MB of a page is read, then the download stops; the title at the top is still found', async () => {
  let pulled = 0, first = true, cancelled = false;
  const chunk = new TextEncoder().encode('x'.repeat(64 * 1024));
  const head = new TextEncoder().encode('<html><head><title>Huge Page</title></head><body>');
  // an endless page; highWaterMark 0, so a chunk is only made when the reader asks for one
  const endless = () => ({
    status: 200, ok: true, headers: new Headers({ 'content-type': 'text/html' }),
    body: new ReadableStream({
      pull(c) { const part = first ? head : chunk; first = false; pulled += part.byteLength; c.enqueue(part); },
      cancel() { cancelled = true; },
    }, { highWaterMark: 0 }),
  });
  const r = await lookup('https://big.example.com/', { fetchImpl: stub({ 'https://big.example.com/': endless }).fetchImpl });
  assert.equal(r.name, 'Huge Page');
  assert.ok(pulled <= MAX_PAGE_BYTES + chunk.byteLength, `read ${pulled} bytes`);
  assert.ok(cancelled, 'the rest of the download is cancelled');

  const bigJson = new Uint8Array(MAX_PAGE_BYTES + 1).fill(0x20);
  await assert.rejects(lookup('https://github.com/example/orbit-notes', { fetchImpl: stub({ [API]: new Response(bigJson) }).fetchImpl }), e => e.code === 'too_large');
});

test('time: one deadline for the whole lookup; a slow site gives up with "timeout" instead of hanging', async () => {
  assert.equal(TIMEOUT_MS, 5000);
  const hang = init => new Promise((resolve, reject) => init.signal.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError'))));
  const started = Date.now();
  await assert.rejects(lookup('https://slow.example.com/', { fetchImpl: stub({ 'https://slow.example.com/': hang }).fetchImpl, timeoutMs: 60 }), e => e.code === 'timeout' && e.status === 504);
  assert.ok(Date.now() - started < 2000);
  // a body that stalls after the headers also counts against the deadline
  const stall = init => new Response(new ReadableStream({ start(c) { c.enqueue(new TextEncoder().encode('<title>x')); init.signal.addEventListener('abort', () => c.error(new DOMException('aborted', 'AbortError'))); } }), { headers: { 'content-type': 'text/html' } });
  await assert.rejects(lookup('https://slow.example.com/', { fetchImpl: stub({ 'https://slow.example.com/': stall }).fetchImpl, timeoutMs: 60 }), e => e.code === 'timeout');
});

test('a page that is not HTML, or answers an error, is refused; a network failure says so', async () => {
  await assert.rejects(lookup('https://o.example.com/x.pdf', { fetchImpl: stub({ 'https://o.example.com/x.pdf': new Response('%PDF', { headers: { 'content-type': 'application/pdf' } }) }).fetchImpl }), e => e.code === 'not_html');
  await assert.rejects(lookup('https://o.example.com/', { fetchImpl: stub({ 'https://o.example.com/': new Response('no', { status: 500, headers: { 'content-type': 'text/html' } }) }).fetchImpl }), e => e.code === 'unreachable' && /500/.test(e.message));
  await assert.rejects(lookup('https://o.example.com/', { fetchImpl: async () => { throw new TypeError('fetch failed'); } }), e => e.code === 'unreachable');
});

// ---- the endpoint ----

const ask = (body, { origin = 'https://www.openorbia.com', ip = '1.1.1.1', type = 'application/json', raw } = {}) => new Request('https://www.openorbia.com/api/lookup', {
  method: 'POST', body: raw ?? JSON.stringify(body), headers: { 'content-type': type, ...(origin ? { origin } : {}), 'cf-connecting-ip': ip, 'user-agent': `UA-${ip}` },
});
const env = () => ({ DB: createDb(), VOTE_SECRET: 'test-secret' });

test('endpoint: a good link answers 200 JSON that is never cached or sniffed', async () => {
  const { fetchImpl } = stub({ [API]: json(REPO), [AVATAR]: new Response(PNG) });
  const res = await handleLookup({ request: ask({ url: 'https://github.com/example/orbit-notes' }), env: env(), now: NOW, fetchImpl });
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type'), /^application\/json/);
  assert.equal(res.headers.get('cache-control'), 'no-store');
  assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
  const body = await res.json();
  assert.equal(body.ok, true);
  assert.equal(body.license, 'MIT');
  assert.deepEqual(body.topics, ['ai', 'notes', 'local-first']);
});

test('endpoint: a link that is already listed says so, even when the page itself cannot be read', async () => {
  const { TOOLS } = await import('../public/assets/tools.js');
  const t = TOOLS.find(x => x.repo && !x.repo.startsWith('web:'));
  const api = `https://api.github.com/repos/${t.repo}`;
  const { fetchImpl } = stub({ [api]: json({ message: 'Not Found' }, 404) });
  const res = await handleLookup({ request: ask({ url: `https://github.com/${t.repo}` }), env: env(), now: NOW, fetchImpl });
  const body = await res.json();
  assert.equal(body.ok, false);
  assert.deepEqual(body.already.listed, { name: t.name, href: `/tool/${t.slug}/`, where: 'tools' });
  const ok = await (await handleLookup({ request: ask({ url: 'https://github.com/example/orbit-notes' }, { ip: '2.2.2.2' }), env: env(), now: NOW, fetchImpl: stub({ [API]: json(REPO), [AVATAR]: new Response(PNG) }).fetchImpl })).json();
  assert.deepEqual(ok.already, { listed: null, submitted: null });
});

test('endpoint: refused links answer 400 without fetching anything', async () => {
  for (const url of ['http://orbit.example.com', 'https://127.0.0.1/', 'https://localhost/', 'https://[::1]/', 'https://printer.local/', 'https://db.internal/', '', 42]) {
    const { fetchImpl, calls } = stub({});
    const res = await handleLookup({ request: ask({ url }), env: env(), now: NOW, fetchImpl });
    assert.equal(res.status, 400, String(url));
    assert.equal((await res.json()).code, 'invalid_url');
    assert.equal(calls.length, 0);
  }
});

test('endpoint: only our own pages; not configured is 503; wrong type, big or broken bodies are refused', async () => {
  const { fetchImpl, calls } = stub({});
  assert.equal((await handleLookup({ request: ask({ url: 'https://a.example.com' }, { origin: 'https://evil.example' }), env: env(), now: NOW, fetchImpl })).status, 403);
  assert.equal((await handleLookup({ request: ask({ url: 'https://a.example.com' }, { origin: null }), env: env(), now: NOW, fetchImpl })).status, 403);
  assert.equal((await handleLookup({ request: ask({ url: 'https://a.example.com' }), env: {}, now: NOW, fetchImpl })).status, 503);
  assert.equal((await handleLookup({ request: ask({ url: 'https://a.example.com' }), env: { DB: createDb() }, now: NOW, fetchImpl })).status, 503);
  assert.equal((await handleLookup({ request: ask(null, { type: 'text/plain', raw: 'https://a.example.com' }), env: env(), now: NOW, fetchImpl })).status, 415);
  assert.equal((await handleLookup({ request: ask(null, { raw: '{oops' }), env: env(), now: NOW, fetchImpl })).status, 400);
  assert.equal((await handleLookup({ request: ask({ url: `https://a.example.com/${'x'.repeat(3000)}` }), env: env(), now: NOW, fetchImpl })).status, 400);
  assert.equal(calls.length, 0);
});

test(`endpoint: rate limited per visitor (${LOOKUP_LIMIT.max} an hour), with Retry-After, before anything is fetched`, async () => {
  const e = env();
  const { fetchImpl, calls } = stub({ 'https://a.example.com/': html('<title>A</title>') });
  for (let i = 1; i <= LOOKUP_LIMIT.max; i++) assert.equal((await handleLookup({ request: ask({ url: 'https://a.example.com/' }), env: e, now: NOW, fetchImpl })).status, 200, `lookup ${i}`);
  const over = await handleLookup({ request: ask({ url: 'https://a.example.com/' }), env: e, now: NOW, fetchImpl });
  assert.equal(over.status, 429);
  assert.ok(Number(over.headers.get('retry-after')) > 0);
  assert.equal(calls.length, LOOKUP_LIMIT.max);
  assert.equal((await handleLookup({ request: ask({ url: 'https://a.example.com/' }, { ip: '2.2.2.2' }), env: e, now: NOW, fetchImpl })).status, 200, 'another visitor has their own budget');
  const stored = e.DB.rows('SELECT key FROM rate_limits').map(r => r.key).join(' ');
  assert.ok(!stored.includes('1.1.1.1') && !stored.includes('UA-'), 'no raw IP or user agent is stored');
});

test('endpoint: lookup errors come back as JSON with a message that offers the form', async () => {
  const { fetchImpl } = stub({ [API]: json({}, 404) });
  const res = await handleLookup({ request: ask({ url: 'https://github.com/example/orbit-notes' }), env: env(), now: NOW, fetchImpl });
  assert.equal(res.status, 404);
  const body = await res.json();
  assert.equal(body.ok, false);
  assert.match(body.error, /fill in the form yourself/);
});

test('the Pages Function: POST only, and it hands the request to lib/lookup.js', () => {
  assert.equal(typeof onRequestPost, 'function');
  const res = onRequest();
  assert.equal(res.status, 405);
  assert.equal(res.headers.get('allow'), 'POST');
  const src = readFileSync(new URL('../functions/api/lookup.js', import.meta.url), 'utf8');
  assert.match(src, /handleLookup\(\{ request: ctx\.request, env: ctx\.env \}\)/);
});
