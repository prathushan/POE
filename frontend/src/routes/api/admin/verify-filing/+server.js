import { json } from '@sveltejs/kit';
import pool from '$lib/server/db';

// Admin marks an individual filing's filer as verified (or not). Used for
// admin-uploaded filings that aren't linked to a filer account (filer_user_id IS
// NULL), so they can still show the verified badge publicly. The public badge is
// "this flag OR the linked account verified" — see api/filings/public.
import { requireAdmin } from '$lib/server/session';
export const POST = async ({ request, locals }) => {
  const denied = requireAdmin(locals); if (denied) return denied;
  try {
    const { id, verified } = await request.json();
    if (!id) return json({ message: 'Missing filing id' }, { status: 400 });
    const r = await pool.query(
      'UPDATE filings SET filer_verified = $1 WHERE id = $2 RETURNING id, filer_verified',
      [verified === true, id]
    );
    if (r.rowCount === 0) return json({ message: 'Filing not found' }, { status: 404 });
    return json({ success: true, filer_verified: r.rows[0].filer_verified });
  } catch (err) {
    console.log('ADMIN VERIFY-FILING ERROR:', err);
    return json({ message: 'Server error' }, { status: 500 });
  }
};
