// import { json } from '@sveltejs/kit';
// import { db } from '$lib/server/db';

// export const POST = async ({ request }) => {
//   try {
//     const { id } = await request.json();

//     await db.execute(
//       'DELETE FROM filings WHERE id = ?',
//       [id]
//     );

//     return json({ success: true });

//   } catch (err) {
//     console.log('DELETE ERROR:', err);
//     return json({ message: 'Server error' }, { status: 500 });
//   }
// };

import { json } from '@sveltejs/kit';
import pool from '$lib/server/db';

import { requireAdmin } from '$lib/server/session';
export const POST = async ({ request, locals }) => {
  const denied = requireAdmin(locals); if (denied) return denied;
  try {
    const { id } = await request.json();

    await pool.query(
      'DELETE FROM filings WHERE id = $1',
      [id]
    );

    return json({ success: true });

  } catch (err) {
    console.log('DELETE ERROR:', err);
    return json({ message: 'Server error' }, { status: 500 });
  }
};