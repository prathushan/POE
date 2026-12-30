import { json } from '@sveltejs/kit';
import pool from '$lib/server/db';
import { requireAdmin } from '$lib/server/session';
import { verifyTOTP } from '$lib/server/totp';

// Confirm enrollment: the admin enters a code from their authenticator; if it
// matches the pending secret, MFA is switched on.
export const POST = async ({ request, locals }) => {
  const denied = requireAdmin(locals); if (denied) return denied;
  const { code } = await request.json().catch(() => ({}));
  const row = (await pool.query('SELECT mfa_secret FROM admin_users WHERE id = $1', [locals.admin.id])).rows[0];
  if (!row || !row.mfa_secret) return json({ message: 'Start setup first.' }, { status: 400 });
  if (!verifyTOTP(row.mfa_secret, code)) return json({ message: 'Incorrect code. Make sure your phone time is correct and try again.' }, { status: 400 });
  await pool.query('UPDATE admin_users SET mfa_enabled = true WHERE id = $1', [locals.admin.id]);
  return json({ success: true });
};
