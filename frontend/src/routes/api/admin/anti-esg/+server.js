import { json } from '@sveltejs/kit';
import pool from '$lib/server/db';

// Admin toggle: flag/unflag a proposal as an "Anti-ESG Resolution" (used to
// identify anti-ESG proposals for Proxy Preview). Saves immediately on change.
import { requireAdmin } from '$lib/server/session';
export const POST = async ({ request, locals }) => {
  const denied = requireAdmin(locals); if (denied) return denied;
  try {
    const { id, anti_esg } = await request.json();
    if (!id) return json({ message: 'Missing filing id' }, { status: 400 });

    const result = await pool.query(
      'UPDATE filings SET anti_esg = $1 WHERE id = $2 RETURNING anti_esg',
      [!!anti_esg, id]
    );
    if (result.rowCount === 0) return json({ message: 'Not found' }, { status: 404 });

    return json({ success: true, anti_esg: result.rows[0].anti_esg });
  } catch (err) {
    console.log('ADMIN ANTI-ESG ERROR:', err);
    return json({ message: 'Server error' }, { status: 500 });
  }
};
