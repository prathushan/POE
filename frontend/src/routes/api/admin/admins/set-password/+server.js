import { json } from '@sveltejs/kit';
import bcrypt from 'bcryptjs';
import pool from '$lib/server/db';
import { requireAdmin } from '$lib/server/session';

// Set a new (hashed) password for an admin — used to reset a colleague who
// forgot theirs.
export const POST = async ({ request, locals }) => {
  const denied = requireAdmin(locals); if (denied) return denied;
  const { id, password } = await request.json().catch(() => ({}));
  if (!id) return json({ message: 'Missing id.' }, { status: 400 });
  if (!password || password.length < 8) {
    return json({ message: 'Password must be at least 8 characters.' }, { status: 400 });
  }
  const hash = await bcrypt.hash(password, 10);
  await pool.query('UPDATE admin_users SET password_hash = $1 WHERE id = $2', [hash, id]);
  return json({ success: true });
};
