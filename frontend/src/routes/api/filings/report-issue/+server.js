import { json } from '@sveltejs/kit';
import pool from '$lib/server/db';
import { sendMail } from '$lib/server/mail';
import { env } from '$env/dynamic/private';
import { rateLimit } from '$lib/server/rateLimit';

const esc = (s) =>
  String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

// Public "Report an issue with this filing": emails the POE administrator
// address (the Contact email on the About page) with the reporter's message.
export const POST = async ({ request, url, getClientAddress }) => {
  try {
    // Public endpoint that sends email — throttle per IP to prevent spam/abuse.
    if (!rateLimit('report-issue:' + getClientAddress(), { max: 5, windowMs: 60 * 60 * 1000 })) {
      return json({ message: 'Too many reports. Please try again later.' }, { status: 429 });
    }

    const { id, message } = await request.json();
    const trimmed = (message || '').trim().slice(0, 5000); // cap length
    if (!id || !/^\d+$/.test(String(id))) return json({ message: 'Missing or invalid filing id' }, { status: 400 });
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
        html: `
  <div style="background:#f4f1ea;padding:28px 12px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#2b2f36">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;margin:0 auto">
      <tr><td style="background:#1a3a5c;padding:22px 28px;border-radius:8px 8px 0 0">
        <div style="color:#ffffff;font-size:18px;font-weight:700;letter-spacing:.01em">Proxy Open Exchange</div>
        <div style="color:#c9a84c;font-size:11px;letter-spacing:.14em;margin-top:5px">ISSUE REPORTED</div>
      </td></tr>
      <tr><td style="background:#ffffff;padding:28px;border:1px solid #e6e1d6;border-top:none;border-radius:0 0 8px 8px">
        <p style="margin:0 0 6px;font-size:15px;line-height:1.55">Someone reported an issue with a filing on Proxy Open Exchange:</p>
        <p style="margin:0 0 18px;font-size:13px;color:#6b7280;font-weight:600;letter-spacing:.01em">${esc(label)}${row.filer_name ? ` &middot; filer: ${esc(row.filer_name)}` : ''}</p>
        <p style="margin:0 0 8px;font-size:13px;color:#6b7280;font-weight:600">Their message:</p>
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
          <tr><td style="background:#faf7f0;border-left:4px solid #c9a84c;padding:16px 18px;border-radius:4px;font-size:15px;line-height:1.6;color:#2b2f36;white-space:pre-wrap">${esc(trimmed)}</td></tr>
        </table>
        <table role="presentation" cellpadding="0" cellspacing="0" style="margin:24px 0 6px">
          <tr><td style="background:#1a3a5c;border-radius:6px">
            <a href="${esc(filingUrl)}" style="display:inline-block;padding:11px 24px;color:#ffffff;font-size:14px;font-weight:600;text-decoration:none">View the filing &rarr;</a>
          </td></tr>
        </table>
      </td></tr>
      <tr><td style="padding:16px 28px;font-size:12px;color:#9aa0a8;text-align:center;line-height:1.5">
        This is an automated message from Proxy Open Exchange. Please do not reply to this email.
      </td></tr>
    </table>
  </div>`,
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
