import { json } from '@sveltejs/kit';
import { subscribeToPoeWeekly, mailchimpConfigured } from '$lib/server/mailchimp';

// Add-on 2 (Option B): the site's own POE Weekly sign-up field (home sidebar +
// footer) posts here with { email }. We subscribe the address to the Proxy Open
// Exchange audience tagged POE Weekly — the same contact a checkbox sign-up makes —
// and the page shows an inline confirmation without leaving the site.
//
// This path skips Mailchimp's own reCAPTCHA, so it is protected by a honeypot
// field and a per-IP rate limit.

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

// In-memory IP rate limit: 5 sign-ups per IP per hour (single-instance server).
const WINDOW_MS = 60 * 60 * 1000;
const MAX_PER_WINDOW = 5;
const hits = new Map(); // ip -> number[] (timestamps)
function rateLimited(ip) {
  const now = Date.now();
  const recent = (hits.get(ip) || []).filter((t) => now - t < WINDOW_MS);
  if (recent.length >= MAX_PER_WINDOW) { hits.set(ip, recent); return true; }
  recent.push(now);
  hits.set(ip, recent);
  return false;
}

export const POST = async ({ request, getClientAddress }) => {
  try {
    const body = await request.json().catch(() => ({}));
    const email = String(body.email || '').trim();
    // Honeypot: a real person leaves this empty; a bot fills it. If filled, pretend
    // success and do nothing — never reveal it's a trap.
    const honeypot = String(body.website || '').trim();
    if (honeypot) return json({ success: true });

    if (!EMAIL_RE.test(email)) {
      return json({ message: 'Please enter a valid email address.' }, { status: 400 });
    }

    let ip = 'unknown';
    try { ip = getClientAddress(); } catch {}
    if (rateLimited(ip)) {
      return json({ message: 'Too many sign-ups from this connection. Please try again later.' }, { status: 429 });
    }

    if (!mailchimpConfigured()) {
      console.warn('[newsletter] standalone subscribe but MAILCHIMP_API_KEY not set:', email);
      return json({ success: true, sent: false });
    }

    try {
      const r = await subscribeToPoeWeekly({ email });
      // Previously-unsubscribed address: Mailchimp won't resubscribe via API. Show
      // success anyway (don't surface it) — the person asked to join.
      return json({ success: true, compliance: !!(r && r.compliance) });
    } catch (e) {
      console.error('[newsletter] standalone subscribe failed:', e?.message || e);
      return json({ message: 'Something went wrong. Please try again in a moment.' }, { status: 502 });
    }
  } catch (err) {
    console.log('NEWSLETTER SUBSCRIBE ERROR:', err);
    return json({ message: 'Server error' }, { status: 500 });
  }
};
