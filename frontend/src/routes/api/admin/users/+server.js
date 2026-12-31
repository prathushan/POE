import { json } from '@sveltejs/kit';
import pool from '$lib/server/db';

// Admin Portal → Users: list filer accounts so an admin can correct an
// organization CIK after sign-up (2.2 Add-on 3). Filers can't edit their own
// CIK; they email POE and the admin changes it here.
import { requireAdmin } from '$lib/server/session';
export const GET = async ({ setHeaders, locals }) => {
  const denied = requireAdmin(locals); if (denied) return denied;
  // Never serve a cached copy — the admin reloads this right after editing a CIK or
  // approving a change and must see the fresh values, not the page-load snapshot.
  setHeaders({ 'cache-control': 'no-store' });
  try {
    // Per-account filing tallies via a LATERAL subquery, using the SAME ownership
    // rule + split as the filer's own Account Settings page (so the admin sees the
    // identical "N proposals · M solicitations" the filer sees):
    //   proposals     = filing_type 'proposal' (all statuses)
    //   solicitations = standalone exempt_solicitation (proposal_id IS NULL), not deleted
    // Ownership = filer_user_id match, or (legacy) a filer_name that equals the org name.
    const result = await pool.query(`
      SELECT
        u.id,
        u.org_name,
        u.cik,
        u.email,
        u.contact_name,
        u.verified,
        u.suspended,
        u.created_at,
        to_char(u.created_at, 'MM/DD/YYYY') AS registered,
        u.newsletter_opt_in,
        u.pending_org_name,
        u.pending_cik,
        u.cik_updated_by,
        to_char(u.cik_updated_at, 'MM/DD/YYYY, HH12:MI AM') AS cik_updated_at,
        c.proposal_count,
        c.solicitation_count,
        (c.proposal_count + c.solicitation_count) AS filing_count
      FROM users u
      LEFT JOIN LATERAL (
        SELECT
          COUNT(*) FILTER (WHERE f.filing_type = 'proposal')::int AS proposal_count,
          COUNT(*) FILTER (WHERE f.filing_type = 'exempt_solicitation'
                             AND f.proposal_id IS NULL
                             AND LOWER(f.status) <> 'deleted')::int AS solicitation_count
        FROM filings f
        WHERE ( f.filer_user_id = u.id
                OR (f.filer_user_id IS NULL AND COALESCE(u.org_name, '') <> ''
                    AND LOWER(TRIM(f.filer_name)) = LOWER(TRIM(u.org_name))) )
      ) c ON true
      ORDER BY u.created_at DESC
    `);
    return json(result.rows);
  } catch (err) {
    console.log('ADMIN USERS LIST ERROR:', err);
    return json({ message: 'Server error' }, { status: 500 });
  }
};
