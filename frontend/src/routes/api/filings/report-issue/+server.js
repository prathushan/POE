import { json } from '@sveltejs/kit';
import pool from '$lib/server/db';
import { sendMail } from '$lib/server/mail';
import { env } from '$env/dynamic/private';

const esc = (s) =>
  String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

// Public "Report an issue with this filing": emails the POE administrator
// address (the Contact email on the About page) with the reporter's message.
export const POST = async ({ request, url }) => {
  try {
    const { id, message } = await request.json();
    const trimmed = (message || '').trim();
    if (!id) return json({ message: 'Missing filing id' }, { status: 400 });
    if (!trimmed) return json({ message: 'Please enter a message.' }, { status: 400 });

    // Context for the admin: which filing this is about.
    const res = await pool.query(
      'SELECT company_name, memo_submitter, filer_name FROM filings WHERE id = $1',
      [id]
    );
    if (res.rowCount === 0) return json({ message: 'Not found' }, { status: 404 });
    const row = res.rows[0];
    const label = row.company_name || row.memo_submitter || `Filing #${id}`;
    const filingUrl = `${url.origin}/filing/${id}`;
    const to = env.ADMIN_NOTIFY_TO || 'contact@proxyopenexchange.org';

    let sent = false;
    try {
      const result = await sendMail({
        to,
        subject: `Issue reported on a POE filing — ${label}`,
        text:
          `Someone reported an issue with a filing on Proxy Open Exchange.\n\n` +
          `Filing: ${label}${row.filer_name ? ` (filer: ${row.filer_name})` : ''}\n` +
          `Link: ${filingUrl}\n\n` +
          `Their message:\n${trimmed}\n`,
        html:
          `<p>Someone reported an issue with a filing on Proxy Open Exchange.</p>` +
          `<p><strong>Filing:</strong> ${esc(label)}${row.filer_name ? ` (filer: ${esc(row.filer_name)})` : ''}<br>` +
          `<strong>Link:</strong> <a href="${esc(filingUrl)}">${esc(filingUrl)}</a></p>` +
          `<p><strong>Their message:</strong></p>` +
          `<blockquote style="margin:0;padding:10px 14px;border-left:4px solid #c9a84c;background:#faf7f0;white-space:pre-wrap">${esc(trimmed)}</blockquote>`,
      });
      sent = !!result?.sent;
    } catch (mailErr) {
      console.error('[mail] report-issue send failed:', mailErr);
    }

    return json({ success: true, sent });
  } catch (err) {
    console.log('REPORT-ISSUE ERROR:', err);
    return json({ message: 'Server error' }, { status: 500 });
  }
};
