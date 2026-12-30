import { json } from '@sveltejs/kit';
import pool from '$lib/server/db';
import { requireAdmin } from '$lib/server/session';
import { generateSecret, otpauthURL } from '$lib/server/totp';

// Begin MFA enrollment: generate a fresh secret (stored but NOT yet enabled) and
// return it + the otpauth URI so the page can show a QR / manual key. MFA only
// becomes active after /api/admin/mfa/verify confirms a code.
export const POST = async ({ locals }) => {
  const denied = requireAdmin(locals); if (denied) return denied;
  const secret = generateSecret();
  await pool.query('UPDATE admin_users SET mfa_secret = $1, mfa_enabled = false WHERE id = $2', [secret, locals.admin.id]);
  const label = locals.admin.username || 'admin';
  return json({ secret, otpauth: otpauthURL(secret, label) });
};
