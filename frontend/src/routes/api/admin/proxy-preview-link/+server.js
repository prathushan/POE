import { json } from '@sveltejs/kit';
import pool from '$lib/server/db';

// Admin: set (or clear) the "Proxy Preview" article link shown in the Written
// Materials section of a proposal. An empty/blank url clears it.
import { requireAdmin } from '$lib/server/session';
export const POST = async ({ request, locals }) => {
  const denied = requireAdmin(locals); if (denied) return denied;
  try {
    const { id, url } = await request.json();
    if (!id) return json({ message: 'Missing filing id' }, { status: 400 });

    const trimmed = (url || '').trim();
    // Allow clearing (empty). Otherwise require a http(s) URL.
    if (trimmed && !/^https?:\/\/.+/i.test(trimmed)) {
      return json({ message: 'Enter a valid URL starting with http:// or https://' }, { status: 400 });
    }

    const result = await pool.query(
      'UPDATE filings SET proxy_preview_url = $1 WHERE id = $2 RETURNING proxy_preview_url',
      [trimmed || null, id]
    );
    if (result.rowCount === 0) return json({ message: 'Not found' }, { status: 404 });

    return json({ success: true, proxy_preview_url: result.rows[0].proxy_preview_url });
  } catch (err) {
    console.log('ADMIN PROXY-PREVIEW-LINK ERROR:', err);
    return json({ message: 'Server error' }, { status: 500 });
  }
};
