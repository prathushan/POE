import { json } from '@sveltejs/kit';
import pool from '$lib/server/db';

// Returns the signed-in user's own STANDALONE exempt solicitations — the legacy /
// Phase-1 records that were filed on their own, with no parent proposal. Same
// ownership rule as /api/filings/my-proposals (match by filer_user_id, or by the
// org identity for rows whose filer_user_id was never linked).
//   - default: APPROVED only
//   - ?all=1: every status
export const GET = async ({ locals, url }) => {
  const user = locals.user;
  if (!user) return json({ message: 'Not authenticated' }, { status: 401 });

  const all = url.searchParams.get('all') === '1' || url.searchParams.get('all') === 'true';

  try {
    const org = user.org_name || '';
    const result = await pool.query(
      `SELECT id, filer_user_id, filer_name, filer_cik, company_name, company_cik,
              contact_name, contact_email, subject, proposal_topic, memo_submitter,
              def14a_link, item_number, proxy_status, status, filing_type, proposal_id,
              pdf_s3_key, pdf_filename, created_at
         FROM filings
        WHERE filing_type = 'exempt_solicitation' AND proposal_id IS NULL
          AND (
                filer_user_id = $1
                OR (filer_user_id IS NULL AND $2 <> '' AND LOWER(TRIM(filer_name)) = LOWER(TRIM($2)))
              )
          AND LOWER(status) <> 'deleted'
          ${all ? '' : "AND LOWER(status) = 'approved'"}
        ORDER BY created_at DESC`,
      [user.id, org]
    );
    return json(result.rows);
  } catch (err) {
    console.log('MY-SOLICITATIONS ERROR:', err);
    return json({ message: 'Server error' }, { status: 500 });
  }
};
