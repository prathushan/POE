// Mailchimp Marketing API — adds a sign-up to the "Proxy Open Exchange" audience,
// tagged "POE Weekly" (the list the Friday digest is sent to). Server-side only:
// the API key lives in MAILCHIMP_API_KEY and never reaches the browser.
//
// Per the 2.2 brief (Ryon, Dec 11 2026): single opt-in audience, us9 data centre.
// PUT (upsert) keyed on the MD5 of the lowercased email is idempotent, so a retry
// or an already-present contact never produces a duplicate.
import crypto from 'node:crypto';
import { env } from '$env/dynamic/private';

const DC = 'us9';
const LIST_ID = '704ebd1efd';
const TAG = 'POE Weekly';

// True when the API key is present. Callers skip the Mailchimp step (and log) when false.
export function mailchimpConfigured() {
  return !!env.MAILCHIMP_API_KEY;
}

// Upsert a subscriber and apply the POE Weekly tag.
// Returns { ok: true } on success.
// Returns { ok: false, compliance: true } for a previously-unsubscribed contact
//   (Mailchimp 400 "Member In Compliance State") — a soft failure: do not retry,
//   do not surface to the user.
// Throws on any other failure so the caller can queue a retry (newsletter_sync_pending).
export async function subscribeToPoeWeekly({ email, contactName = '', orgName = '' }) {
  const KEY = env.MAILCHIMP_API_KEY;
  if (!KEY) throw new Error('MAILCHIMP_API_KEY is not set');

  const addr = String(email || '').trim().toLowerCase();
  if (!addr) throw new Error('email is required');

  const hash = crypto.createHash('md5').update(addr).digest('hex');
  // Only FNAME + MMERGE6 (Organization) are available on this audience.
  const [first = ''] = String(contactName || '').trim().split(/\s+/);

  const res = await fetch(
    `https://${DC}.api.mailchimp.com/3.0/lists/${LIST_ID}/members/${hash}?skip_merge_validation=true`,
    {
      method: 'PUT',
      headers: {
        Authorization: 'Basic ' + Buffer.from(`anystring:${KEY}`).toString('base64'),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        email_address: addr,
        status_if_new: 'subscribed', // audience is single opt-in
        status: 'subscribed',
        merge_fields: { FNAME: first, MMERGE6: orgName || '' },
        tags: [TAG],
      }),
    }
  );

  if (res.ok) return { ok: true };

  const bodyText = await res.text().catch(() => '');
  // Addresses Mailchimp won't re-subscribe via the API: a previously-unsubscribed
  // contact ("Member In Compliance State") or a permanently-deleted / "forgotten"
  // one ("cannot be re-imported"). Both are soft failures — the person must
  // re-subscribe through a Mailchimp form; we never hard-fail the caller.
  if (res.status === 400 && /compliance state|forgotten email|cannot be re-imported|permanently deleted/i.test(bodyText)) {
    return { ok: false, compliance: true };
  }
  throw new Error(`Mailchimp ${res.status}: ${bodyText}`);
}

function memberUrl(email) {
  const hash = crypto.createHash('md5').update(String(email || '').trim().toLowerCase()).digest('hex');
  return `https://${DC}.api.mailchimp.com/3.0/lists/${LIST_ID}/members/${hash}`;
}
function authHeader(KEY) {
  return 'Basic ' + Buffer.from(`anystring:${KEY}`).toString('base64');
}

// Unsubscribe the address from the audience (sets Mailchimp status "unsubscribed").
// A 404 means they were never a member — treat as already-unsubscribed (ok).
export async function unsubscribeFromPoeWeekly(email) {
  const KEY = env.MAILCHIMP_API_KEY;
  if (!KEY) throw new Error('MAILCHIMP_API_KEY is not set');
  const res = await fetch(memberUrl(email), {
    method: 'PATCH',
    headers: { Authorization: authHeader(KEY), 'Content-Type': 'application/json' },
    body: JSON.stringify({ status: 'unsubscribed' }),
  });
  if (res.ok) return { ok: true };
  if (res.status === 404) return { ok: true, notMember: true };
  throw new Error(`Mailchimp ${res.status}: ${await res.text().catch(() => '')}`);
}

// Read the address's current status in the audience: 'subscribed' | 'unsubscribed'
// | 'pending' | 'cleaned', or null if it isn't in the audience at all.
export async function getPoeWeeklyStatus(email) {
  const KEY = env.MAILCHIMP_API_KEY;
  if (!KEY) throw new Error('MAILCHIMP_API_KEY is not set');
  const res = await fetch(memberUrl(email), { headers: { Authorization: authHeader(KEY) } });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Mailchimp ${res.status}: ${await res.text().catch(() => '')}`);
  const d = await res.json();
  return d.status || null;
}
