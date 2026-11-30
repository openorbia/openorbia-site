// Who may use /admin/ and /api/admin/: checked on the server for every request, never only in the browser.
//
// Sign-in is Cloudflare Access (Zero Trust), set up in the Cloudflare dashboard in front of /admin/* and /api/admin/* (README.md,
// "Admin dashboard"). Access sends each signed-in request with a signed token in the Cf-Access-Jwt-Assertion header. This file does
// not trust that header just because it is there: it checks the token's RS256 signature against the team's public keys, its audience
// (the Access application's AUD tag), its issuer and its expiry, and then that the email in it is on the ADMIN_EMAILS allowlist. So a
// route that Access does not cover by mistake still refuses everyone.
//
// Settings (Pages environment variables, set per environment; none of them is a secret, and no secret is read here):
//   ACCESS_TEAM_DOMAIN   e.g. openorbia.cloudflareaccess.com
//   ACCESS_AUD           the Access application's Application Audience (AUD) tag
//   ADMIN_EMAILS         comma-separated allowlist, e.g. founder@example.com
//   ADMIN_DEV_EMAIL      local development only: honoured only when the request is to localhost, so `npm run dev` works without Access
//
// Anything missing means no one gets in (fail closed).

const enc = new TextEncoder();
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);
const KEY_CACHE_MS = 10 * 60 * 1000;
const REFETCH_MIN_MS = 30 * 1000;
const CLOCK_SKEW_S = 60;
const EMAIL_RE = /^[^\s@,]{1,64}@[^\s@,]{1,190}$/;
const TEAM_RE = /^[a-z0-9-]{1,63}\.cloudflareaccess\.com$/;

export const adminEmails = env => new Set(String(env?.ADMIN_EMAILS || '').split(',').map(s => s.trim().toLowerCase()).filter(s => EMAIL_RE.test(s)));

const b64urlBytes = s => {
  const b64 = s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4);
  const bin = atob(b64);
  return Uint8Array.from(bin, c => c.charCodeAt(0));
};
const b64urlJson = s => JSON.parse(new TextDecoder().decode(b64urlBytes(s)));

// The team's signing keys, cached per isolate. -> Map(kid -> CryptoKey)
let keyCache = { team: null, at: -Infinity, keys: new Map() };
export function resetKeyCache() { keyCache = { team: null, at: -Infinity, keys: new Map() }; }

async function fetchKeys(team, fetcher) {
  const res = await fetcher(`https://${team}/cdn-cgi/access/certs`, { cf: { cacheTtl: 300 } });
  if (!res.ok) throw new Error(`certs ${res.status}`);
  const { keys } = await res.json();
  const out = new Map();
  for (const jwk of Array.isArray(keys) ? keys : []) {
    if (jwk?.kty !== 'RSA' || typeof jwk.kid !== 'string') continue;
    out.set(jwk.kid, await crypto.subtle.importKey('jwk', { kty: 'RSA', n: jwk.n, e: jwk.e, alg: 'RS256', ext: true },
      { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']));
  }
  return out;
}

async function keyFor(team, kid, now, fetcher) {
  const fresh = keyCache.team === team && now - keyCache.at < KEY_CACHE_MS;
  if (fresh && keyCache.keys.has(kid)) return keyCache.keys.get(kid);
  // an unknown key id refetches (Access rotates its keys), but at most every 30 s, so made-up key ids cannot make every request fetch
  if (fresh && now - keyCache.at < REFETCH_MIN_MS) return null;
  keyCache = { team, at: now, keys: await fetchKeys(team, fetcher) };
  return keyCache.keys.get(kid) || null;
}

// -> the token's claims when it is valid for this team and audience, else null. Never throws.
export async function verifyAccessJwt(token, { team, aud, now = Date.now(), fetcher = fetch }) {
  try {
    if (typeof token !== 'string' || token.length > 8192) return null;
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const header = b64urlJson(parts[0]);
    if (header.alg !== 'RS256' || typeof header.kid !== 'string') return null;
    const key = await keyFor(team, header.kid, now, fetcher);
    if (!key) return null;
    const ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, b64urlBytes(parts[2]), enc.encode(`${parts[0]}.${parts[1]}`));
    if (!ok) return null;
    const claims = b64urlJson(parts[1]);
    const nowS = Math.floor(now / 1000);
    const auds = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
    if (!auds.includes(aud)) return null;
    if (claims.iss !== `https://${team}`) return null;
    if (typeof claims.exp !== 'number' || nowS > claims.exp + CLOCK_SKEW_S) return null;
    if (typeof claims.nbf === 'number' && nowS + CLOCK_SKEW_S < claims.nbf) return null;
    return claims;
  } catch {
    return null;
  }
}

// -> { ok: true, email } or { ok: false, status, code }
export async function authorizeAdmin(request, env, { now = Date.now(), fetcher = fetch } = {}) {
  const allow = adminEmails(env);
  if (!allow.size) return { ok: false, status: 503, code: 'admin_not_configured' };

  const host = new URL(request.url).hostname;
  const dev = String(env?.ADMIN_DEV_EMAIL || '').trim().toLowerCase();
  if (dev && LOCAL_HOSTS.has(host)) {
    return allow.has(dev) ? { ok: true, email: dev, dev: true } : { ok: false, status: 403, code: 'not_admin' };
  }

  const team = String(env?.ACCESS_TEAM_DOMAIN || '').trim().toLowerCase();
  const aud = String(env?.ACCESS_AUD || '').trim();
  if (!TEAM_RE.test(team) || !aud) return { ok: false, status: 503, code: 'admin_not_configured' };

  const token = request.headers.get('Cf-Access-Jwt-Assertion');
  if (!token) return { ok: false, status: 401, code: 'not_signed_in' };
  const claims = await verifyAccessJwt(token, { team, aud, now, fetcher });
  if (!claims) return { ok: false, status: 401, code: 'bad_token' };
  const email = typeof claims.email === 'string' ? claims.email.trim().toLowerCase() : '';
  if (!email || !allow.has(email)) return { ok: false, status: 403, code: 'not_admin' };
  return { ok: true, email };
}
