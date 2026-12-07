// Standalone SMTP test — reads the SMTP_* values straight from frontend/.env
// (so you don't have to export them, and special characters in the SES password
// are handled correctly), then verifies auth and sends one test email.
//
// Usage (from the frontend/ folder):
//   node smtp-test.mjs                         → sends to success@simulator.amazonses.com
//   node smtp-test.mjs contact@proxyopenexchange.org   → sends to a specific address
//
// In SES SANDBOX, the recipient must be a VERIFIED address (contact@proxyopenexchange.org
// or the simulator). Anything else comes back "Email address is not verified".
import nodemailer from 'nodemailer';
import fs from 'fs';

// --- read .env ---
const envText = fs.readFileSync(new URL('./.env', import.meta.url), 'utf8');
const env = {};
for (const line of envText.split('\n')) {
  const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
  if (m && !line.trim().startsWith('#')) env[m[1]] = m[2];
}

const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_FROM, SMTP_REPLY_TO } = env;
const to = process.argv[2] || 'success@simulator.amazonses.com';

if (!SMTP_HOST || !SMTP_USER || !SMTP_PASS) {
  console.error('Missing SMTP_HOST / SMTP_USER / SMTP_PASS in .env');
  process.exit(1);
}

const transporter = nodemailer.createTransport({
  host: SMTP_HOST,
  port: Number(SMTP_PORT) || 587,
  secure: Number(SMTP_PORT) === 465,
  auth: { user: SMTP_USER, pass: SMTP_PASS },
});

try {
  console.log(`Host: ${SMTP_HOST}:${SMTP_PORT}  User: ${SMTP_USER}`);
  console.log(`From: ${SMTP_FROM}   Reply-To: ${SMTP_REPLY_TO || '(none)'}   To: ${to}`);
  console.log('Verifying credentials...');
  await transporter.verify();
  console.log('✅ Auth OK. Sending test message...');
  const info = await transporter.sendMail({
    from: SMTP_FROM || SMTP_USER,
    to,
    subject: 'POE AWS SES test',
    text: 'If you can read this, POE email sending via AWS SES works.',
    ...(SMTP_REPLY_TO ? { replyTo: SMTP_REPLY_TO } : {}),
  });
  console.log('✅ SENT');
  console.log('   messageId:', info.messageId);
  console.log('   response :', info.response);
  console.log('   accepted :', info.accepted, ' rejected:', info.rejected);
} catch (e) {
  console.error('❌ FAILED');
  console.error('   message :', e.message);
  if (e.responseCode) console.error('   code    :', e.responseCode);
  if (e.response) console.error('   response:', e.response);
  process.exit(2);
}
