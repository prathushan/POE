import { json } from '@sveltejs/kit';
import pool from '$lib/server/db';
import { requireAdmin } from '$lib/server/session';
import { verifyTOTP } from '$lib/server/totp';

// Turn MFA off. Requires a current valid code so a walk-up attacker on an open
// session can't simply disable it.
export const POST = async ({ request, locals }) => {
  const denied = requireAdmin(locals); if (denied) return denied;
  const { code } = await request.json().catch(() => ({}));
  const row = (await pool.query('SELECT mfa_secret, mfa_enabled FROM admin_users WHERE id = $1', [locals.admin.id])).rows[0];
  if (!row || !row.mfa_enabled) return json({ success: true }); // already off
  if (!verifyTOTP(row.mfa_secret, code)) return json({ message: 'Incorrect code.' }, { status: 400 });
  await pool.query('UPDATE admin_users SET mfa_enabled = false, mfa_secret = NULL WHERE id = $1', [locals.admin.id]);
  return json({ success: true });
};
