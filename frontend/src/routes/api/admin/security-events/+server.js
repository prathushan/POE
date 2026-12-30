import { json } from '@sveltejs/kit';
import pool from '$lib/server/db';
import { requireAdmin } from '$lib/server/session';

// Recent security events for the admin monitoring view.
export const GET = async ({ locals, url }) => {
  const denied = requireAdmin(locals); if (denied) return denied;
  const limit = Math.min(Math.max(Number(url.searchParams.get('limit')) || 50, 1), 200);
  const rows = (await pool.query(
    `SELECT id, created_at, event_type, actor, ip, path, detail
       FROM security_events
      ORDER BY created_at DESC
      LIMIT $1`,
    [limit]
  )).rows;
  // Small summary for the header (last 24h failures/lockouts).
  const summary = (await pool.query(
    `SELECT
       count(*) FILTER (WHERE event_type = 'admin_login_failed' AND created_at > now() - interval '24 hours') AS failed_24h,
       count(*) FILTER (WHERE event_type = 'admin_login_locked' AND created_at > now() - interval '24 hours') AS locked_24h
     FROM security_events`
  )).rows[0];
  return json({ events: rows, summary });
};
