import { redirect } from '@sveltejs/kit';
import pool from '$lib/server/db';

// Clicking the verification link switches the contact email to the pending one.
// Valid, unexpired token only; then redirect to /account with a status flag.
export const GET = async ({ url }) => {
  const token = url.searchParams.get('token');
  if (!token) throw redirect(302, '/account?email=invalid');
  try {
    const row = (await pool.query(
      `SELECT id, pending_email FROM users
        WHERE email_change_token = $1 AND pending_email IS NOT NULL
          AND (email_change_expires IS NULL OR email_change_expires > NOW())`,
      [token]
    )).rows[0];
    if (!row) throw redirect(302, '/account?email=invalid');
    // Guard against a collision that appeared after the request was made.
    const taken = (await pool.query(
      'SELECT 1 FROM users WHERE LOWER(email) = LOWER($1) AND id <> $2 LIMIT 1',
      [row.pending_email, row.id]
    )).rowCount;
    if (taken) {
      await pool.query('UPDATE users SET pending_email = NULL, email_change_token = NULL, email_change_expires = NULL WHERE id = $1', [row.id]);
      throw redirect(302, '/account?email=taken');
    }
    await pool.query(
      'UPDATE users SET email = pending_email, pending_email = NULL, email_change_token = NULL, email_change_expires = NULL WHERE id = $1',
      [row.id]
    );
    throw redirect(302, '/account?email=confirmed');
  } catch (err) {
    if (err?.status === 302) throw err;
    console.log('CONFIRM EMAIL ERROR:', err);
    throw redirect(302, '/account?email=invalid');
  }
};
