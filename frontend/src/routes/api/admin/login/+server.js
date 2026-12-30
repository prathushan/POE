// import { json } from '@sveltejs/kit';
// import { db } from '$lib/server/db';

// export const POST = async ({ request }) => {
//   try {
//     const { email, password } = await request.json();

//     const [rows] = await db.execute(
//       'SELECT * FROM admin_users WHERE username = ?',
//       [email]
//     );

//     if (rows.length === 0) {
//       return json({ message: 'Admin not found' }, { status: 401 });
//     }

//     const admin = rows[0];

//     // 🔥 TEMP: plain text comparison
//     if (password !== admin.password_hash) {
//       return json({ message: 'Invalid password' }, { status: 401 });
//     }

//     return json({
//       success: true,
//       admin: {
//         id: admin.id,
//         username: admin.username
//       }
//     });

//   } catch (err) {
//     console.log('❌ ADMIN LOGIN ERROR:', err);
//     return json({ message: 'Server error' }, { status: 500 });
//   }
// };

import { json } from '@sveltejs/kit';
import bcrypt from 'bcryptjs';
import pool from '$lib/server/db';
import { signSession, sessionCookieOpts } from '$lib/server/session';
import { failureCount, recordFailure, clearFailures } from '$lib/server/rateLimit';
import { verifyTOTP } from '$lib/server/totp';

export const POST = async ({ request, cookies, getClientAddress }) => {
  try {
    // Login protection: block only after too many FAILED attempts from this IP
    // (successful logins don't count and clear the counter).
    const ip = getClientAddress();
    const rlKey = 'admin-login:' + ip;
    const MAX_FAILS = 8;
    const WINDOW_MS = 15 * 60 * 1000;
    if (failureCount(rlKey, WINDOW_MS) >= MAX_FAILS) {
      return json({ message: 'Too many failed attempts. Please wait a few minutes and try again.' }, { status: 429 });
    }

    const { email, password, token } = await request.json();

    const result = await pool.query(
      'SELECT * FROM admin_users WHERE username = $1',
      [email]
    );

    // Generic message (don't reveal whether the username exists). Records a
    // failed attempt toward the throttle.
    const invalid = () => { recordFailure(rlKey); return json({ message: 'Invalid username or password.' }, { status: 401 }); };

    if (result.rows.length === 0) return invalid();

    const admin = result.rows[0];
    const stored = admin.password_hash || '';

    let ok = false;
    if (stored.startsWith('$2')) {
      // Already a bcrypt hash.
      ok = await bcrypt.compare(password, stored);
    } else {
      // Legacy plain-text password: verify, then transparently upgrade to a hash
      // so it's never stored in the clear again.
      ok = password === stored;
      if (ok) {
        const newHash = await bcrypt.hash(password, 10);
        await pool.query('UPDATE admin_users SET password_hash = $1 WHERE id = $2', [newHash, admin.id]);
      }
    }
    if (!ok) return invalid();

    // MFA: if enabled for this admin, a valid authenticator code is required
    // before a session is issued.
    if (admin.mfa_enabled) {
      if (!token) return json({ mfaRequired: true }, { status: 200 });
      if (!verifyTOTP(admin.mfa_secret, token)) {
        recordFailure(rlKey);
        return json({ message: 'Invalid authentication code.' }, { status: 401 });
      }
    }

    // Success — clear the failed-attempt counter and issue a signed session.
    clearFailures(rlKey);
    cookies.set('admin', signSession({ id: admin.id, username: admin.username }), sessionCookieOpts(60 * 60 * 12));

    return json({
      success: true,
      admin: {
        id: admin.id,
        username: admin.username
      }
    });

  } catch (err) {
    console.log('❌ ADMIN LOGIN ERROR:', err);
    return json({ message: 'Server error' }, { status: 500 });
  }
};