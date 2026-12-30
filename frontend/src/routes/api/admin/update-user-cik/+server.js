import { json } from '@sveltejs/kit';
import pool from '$lib/server/db';
import { normalizeCik } from '$lib/cik.js';

// Admin edit of a filer account's organization NAME and CIK (2.2 Add-on 3).
// This is a direct admin edit — applied to the live account immediately (NOT the
// pending/review flow, which is only for a filer editing their OWN account). It
// updates the default for the filer's FUTURE submissions; past filings keep their
// value unless the admin edits each one on the proposal. Blank CIK is allowed.
// Verification status is left untouched — that stays a separate admin action.
// CIK changes are stamped (who/when) and logged in cik_change_log.
import { requireAdmin } from '$lib/server/session';
export const POST = async ({ request, locals }) => {
  const denied = requireAdmin(locals); if (denied) return denied;
  try {
    const { id, cik, org_name, changed_by } = await request.json();
    if (!id) return json({ message: 'Missing user id' }, { status: 400 });

    const cikRes = normalizeCik(cik, { allowBlank: true });
    if (cikRes.error) return json({ message: cikRes.error }, { status: 400 });
    const newCik = cikRes.value; // 10-digit string or null

    const cur = await pool.query('SELECT cik, org_name, contact_name FROM users WHERE id = $1', [id]);
    if (cur.rowCount === 0) return json({ message: 'User not found' }, { status: 404 });
    const row = cur.rows[0];

    // Organization name is optional; when provided it replaces the live name.
    const orgProvided = org_name !== undefined && org_name !== null;
    let newOrg = row.org_name;
    if (orgProvided) {
      const trimmed = String(org_name).trim();
      if (!trimmed) return json({ message: 'Organization name cannot be empty.' }, { status: 400 });
      if (trimmed.length > 200) return json({ message: 'Organization name is too long.' }, { status: 400 });
      newOrg = trimmed;
    }

    const oldCik = (row.cik || '').trim() || null;
    const cikChanged = (oldCik || '') !== (newCik || '');
    const orgChanged = orgProvided && newOrg !== row.org_name;

    if (!cikChanged && !orgChanged) {
      return json({ success: true, cik: newCik, org_name: newOrg, unchanged: true });
    }

    const by = (changed_by ? String(changed_by) : '').slice(0, 255) || null;

    // Stamp cik_updated_* only when the CIK actually changed.
    await pool.query(
      `UPDATE users SET
         cik = $1,
         org_name = $2,
         cik_updated_by = CASE WHEN $3 THEN $4 ELSE cik_updated_by END,
         cik_updated_at = CASE WHEN $3 THEN CURRENT_TIMESTAMP ELSE cik_updated_at END
       WHERE id = $5`,
      [newCik, newOrg, cikChanged, by, id]
    );

    if (cikChanged) {
      await pool.query(
        `INSERT INTO cik_change_log (entity_type, entity_id, old_cik, new_cik, changed_by)
         VALUES ('user', $1, $2, $3, $4)`,
        [id, oldCik, newCik, by]
      );
    }

    // Propagate the corrected identity to all of this filer's published filings so
    // the public proposals / home page reflect it immediately. The account is the
    // source of truth for a linked filer (filer_user_id); only the changed field is
    // overwritten, so a name-only edit won't touch filer_cik and vice-versa.
    // Also reconcile the Contact name to the account's current value, so a filer's
    // identity (name + CIK + contact) matches the account across all their proposals.
    let synced = 0;
    const prop = await pool.query(
      `UPDATE filings SET
         filer_name = CASE WHEN $2 THEN $3 ELSE filer_name END,
         filer_cik  = CASE WHEN $4 THEN $5 ELSE filer_cik END,
         contact_name = COALESCE($6, contact_name)
       WHERE filer_user_id = $1`,
      [id, orgChanged, newOrg, cikChanged, newCik, row.contact_name || null]
    );
    synced = prop.rowCount;

    return json({ success: true, cik: newCik, org_name: newOrg, synced });
  } catch (err) {
    console.log('ADMIN UPDATE-USER-CIK ERROR:', err);
    return json({ message: 'Server error' }, { status: 500 });
  }
};
