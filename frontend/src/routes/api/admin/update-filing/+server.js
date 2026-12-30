import { json } from '@sveltejs/kit';
import pool from '$lib/server/db';
import { submittedDateError } from '$lib/validateDates.js';
import { normalizeCik } from '$lib/cik.js';

import { requireAdmin } from '$lib/server/session';
export const POST = async ({ request, locals }) => {
  const denied = requireAdmin(locals); if (denied) return denied;
  try {
    const data = await request.json();

    const dateErr = submittedDateError(data.date_submitted_to_company, data.meeting_date);
    if (dateErr) return json({ message: dateErr }, { status: 400 });

    // Registrant CIK: validate + zero-pad (blank allowed on a filing edit).
    const cikRes = normalizeCik(data.company_cik, { allowBlank: true });
    if (cikRes.error) return json({ message: `Registrant CIK: ${cikRes.error}` }, { status: 400 });
    const newCik = cikRes.value; // 10-digit string or null
    data.company_cik = newCik;

    // Filer CIK (the shareholder/filer's own CIK, shown publicly on the proposal):
    // validate + zero-pad, blank allowed. Admins edit this from the proposal view so
    // a published filing can be corrected without touching the filer's account.
    const filerCikRes = normalizeCik(data.filer_cik, { allowBlank: true });
    if (filerCikRes.error) return json({ message: `Filer CIK: ${filerCikRes.error}` }, { status: 400 });
    data.filer_cik = filerCikRes.value; // 10-digit string or null

    // Snapshot the current CIK so a change can be logged with who/when.
    const cur = await pool.query('SELECT company_cik FROM filings WHERE id = $1', [data.id]);
    const oldCik = (cur.rows[0]?.company_cik || '').trim() || null;
    const cikChanged = (oldCik || '') !== (newCik || '');
    const changedBy = (data.changed_by ? String(data.changed_by) : '').slice(0, 255) || null;

    // await pool.query(
    //   `UPDATE filings SET
    //     memo_submitter = $1,
    //     company_name = $2,
    //     company_cik = $3,
    //     def14a_link = $4,
    //     item_number = $5,
    //     contact_name = $6
    //   WHERE id = $7`,
    //   [
    //     data.memo_submitter,
    //     data.company_name,
    //     data.company_cik,
    //     data.def14a_link,
    //     data.item_number,
    //     data.contact_name,
    //     data.id
    //   ]
    // );
// Legacy exempt fields + proposal fields. saveEdit() posts the whole filing
// object, so every column is set from its current (possibly edited) value.
// Nullify an empty meeting_date so the DATE cast doesn't fail.
const meetingDate = data.meeting_date && String(data.meeting_date).trim() ? data.meeting_date : null;
// Empty date → NULL so the DATE cast doesn't fail (same as meeting_date).
const submittedToCompany = data.date_submitted_to_company && String(data.date_submitted_to_company).trim() ? data.date_submitted_to_company : null;
await pool.query(
  `UPDATE filings SET
    memo_submitter = $1,
    company_name = $2,
    company_cik = $3,
    def14a_link = $4,
    item_number = $5,
    contact_name = $6,
    subject = $7,
    proposal_topic = $8,
    proposal_text = $9,
    meeting_date = $10,
    meeting_date_known = $11,
    proxy_status = $12,
    date_submitted_to_company = $13,
    filer_name = $14,
    filer_cik = $15
  WHERE id = $16`,
  [
    data.memo_submitter,
    data.company_name,
    data.company_cik,
    data.def14a_link,
    data.item_number,
    data.contact_name,
    data.subject,
    data.proposal_topic,
    data.proposal_text || null,
    meetingDate,
    data.meeting_date_known ?? false,
    data.proxy_status || null,
    submittedToCompany,
    (data.filer_name ?? '').toString().trim() || null,
    data.filer_cik,
    data.id
  ]
);

    // Audit trail for a registrant-CIK change: stamp who/when on the filing and
    // keep the previous value in the change log.
    if (cikChanged) {
      await pool.query(
        'UPDATE filings SET cik_updated_by = $1, cik_updated_at = CURRENT_TIMESTAMP WHERE id = $2',
        [changedBy, data.id]
      );
      await pool.query(
        `INSERT INTO cik_change_log (entity_type, entity_id, old_cik, new_cik, changed_by)
         VALUES ('filing', $1, $2, $3, $4)`,
        [data.id, oldCik, newCik, changedBy]
      );
    }

    // Opt-in: push this proposal's filer identity (name + CIK) back to the filer's
    // account AND all their other proposals, so the admin doesn't have to edit each
    // one. Only for a proposal linked to an account (filer_user_id).
    let propagated = 0;
    if (data.propagate_filer === true) {
      const link = await pool.query('SELECT filer_user_id FROM filings WHERE id = $1', [data.id]);
      const filerUserId = link.rows[0]?.filer_user_id;
      if (filerUserId) {
        const newFilerName = (data.filer_name ?? '').toString().trim() || null;
        const newFilerCik = data.filer_cik; // already normalised above
        // Account becomes the matching source of truth.
        await pool.query(
          'UPDATE users SET org_name = COALESCE($1, org_name), cik = $2 WHERE id = $3',
          [newFilerName, newFilerCik, filerUserId]
        );
        // Every proposal by this filer gets the same name + CIK.
        const r = await pool.query(
          'UPDATE filings SET filer_name = $1, filer_cik = $2 WHERE filer_user_id = $3',
          [newFilerName, newFilerCik, filerUserId]
        );
        propagated = r.rowCount;
      }
    }

    return json({ success: true, propagated });

  } catch (err) {
    console.log(err);

    return json(
      { message: 'Server error' },
      { status: 500 }
    );
  }
};
