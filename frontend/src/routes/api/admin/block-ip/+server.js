import { json } from '@sveltejs/kit';
import pool from '$lib/server/db';
import { requireAdmin } from '$lib/server/session';

// Block an IP (rejected at admin login). Admin-only.
export const POST = async ({ request, locals }) => {
  const denied = requireAdmin(locals); if (denied) return denied;
  const { ip, reason } = await request.json().catch(() => ({}));
  const addr = (ip || '').trim();
  if (!addr || addr.length > 64) return json({ message: 'A valid IP is required.' }, { status: 400 });
  await pool.query(
    `INSERT INTO blocked_ips (ip, reason, blocked_by) VALUES ($1, $2, $3)
       ON CONFLICT (ip) DO UPDATE SET reason = EXCLUDED.reason, blocked_by = EXCLUDED.blocked_by, created_at = now()`,
    [addr, (reason || '').slice(0, 300) || null, locals.admin?.username || null]
  );
  return json({ success: true });
};
