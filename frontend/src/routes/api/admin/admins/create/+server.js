import { json } from '@sveltejs/kit';
import bcrypt from 'bcryptjs';
import pool from '$lib/server/db';
import { requireAdmin } from '$lib/server/session';

// Create a new admin with a hashed password. The new admin signs in with the
// temporary password and enables their own MFA from the Security page.
export const POST = async ({ request, locals }) => {
  const denied = requireAdmin(locals); if (denied) return denied;
  const { username, password } = await request.json().catch(() => ({}));
  const u = (username || '').trim();

  if (!/^[A-Za-z0-9._-]{3,40}$/.test(u)) {
    return json({ message: 'Username must be 3–40 characters (letters, numbers, . _ -).' }, { status: 400 });
  }
  if (!password || password.length < 8) {
    return json({ message: 'Temporary password must be at least 8 characters.' }, { status: 400 });
  }

  const exists = (await pool.query('SELECT 1 FROM admin_users WHERE lower(username) = lower($1)', [u])).rows.length;
  if (exists) return json({ message: 'That username already exists.' }, { status: 409 });

  const hash = await bcrypt.hash(password, 10);
  const row = (await pool.query(
    'INSERT INTO admin_users (username, password_hash) VALUES ($1, $2) RETURNING id, username, mfa_enabled, created_at',
    [u, hash]
  )).rows[0];
  return json({ success: true, admin: row });
};
