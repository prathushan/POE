import { redirect } from '@sveltejs/kit';
import pool from '$lib/server/db';

// Account Settings page. Signed-in users only. Loads the full account record
// (more than the session cookie carries: verified, created_at, notification
// prefs, pending org-review values) plus a count of the org's filings.
export const load = async ({ locals }) => {
  const sessionUser = locals.user;
  if (!sessionUser) throw redirect(302, '/login');

  try {
    const u = (await pool.query(
      `SELECT id, org_name, cik, email, contact_name, verified, created_at,
              notify_approval, notify_proxy_reminder, notify_attachment_removed,
              pending_org_name, pending_cik, pending_email
         FROM users WHERE id = $1`,
      [sessionUser.id]
    )).rows[0];

    if (!u) throw redirect(302, '/login');

    // Count the org's own proposals (same ownership rule as /api/filings/my-proposals).
    const org = u.org_name || '';
    const filingCount = (await pool.query(
      `SELECT COUNT(*)::int AS n FROM filings
        WHERE filing_type = 'proposal'
          AND ( filer_user_id = $1
                OR (filer_user_id IS NULL AND $2 <> '' AND LOWER(TRIM(filer_name)) = LOWER(TRIM($2))) )`,
      [u.id, org]
    )).rows[0].n;

    const email = u.email || '';
    const emailDomain = email.includes('@') ? email.split('@').pop() : '';

    return {
      account: {
        id: u.id,
        org_name: u.org_name,
        cik: u.cik,
        email: u.email,
        email_domain: emailDomain,
        contact_name: u.contact_name,
        verified: u.verified,
        created_at: u.created_at,
        filing_count: filingCount,
        notify_approval: u.notify_approval,
        notify_proxy_reminder: u.notify_proxy_reminder,
        notify_attachment_removed: u.notify_attachment_removed,
        // pending admin-review values (shown as "under review" when present)
        pending_org_name: u.pending_org_name,
        pending_cik: u.pending_cik,
        pending_email: u.pending_email,
      },
    };
  } catch (err) {
    if (err?.status === 302) throw err; // re-throw redirects
    console.log('ACCOUNT LOAD ERROR:', err);
    throw redirect(302, '/login');
  }
};

export const prerender = false;
