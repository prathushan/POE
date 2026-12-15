import { json } from '@sveltejs/kit';
import pool from '$lib/server/db';
import {
  subscribeToPoeWeekly,
  unsubscribeFromPoeWeekly,
  getPoeWeeklyStatus,
  mailchimpConfigured,
} from '$lib/server/mailchimp';

// Self-serve POE Weekly newsletter control for the signed-in user.
//   GET  -> current subscription state (read live from Mailchimp when possible,
//           reconciling the stored flag so an unsubscribe via an email link shows here)
//   POST { subscribe: true|false } -> subscribe or unsubscribe, and persist the flag

async function currentUser(locals) {
  const su = locals.user;
  if (!su) return null;
  return (await pool.query(
    'SELECT id, email, org_name, contact_name, newsletter_opt_in FROM users WHERE id = $1',
    [su.id]
  )).rows[0] || null;
}

export const GET = async ({ locals }) => {
  const user = await currentUser(locals);
  if (!user) return json({ message: 'Not authenticated' }, { status: 401 });

  // Fall back to the stored flag when Mailchimp isn't configured or is unreachable.
  if (!mailchimpConfigured()) {
    return json({ subscribed: !!user.newsletter_opt_in, source: 'stored', configured: false });
  }
  try {
    const status = await getPoeWeeklyStatus(user.email); // 'subscribed' | ... | null
    const subscribed = status === 'subscribed';
    // Reconcile the stored flag if it drifted (e.g. unsubscribed via an email link).
    if (!!user.newsletter_opt_in !== subscribed) {
      await pool.query('UPDATE users SET newsletter_opt_in = $1 WHERE id = $2', [subscribed, user.id]);
    }
    return json({ subscribed, source: 'mailchimp', configured: true });
  } catch (e) {
    console.error('[mailchimp] status read failed:', e?.message || e);
    return json({ subscribed: !!user.newsletter_opt_in, source: 'stored', configured: true });
  }
};

export const POST = async ({ request, locals }) => {
  const user = await currentUser(locals);
  if (!user) return json({ message: 'Not authenticated' }, { status: 401 });

  let body;
  try { body = await request.json(); } catch { return json({ message: 'Bad request' }, { status: 400 }); }
  const subscribe = body.subscribe === true;

  if (!mailchimpConfigured()) {
    // No Mailchimp wired up (e.g. a dev box) — still record the preference locally.
    await pool.query(
      `UPDATE users SET newsletter_opt_in = $1,
         newsletter_opt_in_at = CASE WHEN $1 THEN CURRENT_TIMESTAMP ELSE newsletter_opt_in_at END
       WHERE id = $2`,
      [subscribe, user.id]
    );
    return json({ success: true, subscribed: subscribe, sent: false });
  }

  try {
    if (subscribe) {
      const r = await subscribeToPoeWeekly({
        email: user.email, contactName: user.contact_name, orgName: user.org_name,
      });
      if (!r.ok && r.compliance) {
        // Previously unsubscribed or permanently removed — Mailchimp won't let us
        // re-add this address via the API; the person has to opt back in themselves.
        return json({
          success: false, subscribed: false, compliance: true,
          message: 'This email was previously removed from our mailing list, so it can’t be re-subscribed automatically. Please contact POE at contact@proxyopenexchange.org to be added back.',
        }, { status: 409 });
      }
      await pool.query(
        'UPDATE users SET newsletter_opt_in = true, newsletter_opt_in_at = CURRENT_TIMESTAMP WHERE id = $1',
        [user.id]
      );
      return json({ success: true, subscribed: true });
    } else {
      if (body.reason) console.log(`[newsletter] unsubscribe (user ${user.id}) reason: ${String(body.reason).slice(0, 80)}`);
      await unsubscribeFromPoeWeekly(user.email);
      await pool.query('UPDATE users SET newsletter_opt_in = false WHERE id = $1', [user.id]);
      return json({ success: true, subscribed: false });
    }
  } catch (e) {
    console.error('[mailchimp] newsletter toggle failed:', e?.message || e);
    return json({ message: 'Could not update your newsletter preference. Please try again.' }, { status: 502 });
  }
};
