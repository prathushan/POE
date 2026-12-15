// 

import { json } from '@sveltejs/kit';
import bcrypt from 'bcryptjs';
import pool from '$lib/server/db';
import { subscribeToPoeWeekly, mailchimpConfigured } from '$lib/server/mailchimp';
import { rateLimit } from '$lib/server/rateLimit';

export const POST = async ({ request, getClientAddress }) => {
  // Bot protection (2.2): cap sign-ups per IP (5/hour) on top of the org-domain
  // email requirement below.
  let signupClientIp = 'unknown';
  try { signupClientIp = getClientAddress(); } catch {}
  if (!rateLimit('signup:' + signupClientIp, { max: 5, windowMs: 60 * 60 * 1000 })) {
    return json({ message: 'Too many sign-ups from this connection. Please try again later.' }, { status: 429 });
  }

  const {
    email,
    password,
    cik,
    filer_name,
    contact_name,
    newsletter_opt_in
  } = await request.json();

  // Consent is the checkbox: only a literal true counts.
  const optedIn = newsletter_opt_in === true;

  if (!email || !password || !contact_name) {
    return json({ message: 'All required fields must be filled' }, { status: 400 });
  }

  // Must be a real email address (something@domain.tld) — rejects plain text like "DEMO".
  const cleanEmail = String(email).trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(cleanEmail)) {
    return json({ message: 'Please enter a valid email address.' }, { status: 400 });
  }

  // Minimum password length (matches the form's "Min. 6 characters" + Account Settings).
  // Only applies to new passwords; existing logins are unaffected (login doesn't check length).
  if (String(password).length < 6) {
    return json({ message: 'Password must be at least 6 characters.' }, { status: 400 });
  }

  // CIK is up to 10 digits (SEC format), stored zero-padded. Reject longer input
  // with a clear message instead of letting it overflow the char(10) column (500).
  const cikRaw = (cik || '').trim();
  if (cikRaw && /\D/.test(cikRaw)) {
    return json({ message: 'Organization CIK must contain numbers only.' }, { status: 400 });
  }
  const cikDigits = cikRaw.replace(/\D/g, '');
  if (cikDigits.length > 10) {
    return json({ message: 'Organization CIK must be 10 digits or fewer.' }, { status: 400 });
  }
  // A CIK may be fewer than 10 digits (SEC format) — zero-pad to 10; empty stays all-zero.
  const formattedCIK = cikDigits.padStart(10, '0');

  // 🚫 Block personal / consumer email providers — must be an organization domain.
  const blocked = [
    'gmail.com','yahoo.com','hotmail.com','outlook.com',
    'aol.com','icloud.com','mail.com','protonmail.com','live.com','msn.com'
  ];

  const domain = cleanEmail.split('@')[1];

  if (blocked.includes(domain)) {
    return json({ message: 'Please use your organization email address (consumer email providers aren’t accepted).' }, { status: 400 });
  }

  // 🔍 CHECK EXISTING USER
  // const existingResult = await pool.query(
  //   'SELECT * FROM users WHERE email = $1 OR cik = $2',
  //   [email, formattedCIK]
  // );

//   const existing = await pool.query(
//   "SELECT * FROM users WHERE email = $1",
//   [email]
// );
 
// if (existing.rows.length > 0) {
//   return json({ message: "Email already registered. Please sign in." }, { status: 400 });
// }

//   if (existingResult.rows.length > 0) {
//     return json(
//       { message: 'Matched record already exists. Please sign in instead.' },
//       { status: 400 }
//     );
//   }

// 🔍 CHECK EXISTING USER (ONLY EMAIL)

const existing = await pool.query(

  "SELECT * FROM users WHERE LOWER(email) = $1",

  [cleanEmail]

);
 
if (existing.rows.length > 0) {

  return json(

    { message: "Email already registered. Please sign in." },

    { status: 400 }

  );

}
 
// 🔥 LIMIT USERS PER CIK (MAX 5)

const count = await pool.query(

  "SELECT COUNT(*) FROM users WHERE cik = $1",

  [formattedCIK]

);
 
if (parseInt(count.rows[0].count) >= 5) {

  return json(

    { message: "Maximum 5 members allowed per organization" },

    { status: 400 }

  );

}
 



  // 🔍 CIK lookup
  const cikResult = await pool.query(
    'SELECT org_name FROM cik_registry WHERE cik = $1',
    [formattedCIK]
  );

  let finalOrg = '';
  let verified = false;

  if (cikResult.rows.length > 0) {
    finalOrg = cikResult.rows[0].org_name;
    verified = true;
  } else {
    finalOrg = filer_name;
  }

  const hash = await bcrypt.hash(password, 10);

  // Capture consent now so it's auditable even if the Mailchimp call later fails.
  const optInAt = optedIn ? new Date() : null;
  let signupIp = null;
  try { signupIp = optedIn ? getClientAddress() : null; } catch { signupIp = null; }

  const inserted = await pool.query(
    `INSERT INTO users
    (org_name, cik, email, contact_name, password_hash, verified,
     newsletter_opt_in, newsletter_opt_in_at, newsletter_signup_ip)
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
    RETURNING id`,
    [finalOrg, formattedCIK, cleanEmail, contact_name, hash, verified,
     optedIn, optInAt, signupIp]
  );
  const userId = inserted.rows[0]?.id;

  // Newsletter sync runs AFTER the account is committed, and a Mailchimp failure
  // must never fail the sign-up: log it and flag newsletter_sync_pending for a
  // later retry. The account creation response is unaffected either way.
  if (optedIn) {
    if (!mailchimpConfigured()) {
      console.warn('[mailchimp] opt-in but MAILCHIMP_API_KEY not set; queuing sync for', email);
      if (userId) {
        try { await pool.query('UPDATE users SET newsletter_sync_pending = true WHERE id = $1', [userId]); } catch {}
      }
    } else {
      try {
        const r = await subscribeToPoeWeekly({ email: cleanEmail, contactName: contact_name, orgName: finalOrg });
        if (!r.ok && r.compliance) {
          console.warn('[mailchimp] contact in compliance state, not resubscribed:', email);
        }
      } catch (mcErr) {
        console.error('[mailchimp] subscribe failed; queued for retry:', mcErr?.message || mcErr);
        if (userId) {
          try { await pool.query('UPDATE users SET newsletter_sync_pending = true WHERE id = $1', [userId]); } catch {}
        }
      }
    }
  }

  return json({ success: true, org_name: finalOrg });
};