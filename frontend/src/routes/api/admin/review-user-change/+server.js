import { json } from '@sveltejs/kit';
import pool from '$lib/server/db';

// Approve or reject a filer's pending Organization name / CIK change.
// Filers submit these from Account Settings; they're held in pending_org_name /
// pending_cik until an admin reviews them here.
//   approve -> apply the pending values to the live account, mark it verified,
//              clear the pending flags, and log any CIK change (who/when + old value)
//   reject  -> discard the pending values; the live account is unchanged
import { requireAdmin } from '$lib/server/session';
export const POST = async ({ request, locals }) => {
  const denied = requireAdmin(locals); if (denied) return denied;
  try {
    const { id, action, field, changed_by } = await request.json();
    if (!id) return json({ message: 'Missing user id' }, { status: 400 });
    if (!['approve', 'reject', 'verify', 'unverify'].includes(action)) {
      return json({ message: 'action must be "approve", "reject", "verify" or "unverify"' }, { status: 400 });
    }

    const cur = (await pool.query(
      'SELECT cik, org_name, pending_cik, pending_org_name, verified FROM users WHERE id = $1',
      [id]
    )).rows[0];
    if (!cur) return json({ message: 'User not found' }, { status: 404 });

    // Mark an account verified without any pending change (the admin vouches that
    // the account's current CIK is correct). Used for accounts whose CIK wasn't in
    // the registry at sign-up and so sit at "Pending".
    if (action === 'verify') {
      if (cur.verified) return json({ success: true, action: 'verify', already: true });
      await pool.query('UPDATE users SET verified = true WHERE id = $1', [id]);
      return json({ success: true, action: 'verify' });
    }

    // Revert a verified account back to Pending (e.g. verified by mistake).
    if (action === 'unverify') {
      if (!cur.verified) return json({ success: true, action: 'unverify', already: true });
      await pool.query('UPDATE users SET verified = false WHERE id = $1', [id]);
      return json({ success: true, action: 'unverify' });
    }

    // approve/reject can be scoped to one field ('org_name' | 'cik') so the admin
    // can accept the name change but reject the CIK change (or vice-versa). With no
    // field, both are acted on together (backward compatible).
    const scope = field === 'org_name' || field === 'cik' ? field : 'both';
    const orgPending = cur.pending_org_name != null;
    const cikPending = cur.pending_cik != null;
    const touchOrg = (scope === 'both' || scope === 'org_name') && orgPending;
    const touchCik = (scope === 'both' || scope === 'cik') && cikPending;
    if (!touchOrg && !touchCik) return json({ message: 'No pending change to review.' }, { status: 400 });

    if (action === 'reject') {
      // Discard only the targeted pending field(s); the other request (if any) stays.
      await pool.query(
        `UPDATE users SET
           pending_org_name = CASE WHEN $2 THEN NULL ELSE pending_org_name END,
           pending_cik      = CASE WHEN $3 THEN NULL ELSE pending_cik END
         WHERE id = $1`,
        [id, touchOrg, touchCik]
      );
      return json({ success: true, action: 'reject', field: scope });
    }

    // approve
    const by = (changed_by ? String(changed_by) : '').slice(0, 255) || null;
    const oldCik = (cur.cik || '').trim() || null;
    const newCik = touchCik ? cur.pending_cik : cur.cik;
    const cikChanged = touchCik && (oldCik || '') !== ((cur.pending_cik || '').trim() || '');

    // Apply the targeted pending value(s) -> live and clear them. Verification is
    // tied to the CIK, so only a CIK approval marks the account verified; approving
    // a name-only change leaves the verified status as-is.
    await pool.query(
      `UPDATE users SET
         org_name = CASE WHEN $2 THEN COALESCE(pending_org_name, org_name) ELSE org_name END,
         cik      = CASE WHEN $3 THEN COALESCE(pending_cik, cik) ELSE cik END,
         verified = CASE WHEN $3 THEN true ELSE verified END,
         pending_org_name = CASE WHEN $2 THEN NULL ELSE pending_org_name END,
         pending_cik      = CASE WHEN $3 THEN NULL ELSE pending_cik END,
         cik_updated_by = CASE WHEN $4 THEN $5 ELSE cik_updated_by END,
         cik_updated_at = CASE WHEN $4 THEN CURRENT_TIMESTAMP ELSE cik_updated_at END
       WHERE id = $1`,
      [id, touchOrg, touchCik, cikChanged, by]
    );

    if (cikChanged) {
      await pool.query(
        `INSERT INTO cik_change_log (entity_type, entity_id, old_cik, new_cik, changed_by)
         VALUES ('user', $1, $2, $3, $4)`,
        [id, oldCik, (newCik || '').trim() || null, by]
      );
    }

    // Propagate the approved identity to the filer's published filings — same
    // source-of-truth rule as a direct admin edit, so their public proposals reflect
    // the change. Only the approved field is overwritten.
    const prop = await pool.query(
      `UPDATE filings SET
         filer_name = CASE WHEN $2 THEN $3 ELSE filer_name END,
         filer_cik  = CASE WHEN $4 THEN $5 ELSE filer_cik END
       WHERE filer_user_id = $1`,
      [id, touchOrg, touchOrg ? cur.pending_org_name : null, touchCik, touchCik ? cur.pending_cik : null]
    );

    return json({ success: true, action: 'approve', field: scope, cik: (newCik || '').trim() || null, synced: prop.rowCount });
  } catch (err) {
    console.log('ADMIN REVIEW-USER-CHANGE ERROR:', err);
    return json({ message: 'Server error' }, { status: 500 });
  }
};
