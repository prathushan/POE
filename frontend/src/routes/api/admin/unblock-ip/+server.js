import { json } from '@sveltejs/kit';
import pool from '$lib/server/db';
import { requireAdmin } from '$lib/server/session';

// Remove an IP from the blocklist. Admin-only.
export const POST = async ({ request, locals }) => {
  const denied = requireAdmin(locals); if (denied) return denied;
  const { ip } = await request.json().catch(() => ({}));
  if (!ip) return json({ message: 'Missing IP.' }, { status: 400 });
  await pool.query('DELETE FROM blocked_ips WHERE ip = $1', [String(ip).trim()]);
  return json({ success: true });
};
