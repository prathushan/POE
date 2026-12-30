import { json } from '@sveltejs/kit';
import pool from '$lib/server/db';
import { requireAdmin } from '$lib/server/session';

// List all admin accounts (for the Manage Admins page).
export const GET = async ({ locals }) => {
  const denied = requireAdmin(locals); if (denied) return denied;
  const rows = (await pool.query(
    'SELECT id, username, mfa_enabled, created_at FROM admin_users ORDER BY id'
  )).rows;
  return json({ admins: rows, me: locals.admin.id });
};
