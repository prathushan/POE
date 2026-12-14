import { json } from '@sveltejs/kit';
import pool from '$lib/server/db';

// Approve or reject a filer's pending Organization name / CIK change.
// Filers submit these from Account Settings; they're held in pending_org_name /
// pending_cik until an admin reviews them here.
//   approve -> apply the pending values to the live account, mark it verified,
//              clear the pending flags, and log any CIK change (who/when + old value)
//   reject  -> discard the pending values; the live account is unchanged
export const POST = async ({ request }) => {
  try {
    const { id, action, changed_by } = await request.json();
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

    const hasPending = cur.pending_cik != null || cur.pending_org_name != null;
    if (!hasPending) return json({ message: 'No pending change to review.' }, { status: 400 });

    if (action === 'reject') {
      await pool.query(
        'UPDATE users SET pending_org_name = NULL, pending_cik = NULL WHERE id = $1',
        [id]
      );
      return json({ success: true, action: 'reject' });
    }

    // approve
    const by = (changed_by ? String(changed_by) : '').slice(0, 255) || null;
    const oldCik = (cur.cik || '').trim() || null;
    const newCik = cur.pending_cik != null ? cur.pending_cik : cur.cik;
    const cikChanged = cur.pending_cik != null && (oldCik || '') !== ((newCik || '').trim() || '');

    // Apply pending -> live, verify the account, clear the pending flags.
    await pool.query(
      `UPDATE users SET
         org_name = COALESCE(pending_org_name, org_name),
         cik = COALESCE(pending_cik, cik),
         verified = true,
         pending_org_name = NULL,
         pending_cik = NULL,
         cik_updated_by = CASE WHEN $2 THEN $3 ELSE cik_updated_by END,
         cik_updated_at = CASE WHEN $2 THEN CURRENT_TIMESTAMP ELSE cik_updated_at END
       WHERE id = $1`,
      [id, cikChanged, by]
    );

    if (cikChanged) {
      await pool.query(
        `INSERT INTO cik_change_log (entity_type, entity_id, old_cik, new_cik, changed_by)
         VALUES ('user', $1, $2, $3, $4)`,
        [id, oldCik, (newCik || '').trim() || null, by]
      );
    }

    return json({ success: true, action: 'approve', cik: (newCik || '').trim() || null });
  } catch (err) {
    console.log('ADMIN REVIEW-USER-CHANGE ERROR:', err);
    return json({ message: 'Server error' }, { status: 500 });
  }
};
