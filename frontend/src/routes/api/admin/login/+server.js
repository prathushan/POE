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
import { logEvent, alertLockout } from '$lib/server/audit';

export const POST = async ({ request, cookies, getClientAddress }) => {
  try {
    // Login protection: block only after too many FAILED attempts from this IP
    // (successful logins don't count and clear the counter).
    const ip = getClientAddress();
    const rlKey = 'admin-login:' + ip;
    const MAX_FAILS = 8;
    const WINDOW_MS = 15 * 60 * 1000;

    const { email, password, token } = await request.json();

    // Manually blocked IPs can't log in at all.
    if ((await pool.query('SELECT 1 FROM blocked_ips WHERE ip = $1', [ip])).rows.length) {
      logEvent({ type: 'admin_login_blocked', actor: email || null, ip, detail: 'Blocked IP attempted login' });
      return json({ message: 'Access from your network has been blocked. Contact the administrator.' }, { status: 403 });
    }

    if (failureCount(rlKey, WINDOW_MS) >= MAX_FAILS) {
      logEvent({ type: 'admin_login_locked', actor: email || null, ip, detail: 'Locked out after repeated failures' });
      alertLockout({ actor: email, ip }); // throttled email alert (fire-and-forget)
      return json({ message: 'Too many failed attempts. Please wait a few minutes and try again.' }, { status: 429 });
    }

    const result = await pool.query(
      'SELECT * FROM admin_users WHERE username = $1',
      [email]
    );

    // Generic message (don't reveal whether the username exists). Records a
    // failed attempt toward the throttle + logs it.
    const invalid = () => {
      recordFailure(rlKey);
      logEvent({ type: 'admin_login_failed', actor: email || null, ip, detail: 'Invalid username or password' });
      return json({ message: 'Invalid username or password.' }, { status: 401 });
    };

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
        logEvent({ type: 'admin_login_failed', actor: email || null, actorId: admin.id, ip, detail: 'Invalid 2FA code' });
        return json({ message: 'Invalid authentication code.' }, { status: 401 });
      }
    }

    // Success — clear the failed-attempt counter and issue a signed session.
    clearFailures(rlKey);
    logEvent({ type: 'admin_login_success', actor: admin.username, actorId: admin.id, ip });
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