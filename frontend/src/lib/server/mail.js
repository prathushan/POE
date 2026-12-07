import nodemailer from 'nodemailer';
import { env } from '$env/dynamic/private';

// Send an email over SMTP. If SMTP isn't configured yet (no creds in .env), the
// message is logged instead of sent — so the app keeps working in dev before
// credentials are supplied. Works with any SMTP provider (AWS SES, M365, …).
// Configure via .env: SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_FROM,
// and optional SMTP_REPLY_TO (replies go here instead of the no-reply From).
export async function sendMail({ to, subject, text, html }) {
  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_FROM, SMTP_REPLY_TO } = env;

  if (!SMTP_HOST || !SMTP_USER || !SMTP_PASS) {
    console.log(`[mail] SMTP not configured — would send to ${to}\n  subject: ${subject}\n  ${text || html || ''}`);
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
    to,
    subject,
    text,
    html,
    ...(SMTP_REPLY_TO ? { replyTo: SMTP_REPLY_TO } : {}),
  });
  return { sent: true };
}
