import { json } from '@sveltejs/kit';
import pool from '$lib/server/db';
import { sendMail } from '$lib/server/mail';

// Escape user-supplied text before dropping it into the HTML email.
const esc = (s) =>
  String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

// Admin "ADD note" on the review screen: saves the reviewer note on the filing
// and emails it to the respective filer. Status is NOT changed here (Approve/
// Reject stay separate). If SMTP isn't configured the note is still saved and
// `sent:false` comes back so the UI can say so.
import { requireAdmin } from '$lib/server/session';
export const POST = async ({ request, url, locals }) => {
  const denied = requireAdmin(locals); if (denied) return denied;
  try {
    const { id, note } = await request.json();

    const trimmed = (note || '').trim();
    if (!id) return json({ message: 'Missing filing id' }, { status: 400 });
    if (!trimmed) return json({ message: 'Note is empty' }, { status: 400 });

    // Pull the filer's address + context. contact_email is on the filing;
    // fall back to the linked user's email for legacy rows without one.
    const res = await pool.query(
      `SELECT f.contact_email, f.contact_name, f.filer_name, f.company_name,
              f.memo_submitter, f.proposal_topic, f.subject, u.email AS user_email
         FROM filings f
         LEFT JOIN users u ON u.id = f.filer_user_id
        WHERE f.id = $1`,
      [id]
    );
    if (res.rowCount === 0) return json({ message: 'Not found' }, { status: 404 });

    const row = res.rows[0];

    // Persist the note (so it shows on the filing) regardless of email outcome.
    await pool.query('UPDATE filings SET admin_note = $1 WHERE id = $2', [trimmed, id]);

    const to = (row.contact_email || row.user_email || '').trim();
    // Greet the contact person; fall back to the org/filer name, then a generic.
    const greeting = (row.contact_name || row.filer_name || 'there').trim();
    const label = row.company_name || row.memo_submitter || 'your submission';
    const topic = row.proposal_topic || row.subject || '';
    const context = topic ? `${label} — ${topic}` : label;
    const signInUrl = `${url.origin}/login`;

    if (!to) {
      return json({ success: true, sent: false, reason: 'no_recipient' });
    }

    const text =
      `Hello ${greeting},\n\n` +
      `The Proxy Open Exchange review team has added a note to your submission ` +
      `(${context}):\n\n` +
      `"${trimmed}"\n\n` +
      `Sign in to Proxy Open Exchange to view this note and update your filing:\n` +
      `${signInUrl}\n\n` +
      `— The POE Review Team\n` +
      `This is an automated message. Please do not reply to this email.`;

    const html = `
  <div style="background:#f4f1ea;padding:28px 12px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#2b2f36">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;margin:0 auto">
      <tr><td style="background:#1a3a5c;padding:22px 28px;border-radius:8px 8px 0 0">
        <div style="color:#ffffff;font-size:18px;font-weight:700;letter-spacing:.01em">Proxy Open Exchange</div>
        <div style="color:#c9a84c;font-size:11px;letter-spacing:.14em;margin-top:5px">REVIEW TEAM NOTE</div>
      </td></tr>
      <tr><td style="background:#ffffff;padding:28px;border:1px solid #e6e1d6;border-top:none;border-radius:0 0 8px 8px">
        <p style="margin:0 0 16px;font-size:15px">Hello ${esc(greeting)},</p>
        <p style="margin:0 0 6px;font-size:15px;line-height:1.55">Our review team has added a note to your submission:</p>
        <p style="margin:0 0 18px;font-size:13px;color:#6b7280;font-weight:600;letter-spacing:.01em">${esc(context)}</p>
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
          <tr><td style="background:#faf7f0;border-left:4px solid #c9a84c;padding:16px 18px;border-radius:4px;font-size:15px;line-height:1.6;color:#2b2f36;white-space:pre-wrap">${esc(trimmed)}</td></tr>
        </table>
        <table role="presentation" cellpadding="0" cellspacing="0" style="margin:24px 0 6px">
          <tr><td style="background:#1a3a5c;border-radius:6px">
            <a href="${signInUrl}" style="display:inline-block;padding:11px 24px;color:#ffffff;font-size:14px;font-weight:600;text-decoration:none">Review your submission &rarr;</a>
          </td></tr>
        </table>
        <p style="margin:14px 0 0;font-size:13px;color:#6b7280;line-height:1.5">Sign in to Proxy Open Exchange to view this note and make any changes to your filing.</p>
      </td></tr>
      <tr><td style="padding:16px 28px;font-size:12px;color:#9aa0a8;text-align:center;line-height:1.5">
        This is an automated message from Proxy Open Exchange. Please do not reply to this email.
      </td></tr>
    </table>
  </div>`;

    let sent = false;
    try {
      const result = await sendMail({
        to,
        subject: `A note on your POE submission — ${label}`,
        text,
        html,
      });
      sent = !!result?.sent;
    } catch (mailErr) {
      console.error('[mail] admin note send failed:', mailErr);
      // Note is already saved; report not-sent rather than failing the request.
    }

    return json({ success: true, sent, to });
  } catch (err) {
    console.log('ADMIN SEND-NOTE ERROR:', err);
    return json({ message: 'Server error' }, { status: 500 });
  }
};
