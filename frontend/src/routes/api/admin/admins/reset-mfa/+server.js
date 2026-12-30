import { json } from '@sveltejs/kit';
import pool from '$lib/server/db';
import { requireAdmin } from '$lib/server/session';

// Turn off an admin's MFA (e.g. they lost their phone). They can re-enroll from
// the Security page on their next login.
export const POST = async ({ request, locals }) => {
  const denied = requireAdmin(locals); if (denied) return denied;
  const { id } = await request.json().catch(() => ({}));
  if (!id) return json({ message: 'Missing id.' }, { status: 400 });
  await pool.query('UPDATE admin_users SET mfa_enabled = false, mfa_secret = NULL WHERE id = $1', [id]);
  return json({ success: true });
};
