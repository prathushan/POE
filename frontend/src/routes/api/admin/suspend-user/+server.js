import { json } from '@sveltejs/kit';
import pool from '$lib/server/db';
import { requireAdmin } from '$lib/server/session';

// Suspend or reactivate a filer account (reversible). A suspended filer can't
// log in; their published filings are unaffected. Admin-only.
export const POST = async ({ request, locals }) => {
  const denied = requireAdmin(locals); if (denied) return denied;
  const { id, suspended } = await request.json().catch(() => ({}));
  if (!id) return json({ message: 'Missing user id.' }, { status: 400 });
  await pool.query('UPDATE users SET suspended = $1 WHERE id = $2', [suspended === true, id]);
  return json({ success: true, suspended: suspended === true });
};
