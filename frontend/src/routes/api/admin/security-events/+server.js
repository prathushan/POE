import { json } from '@sveltejs/kit';
import pool from '$lib/server/db';
import { requireAdmin } from '$lib/server/session';

// Fixed, whitelisted ranges (safe to inline into the interval literal).
const RANGES = { '24h': '24 hours', '7d': '7 days', '30d': '30 days', all: null };
// Type filter groups → event_type values.
const TYPES = {
  all: null,
  login: ['admin_login_success'],
  failed: ['admin_login_failed'],
  locked: ['admin_login_locked'],
  action: ['admin_action'],
};

export const GET = async ({ locals, url }) => {
  const denied = requireAdmin(locals); if (denied) return denied;

  const range = RANGES[url.searchParams.get('range')] !== undefined ? url.searchParams.get('range') : '7d';
  const type = TYPES[url.searchParams.get('type')] !== undefined ? url.searchParams.get('type') : 'all';
  const limit = Math.min(Math.max(Number(url.searchParams.get('limit')) || 50, 1), 500);
  const offset = Math.max(Number(url.searchParams.get('offset')) || 0, 0);

  const where = [];
  const params = [];
  if (RANGES[range]) where.push(`created_at > now() - interval '${RANGES[range]}'`);
  if (TYPES[type]) { params.push(TYPES[type]); where.push(`event_type = ANY($${params.length})`); }
  const whereSql = where.length ? 'WHERE ' + where.join(' AND ') : '';

  const total = Number((await pool.query(`SELECT count(*)::int AS n FROM security_events ${whereSql}`, params)).rows[0].n);

  const rows = (await pool.query(
    `SELECT id, created_at, event_type, actor, ip, path, detail
       FROM security_events ${whereSql}
      ORDER BY created_at DESC
      LIMIT ${limit} OFFSET ${offset}`,
    params
  )).rows;

  // Summary counts over the SAME range (ignoring the type filter).
  const rangeWhere = RANGES[range] ? `WHERE created_at > now() - interval '${RANGES[range]}'` : '';
  const summary = (await pool.query(
    `SELECT
       count(*) FILTER (WHERE event_type = 'admin_login_failed') AS failed,
       count(*) FILTER (WHERE event_type = 'admin_login_locked') AS locked,
       count(*) FILTER (WHERE event_type = 'admin_login_success') AS logins,
       count(*) FILTER (WHERE event_type = 'admin_action')       AS actions
     FROM security_events ${rangeWhere}`
  )).rows[0];

  return json({ events: rows, total, limit, offset, range, type, summary });
};
