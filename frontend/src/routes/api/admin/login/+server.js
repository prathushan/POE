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
import pool from '$lib/server/db';
import { signSession, sessionCookieOpts } from '$lib/server/session';

export const POST = async ({ request, cookies }) => {
  try {
    const { email, password } = await request.json();

    const result = await pool.query(
      'SELECT * FROM admin_users WHERE username = $1',
      [email]
    );

    if (result.rows.length === 0) {
      return json({ message: 'Admin not found' }, { status: 401 });
    }

    const admin = result.rows[0];

    // 🔥 TEMP: plain text comparison (same as your logic)
    if (password !== admin.password_hash) {
      return json({ message: 'Invalid password' }, { status: 401 });
    }

    // Set a server-side admin session cookie so the server can recognise the admin
    // (e.g. to accept admin uploads on /admin/submit) instead of trusting a
    // client-set header. httpOnly so page scripts can't read/forge it.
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