import { json } from '@sveltejs/kit';
import pool from '$lib/server/db';
import { submittedDateRequiredError } from '$lib/validateDates.js';
import fs from 'fs';
import path from 'path';

const UPLOAD_DIR = 'static/uploads';

// Save an optional replacement PDF; returns { key, filename } or nulls.
function saveFile(file) {
  if (!file || typeof file === 'string' || file.size === 0) return Promise.resolve({ key: null, filename: null });
  if (!fs.existsSync(UPLOAD_DIR)) fs.mkdirSync(UPLOAD_DIR, { recursive: true });
  const filename = Date.now() + '-' + file.name;
  const filepath = path.join(UPLOAD_DIR, filename);
  return file.arrayBuffer().then((buf) => {
    fs.writeFileSync(filepath, Buffer.from(buf));
    return { key: filepath.replace('static/', ''), filename };
  });
}

// Round-2 §7/§8: a filer edits one of their own submitted proposals.
// Updates in place (status unchanged) and reflects on the front end + admin.
export const POST = async ({ request, locals }) => {
  const user = locals.user;
  if (!user) return json({ message: 'Not authenticated' }, { status: 401 });

  try {
    const form = await request.formData();
    const id = form.get('id');
    if (!id) return json({ message: 'Missing proposal id' }, { status: 400 });

    // Ownership check — the filer, an admin, or (for rows never linked to a user id)
    // the org whose name matches. Consistent with /api/filings/my-proposals.
    const r = await pool.query(
      `SELECT filer_user_id, filer_name FROM filings WHERE id = $1 AND filing_type = 'proposal'`,
      [id]
    );
    const row = r.rows[0];
    if (!row) return json({ message: 'Proposal not found' }, { status: 404 });
    const org = (user.org_name || '').trim().toLowerCase();
    const owns = user.is_admin
      || (row.filer_user_id != null ? row.filer_user_id === user.id
          : org !== '' && (row.filer_name || '').trim().toLowerCase() === org);
    if (!owns) {
      return json({ message: 'Not your proposal' }, { status: 403 });
    }

    const company_name = form.get('company_name');
    const registrant_cik = form.get('registrant_cik');
    const proposal_topic = form.get('proposal_topic');
    const proposal_text = form.get('proposal_text') || null;
    const meeting_date = form.get('meeting_date') || null;
    const meeting_date_known = form.get('meeting_date_known') === 'true';
    const proxy_status = form.get('proxy_status') || null;
    const date_submitted_to_company = form.get('date_submitted_to_company') || null;
    if (!company_name || !registrant_cik || !proposal_topic) {
      return json({ message: 'Missing required proposal fields' }, { status: 400 });
    }
    const dateErr = submittedDateRequiredError(date_submitted_to_company, meeting_date);
    if (dateErr) return json({ message: dateErr }, { status: 400 });

    const primary = form.get('primary_file');
    const pdf = await saveFile(primary); // null key/filename when no new file uploaded

    await pool.query(
      `UPDATE filings
          SET company_name = $2::text, memo_submitter = $2::text, company_cik = $3,
              subject = $4::text, proposal_topic = $4::text, proposal_text = $5,
              meeting_date = $6, meeting_date_known = $7, proxy_status = $8,
              date_submitted_to_company = $9,
              pdf_s3_key = COALESCE($10, pdf_s3_key),
              pdf_filename = COALESCE($11, pdf_filename)
        WHERE id = $1`,
      [id, company_name, registrant_cik, proposal_topic, proposal_text,
       meeting_date, meeting_date_known, proxy_status, date_submitted_to_company, pdf.key, pdf.filename]
    );
    return json({ success: true });
  } catch (err) {
    console.log('UPDATE-PROPOSAL ERROR:', err);
    return json({ message: 'Server error' }, { status: 500 });
  }
};
