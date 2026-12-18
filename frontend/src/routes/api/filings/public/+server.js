// import { json } from '@sveltejs/kit';
// import { db } from '$lib/server/db';

// export const GET = async () => {
//   try {
//     const [rows] = await db.execute(`
//       SELECT 
//         id,
//         accession_number,
//         company_name,
//         company_cik,
//         filer_name,
//         filer_cik,
//         def14a_link,
//         item_number,
//         contact_name,
//         contact_email,
//         pdf_s3_key,
//         pdf_filename,
//         subject,
//         description,
//         created_at,
//         status
//       FROM filings
//       WHERE LOWER(status) = 'approved'
//       ORDER BY created_at DESC
//     `);

//     return json(rows);

//   } catch (err) {
//     console.log('PUBLIC API ERROR:', err);
//     return json({ message: 'Server error' }, { status: 500 });
//   }
// };

import { json } from '@sveltejs/kit';
import pool from '$lib/server/db';

export const GET = async ({ setHeaders }) => {
  setHeaders({ 'cache-control': 'no-store' });
  try {
    // filer_verified reflects the filer account's CURRENT verification status
    // (live join on filer_user_id), so when an admin verifies a filer it shows on
    // all their already-published proposals without re-saving each one.
    const result = await pool.query(`
      SELECT
        f.id,
        f.accession_number,
        f.filing_type,
        f.proposal_id,
        f.company_name,
        f.company_cik,
        f.filer_user_id,
        f.filer_name,
        f.filer_cik,
        f.def14a_link,
        f.item_number,
        f.contact_name,
        f.contact_email,
        f.memo_submitter,
        f.pdf_s3_key,
        f.pdf_filename,
        f.subject,
        f.description,
        f.proposal_topic,
        f.proposal_text,
        to_char(f.meeting_date, 'YYYY-MM-DD') AS meeting_date,
        f.meeting_date_known,
        f.proxy_status,
        to_char(f.date_submitted_to_company, 'YYYY-MM-DD') AS date_submitted_to_company,
        f.exclusion_basis,
        to_char(f.notice_date, 'YYYY-MM-DD') AS notice_date,
        f.company_letter_pdf_s3_key,
        f.company_letter_pdf_filename,
        f.response_pdf_s3_key,
        f.response_pdf_filename,
        f.has_no_action,
        f.has_exempt_solicitation,
        f.proxy_preview_url,
        f.created_at,
        f.status,
        (f.filer_verified OR COALESCE(u.verified, false)) AS filer_verified
      FROM filings f
      LEFT JOIN users u ON u.id = f.filer_user_id
      WHERE LOWER(f.status) = 'approved'
      ORDER BY f.created_at DESC
    `);

    return json(result.rows);

  } catch (err) {
    console.log('PUBLIC API ERROR:', err);
    return json({ message: 'Server error' }, { status: 500 });
  }
};