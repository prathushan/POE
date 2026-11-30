import nodemailer from 'nodemailer';
import { env } from '$env/dynamic/private';

// Send an email over SMTP. If SMTP isn't configured yet (no creds in .env), the
// message is logged instead of sent — so the app keeps working in dev and before
// the client supplies Microsoft 365 / Outlook credentials.
// Configure via .env: SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_FROM.
export async function sendMail({ to, subject, text, html }) {
  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_FROM } = env;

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

  await transporter.sendMail({ from: SMTP_FROM || SMTP_USER, to, subject, text, html });
  return { sent: true };
}
