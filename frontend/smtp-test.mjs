// Standalone SMTP test — same transport settings as src/lib/server/mail.js,
// but runnable from plain `node` (no SvelteKit). Reads everything from env vars
// so the password is never written into this file.
//
// Usage (fill in the PW and a real inbox you can check):
//   cd ~/Desktop/Poe-Project-new/frontend
//   SMTP_HOST=smtp.office365.com SMTP_PORT=587 \
//   SMTP_USER=contact@proxyopenexchange.org \
//   SMTP_PASS='PASTE_PASSWORD_HERE' \
//   SMTP_FROM=contact@proxyopenexchange.org \
//   MAIL_TO='your-personal-inbox@example.com' \
//   node smtp-test.mjs
import nodemailer from 'nodemailer';

const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_FROM, MAIL_TO } = process.env;

if (!SMTP_HOST || !SMTP_USER || !SMTP_PASS || !MAIL_TO) {
  console.error('Missing env vars. Need SMTP_HOST, SMTP_USER, SMTP_PASS, and MAIL_TO.');
  process.exit(1);
}

const transporter = nodemailer.createTransport({
  host: SMTP_HOST,
  port: Number(SMTP_PORT) || 587,
  secure: Number(SMTP_PORT) === 465, // 465 = implicit TLS; 587 = STARTTLS
  auth: { user: SMTP_USER, pass: SMTP_PASS },
});

try {
  console.log(`Verifying connection to ${SMTP_HOST}:${SMTP_PORT || 587} as ${SMTP_USER} ...`);
  await transporter.verify();
  console.log('✅ SMTP auth + connection OK. Sending test message...');
  const info = await transporter.sendMail({
    from: SMTP_FROM || SMTP_USER,
    to: MAIL_TO,
    subject: 'POE SMTP test',
    text: 'If you got this, POE SMTP sending works.',
  });
  console.log('✅ SENT. messageId:', info.messageId);
  console.log('response:', info.response);
  console.log('accepted:', info.accepted, 'rejected:', info.rejected);
} catch (e) {
  console.error('❌ FAILED');
  console.error('message:', e.message);
  if (e.code) console.error('code:', e.code);
  if (e.responseCode) console.error('responseCode:', e.responseCode);
  if (e.response) console.error('response:', e.response);
  process.exit(2);
}
