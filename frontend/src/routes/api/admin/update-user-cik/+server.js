import { json } from '@sveltejs/kit';
import pool from '$lib/server/db';
import { normalizeCik } from '$lib/cik.js';

// Admin edit of a filer account's organization CIK (2.2 Add-on 3).
// Updates the default for the filer's FUTURE submissions; past filings keep
// their value unless the admin edits each one individually. Blank is allowed.
// Verification status is intentionally left untouched — that stays a separate
// admin action. Who/when is stamped on the user and the previous value is kept
// in cik_change_log.
export const POST = async ({ request }) => {
  try {
    const { id, cik, changed_by } = await request.json();
    if (!id) return json({ message: 'Missing user id' }, { status: 400 });

    const cikRes = normalizeCik(cik, { allowBlank: true });
    if (cikRes.error) return json({ message: cikRes.error }, { status: 400 });
    const newCik = cikRes.value; // 10-digit string or null

    const cur = await pool.query('SELECT cik FROM users WHERE id = $1', [id]);
    if (cur.rowCount === 0) return json({ message: 'User not found' }, { status: 404 });

    const oldCik = (cur.rows[0].cik || '').trim() || null;
    if ((oldCik || '') === (newCik || '')) {
      return json({ success: true, cik: newCik, unchanged: true });
    }

    const by = (changed_by ? String(changed_by) : '').slice(0, 255) || null;

    await pool.query(
      'UPDATE users SET cik = $1, cik_updated_by = $2, cik_updated_at = CURRENT_TIMESTAMP WHERE id = $3',
      [newCik, by, id]
    );
    await pool.query(
      `INSERT INTO cik_change_log (entity_type, entity_id, old_cik, new_cik, changed_by)
       VALUES ('user', $1, $2, $3, $4)`,
      [id, oldCik, newCik, by]
    );

    return json({ success: true, cik: newCik });
  } catch (err) {
    console.log('ADMIN UPDATE-USER-CIK ERROR:', err);
    return json({ message: 'Server error' }, { status: 500 });
  }
};
