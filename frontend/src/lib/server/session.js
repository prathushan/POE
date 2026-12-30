// Signed session cookies (HMAC-SHA256).
//
// Cookies are stored as `<base64url(json)>.<hmac>`. The HMAC is computed with
// SESSION_SECRET (server-only), so a cookie that is edited or hand-crafted fails
// verification and is treated as "not logged in". This closes the previous hole
// where hooks trusted any JSON.parse-able `user`/`admin` cookie.
import { createHmac, timingSafeEqual } from 'node:crypto';
import { json } from '@sveltejs/kit';
import { dev } from '$app/environment';
import { env } from '$env/dynamic/private';

// Must be set per environment in .env. The dev fallback keeps local running but
// is NOT secure — staging/prod MUST set their own SESSION_SECRET.
const SECRET = env.SESSION_SECRET || 'dev-insecure-change-me';

function hmac(payload) {
  return createHmac('sha256', SECRET).update(payload).digest('base64url');
}

// Encode an object into a signed cookie value.
export function signSession(obj) {
  const payload = Buffer.from(JSON.stringify(obj)).toString('base64url');
  return `${payload}.${hmac(payload)}`;
}

// Verify + decode a signed cookie value. Returns the object, or null if the
// cookie is missing, malformed, or the signature doesn't match.
export function readSession(cookie) {
  if (!cookie || typeof cookie !== 'string') return null;
  const dot = cookie.lastIndexOf('.');
  if (dot <= 0) return null;
  const payload = cookie.slice(0, dot);
  const mac = cookie.slice(dot + 1);
  const expected = hmac(payload);
  const a = Buffer.from(mac);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    return JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
  } catch {
    return null;
  }
}

// Standard cookie options for our session cookies. `secure` is on in prod builds
// (HTTPS) and off in local dev (HTTP) so the cookie isn't dropped on localhost.
export function sessionCookieOpts(maxAge) {
  return { path: '/', httpOnly: true, sameSite: 'lax', secure: !dev, maxAge };
}

// Guard for admin-only API endpoints. Usage at the top of a handler:
//   const denied = requireAdmin(locals); if (denied) return denied;
export function requireAdmin(locals) {
  if (!locals?.isAdmin) return json({ message: 'Forbidden' }, { status: 403 });
  return null;
}
