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
              newsletter_opt_in,
              pending_org_name, pending_cik, pending_email
         FROM users WHERE id = $1`,
      [sessionUser.id]
    )).rows[0];

    if (!u) throw redirect(302, '/login');

    // Both counts in one query (one DB round-trip) so the page loads faster.
    // Proposals: same ownership rule as /api/filings/my-proposals (all statuses).
    // Solicitations: standalone exempt-solicitation (legacy) records, excluding deleted.
    const org = u.org_name || '';
    const counts = (await pool.query(
      `SELECT
         COUNT(*) FILTER (WHERE filing_type = 'proposal')::int AS proposal_count,
         COUNT(*) FILTER (WHERE filing_type = 'exempt_solicitation' AND proposal_id IS NULL AND LOWER(status) <> 'deleted')::int AS solicitation_count
       FROM filings
       WHERE ( filer_user_id = $1
               OR (filer_user_id IS NULL AND $2 <> '' AND LOWER(TRIM(filer_name)) = LOWER(TRIM($2))) )`,
      [u.id, org]
    )).rows[0];
    const filingCount = counts.proposal_count;
    const solicitationCount = counts.solicitation_count;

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
        newsletter_opt_in: u.newsletter_opt_in,
        filing_count: filingCount,
        solicitation_count: solicitationCount,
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
