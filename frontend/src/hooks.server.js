// export async function handle({ event, resolve }) {
//   const cookie = event.cookies.get('user');
 
//   if (cookie) {
//     try {
//       event.locals.user = JSON.parse(cookie);
//     } catch {
//       event.locals.user = null;
//     }
//   } else {
//     event.locals.user = null;
//   }
 
//   return resolve(event);
//}

import { readSession } from '$lib/server/session';
import { logEvent } from '$lib/server/audit';

export async function handle({ event, resolve }) {
  // Verify the signed `user` cookie. A tampered/forged cookie fails the HMAC
  // check and readSession returns null (treated as logged out).
  event.locals.user = readSession(event.cookies.get('user'));

  // Server-side admin session (set by /api/admin/login), also signed. Kept
  // separate from the filer `user` so the admin isn't treated as a filer.
  const admin = readSession(event.cookies.get('admin'));
  event.locals.admin = admin && admin.id ? admin : null;
  event.locals.isAdmin = !!event.locals.admin;

  const response = await resolve(event);

  // Audit trail: log every successful admin mutation (any POST to /api/admin/*,
  // except the auth endpoints which log themselves). Future-proof — new admin
  // endpoints are captured automatically with no extra code.
  try {
    const p = event.url.pathname;
    if (event.request.method === 'POST' && p.startsWith('/api/admin/')
        && !p.startsWith('/api/admin/login') && !p.startsWith('/api/admin/logout')
        && event.locals.isAdmin && response.status < 400) {
      await logEvent({
        type: 'admin_action',
        actor: event.locals.admin?.username,
        actorId: event.locals.admin?.id,
        ip: event.getClientAddress(),
        path: p,
      });
    }
  } catch { /* never break the response on an audit failure */ }

  // Baseline security headers on every response.
  const h = response.headers;
  h.set('X-Content-Type-Options', 'nosniff');            // no MIME sniffing
  h.set('X-Frame-Options', 'SAMEORIGIN');                // clickjacking: don't allow framing by other sites
  h.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  h.set('Permissions-Policy', 'geolocation=(), microphone=(), camera=()');
  if (event.url.protocol === 'https:') {
    h.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains'); // HSTS (prod/https only)
  }

  return response;
}