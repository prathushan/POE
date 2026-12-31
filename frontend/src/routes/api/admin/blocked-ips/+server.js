import { json } from '@sveltejs/kit';
import pool from '$lib/server/db';
import { requireAdmin } from '$lib/server/session';

// List blocked IPs. Admin-only.
export const GET = async ({ locals }) => {
  const denied = requireAdmin(locals); if (denied) return denied;
  const rows = (await pool.query(
    'SELECT ip, reason, blocked_by, created_at FROM blocked_ips ORDER BY created_at DESC'
  )).rows;
  return json({ blocked: rows });
};
