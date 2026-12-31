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
import { logEvent, alertSuspicious } from '$lib/server/audit';
import { recordFailure, failureCount } from '$lib/server/rateLimit';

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

    // Suspicious traffic: an unauthorized request to an admin endpoint (403 and
    // not an admin) — i.e. someone probing the admin API. Log each one, and
    // alert when an IP crosses a threshold within the window.
    if (p.startsWith('/api/admin/') && !p.startsWith('/api/admin/login')
        && !p.startsWith('/api/admin/logout') && response.status === 403
        && !event.locals.isAdmin) {
      const ip = event.getClientAddress();
      logEvent({ type: 'admin_access_denied', ip, path: p, detail: 'Unauthorized admin request' });
      recordFailure('susp:' + ip);
      if (failureCount('susp:' + ip, 15 * 60 * 1000) >= 10) alertSuspicious({ ip, path: p });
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

  // Content-Security-Policy on HTML pages. Allowlists exactly the external
  // resources the app loads (Google Tag Manager, the QR CDN, Google Fonts) and
  // blocks everything else; frame-ancestors/object-src/base-uri harden further.
  // 'unsafe-inline' is kept because SvelteKit hydration, Svelte scoped styles
  // and GTM all use inline script/style — the allowlist still prevents loading
  // off-list external scripts.
  if ((h.get('content-type') || '').includes('text/html')) {
    h.set('Content-Security-Policy', [
      "default-src 'self'",
      "script-src 'self' 'unsafe-inline' https://www.googletagmanager.com https://cdnjs.cloudflare.com https://www.google-analytics.com",
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
      "font-src 'self' https://fonts.gstatic.com data:",
      "img-src 'self' data: https:",
      "connect-src 'self' https://www.googletagmanager.com https://www.google-analytics.com https://analytics.google.com https://*.analytics.google.com https://*.google-analytics.com https://www.google.com https://www.googleadservices.com https://*.g.doubleclick.net",
      "frame-src https://www.googletagmanager.com",
      "frame-ancestors 'self'",
      "object-src 'none'",
      "base-uri 'self'",
      "form-action 'self'",
    ].join('; '));
  }

  return response;
}