import { json } from '@sveltejs/kit';
import pool from '$lib/server/db';
import crypto from 'crypto';
import nodemailer from 'nodemailer';
import { dev } from '$app/environment';
import { env } from '$env/dynamic/private';

const hashToken = (t) => crypto.createHash('sha256').update(t).digest('hex');

// Send the reset link by email when SMTP is configured; otherwise log it.
// Configure via .env: SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_FROM.
// For a Google Workspace account (softscripts.net), use smtp.gmail.com:587 with
// an App Password (not the normal login password).
async function sendResetEmail(email, resetUrl) {
  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_FROM, SMTP_REPLY_TO } = env;

  if (!SMTP_HOST || !SMTP_USER || !SMTP_PASS) {
    console.log(`[PASSWORD RESET] (email not configured) ${email}: ${resetUrl}`);
    return { sent: false };
  }

  const transporter = nodemailer.createTransport({
    host: SMTP_HOST,
    port: Number(SMTP_PORT) || 587,
    secure: Number(SMTP_PORT) === 465, // 465 = implicit TLS; 587 = STARTTLS
    auth: { user: SMTP_USER, pass: SMTP_PASS },
  });

  await transporter.sendMail({
    from: SMTP_FROM || SMTP_USER,
    ...(SMTP_REPLY_TO ? { replyTo: SMTP_REPLY_TO } : {}),
    to: email,
    subject: 'Reset your POE password',
    text:
      `We received a request to reset your Proxy Open Exchange password.\n\n` +
      `Reset your password using the link below (valid for 1 hour):\n${resetUrl}\n\n` +
      `If you didn't request this, you can safely ignore this email.`,
    html: `
  <div style="background:#f4f1ea;padding:28px 12px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#2b2f36">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;margin:0 auto">
      <tr><td style="background:#1a3a5c;padding:22px 28px;border-radius:8px 8px 0 0">
        <div style="color:#ffffff;font-size:18px;font-weight:700;letter-spacing:.01em">Proxy Open Exchange</div>
        <div style="color:#c9a84c;font-size:11px;letter-spacing:.14em;margin-top:5px">PASSWORD RESET</div>
      </td></tr>
      <tr><td style="background:#ffffff;padding:28px;border:1px solid #e6e1d6;border-top:none;border-radius:0 0 8px 8px">
        <p style="margin:0 0 16px;font-size:15px;line-height:1.55">We received a request to reset the password for your Proxy Open Exchange account.</p>
        <table role="presentation" cellpadding="0" cellspacing="0" style="margin:6px 0 10px">
          <tr><td style="background:#1a3a5c;border-radius:6px">
            <a href="${resetUrl}" style="display:inline-block;padding:11px 24px;color:#ffffff;font-size:14px;font-weight:600;text-decoration:none">Reset your password &rarr;</a>
          </td></tr>
        </table>
        <p style="margin:12px 0 0;font-size:13px;color:#6b7280;line-height:1.5">This link is valid for <strong>1 hour</strong>. If the button doesn't work, copy and paste this link into your browser:<br><a href="${resetUrl}" style="color:#1a3a5c;word-break:break-all">${resetUrl}</a></p>
        <p style="margin:16px 0 0;font-size:13px;color:#6b7280;line-height:1.5">If you didn't request this, you can safely ignore this email — your password won't change.</p>
      </td></tr>
      <tr><td style="padding:16px 28px;font-size:12px;color:#9aa0a8;text-align:center;line-height:1.5">
        This is an automated message from Proxy Open Exchange. Please do not reply to this email.
      </td></tr>
    </table>
  </div>`,
  });
  return { sent: true };
}

export const POST = async ({ request, url }) => {
  try {
    const { email } = await request.json();
    if (!email) return json({ message: 'Email is required' }, { status: 400 });

    const result = await pool.query(
      'SELECT id, email FROM users WHERE LOWER(email) = LOWER($1)',
      [email]
    );
    const user = result.rows[0];

    let devResetUrl;
    if (user) {
      // 32-byte token: raw goes in the link, only its hash is stored.
      const token = crypto.randomBytes(32).toString('hex');
      const expires = new Date(Date.now() + 60 * 60 * 1000); // 1 hour
      await pool.query(
        'UPDATE users SET reset_token = $1, reset_token_expires = $2 WHERE id = $3',
        [hashToken(token), expires, user.id]
      );
      const resetUrl = `${url.origin}/reset-password?token=${token}`;
      try {
        await sendResetEmail(user.email, resetUrl);
      } catch (mailErr) {
        console.log('RESET EMAIL SEND ERROR:', mailErr);
        // Don't leak the failure to the client; the link is still valid.
      }
      if (dev) devResetUrl = resetUrl; // expose link in dev only, for testing
    }

    // Always the same response — never reveal whether an account exists.
    return json({
      success: true,
      message: 'If an account exists for that email, a reset link has been sent.',
      ...(devResetUrl ? { devResetUrl } : {}),
    });
  } catch (err) {
    console.log('FORGOT PASSWORD ERROR:', err);
    return json({ message: 'Server error' }, { status: 500 });
  }
};
