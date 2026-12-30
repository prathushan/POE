import { json } from '@sveltejs/kit';
import pool from '$lib/server/db';
import { requireAdmin } from '$lib/server/session';

// Whether MFA is currently enabled for the signed-in admin.
export const GET = async ({ locals }) => {
  const denied = requireAdmin(locals); if (denied) return denied;
  const row = (await pool.query('SELECT mfa_enabled FROM admin_users WHERE id = $1', [locals.admin.id])).rows[0];
  return json({ enabled: !!(row && row.mfa_enabled) });
};
