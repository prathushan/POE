import { json } from '@sveltejs/kit';
import pool from '$lib/server/db';
import { requireAdmin } from '$lib/server/session';

// Remove an admin account. Guards: can't remove yourself, and at least one
// admin must always remain.
export const POST = async ({ request, locals }) => {
  const denied = requireAdmin(locals); if (denied) return denied;
  const { id } = await request.json().catch(() => ({}));
  if (!id) return json({ message: 'Missing id.' }, { status: 400 });
  if (Number(id) === Number(locals.admin.id)) {
    return json({ message: "You can't remove your own account." }, { status: 400 });
  }
  const count = (await pool.query('SELECT COUNT(*)::int AS n FROM admin_users')).rows[0].n;
  if (count <= 1) return json({ message: 'At least one admin must remain.' }, { status: 400 });

  await pool.query('DELETE FROM admin_users WHERE id = $1', [id]);
  return json({ success: true });
};
