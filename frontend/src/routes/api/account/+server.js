import { json } from '@sveltejs/kit';
import bcrypt from 'bcryptjs';
import { randomUUID } from 'node:crypto';
import pool from '$lib/server/db';
import { sendMail } from '$lib/server/mail';
import { signSession, sessionCookieOpts } from '$lib/server/session';

// Account Settings updates for the signed-in user (their OWN account only).
// One POST with an `action`:
//   org              → change org name / CIK → held in pending_* for admin review
//   contact_name     → applied immediately
//   contact_email    → must stay on the verified domain; held in pending_email +
//                      a verification token (switch only after the link is clicked)
//   password         → requires the current password
//   notify           → notification on/off preferences
//   request_deletion → emails the admin (no self-delete)
export const POST = async ({ request, locals, cookies }) => {
  const su = locals.user;
  if (!su) return json({ message: 'Not authenticated' }, { status: 401 });

  let body;
  try { body = await request.json(); } catch { return json({ message: 'Bad request' }, { status: 400 }); }
  const action = body.action;

  try {
    const user = (await pool.query('SELECT * FROM users WHERE id = $1', [su.id])).rows[0];
    if (!user) return json({ message: 'Account not found' }, { status: 404 });

    // Refresh the session cookie so the header/menu stay in sync after a change.
    const refreshCookie = (u) => {
      cookies.set('user', signSession({
        id: u.id, org_name: u.org_name, cik: u.cik, email: u.email, contact_name: u.contact_name,
      }), sessionCookieOpts(60 * 60 * 24));
    };

    // ───────────────── ORGANIZATION (name / CIK) → admin review ─────────────────
    if (action === 'org') {
      const org_name = (body.org_name || '').trim();
      const cikDigits = (body.cik || '').replace(/\D/g, '');
      if (!org_name || !cikDigits) return json({ message: 'Organization name and a numeric CIK are required.' }, { status: 400 });
      if (org_name.length > 200) return json({ message: 'Organization name is too long.' }, { status: 400 });
      if (cikDigits.length > 10) return json({ message: 'A CIK is at most 10 digits.' }, { status: 400 });
      const cik = cikDigits.padStart(10, '0');
      // No change? clear any pending and return.
      if (org_name === user.org_name && cik === user.cik) {
        await pool.query('UPDATE users SET pending_org_name = NULL, pending_cik = NULL WHERE id = $1', [user.id]);
        return json({ success: true, pending: false, message: 'No changes.' });
      }
      // Hold the new values for admin review; the live identity stays unchanged so
      // existing published filings keep the name they were filed under.
      await pool.query(
        'UPDATE users SET pending_org_name = $1, pending_cik = $2 WHERE id = $3',
        [org_name === user.org_name ? null : org_name, cik === user.cik ? null : cik, user.id]
      );
      return json({ success: true, pending: true, message: 'Changes to your organization name or CIK are reviewed by POE before they take effect.' });
    }

    // ───────────────── CONTACT NAME (immediate) ─────────────────
    if (action === 'contact_name') {
      const contact_name = (body.contact_name || '').trim();
      if (!contact_name) return json({ message: 'Contact name is required.' }, { status: 400 });
      const u = (await pool.query('UPDATE users SET contact_name = $1 WHERE id = $2 RETURNING *', [contact_name, user.id])).rows[0];
      // Sync the contact name onto this filer's published proposals so the "Contact"
      // shown on each filing matches their account (same as name/CIK propagation).
      await pool.query('UPDATE filings SET contact_name = $1 WHERE filer_user_id = $2', [contact_name, user.id]);
      refreshCookie(u);
      return json({ success: true, message: 'Contact name updated.' });
    }

    // ───────────────── CONTACT EMAIL (same domain, verify link) ─────────────────
    if (action === 'contact_email') {
      const email = (body.email || '').trim().toLowerCase();
      // Basic shape check: something@something.tld
      if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return json({ message: 'Enter a valid email address.' }, { status: 400 });
      const curDomain = (user.email || '').toLowerCase().split('@').pop();
      const newDomain = email.split('@').pop();
      if (newDomain !== curDomain) {
        return json({ message: `New email must be on your verified domain (@${curDomain}). Changing domains requires a new registration.` }, { status: 400 });
      }
      if (email === (user.email || '').toLowerCase()) return json({ message: 'That is already your contact email.' }, { status: 400 });
      // Don't let two accounts collide on the same email (login is by email).
      const taken = (await pool.query('SELECT 1 FROM users WHERE LOWER(email) = $1 AND id <> $2 LIMIT 1', [email, user.id])).rowCount;
      if (taken) return json({ message: 'That email is already registered to another account.' }, { status: 400 });
      const token = randomUUID();
      await pool.query(
        'UPDATE users SET pending_email = $1, email_change_token = $2, email_change_expires = NOW() + INTERVAL \'2 days\' WHERE id = $3',
        [email, token, user.id]
      );
      // Verification link — only takes effect once the recipient clicks it. Sends
      // when SMTP is configured; until then this logs instead of sending.
      const link = `${new URL(request.url).origin}/api/account/confirm-email?token=${token}`;
      sendMail({
        to: email,
        subject: 'Confirm your new POE contact email',
        text: `Click to confirm this as your POE contact email:\n${link}\n\nIf you didn't request this, ignore this message.`,
      }).catch((e) => console.error('[mail] email-change verify failed:', e));
      return json({ success: true, pending: true, message: `A confirmation link was sent to ${email}. Your email changes once you click it.` });
    }

    // ───────────────── PASSWORD (requires current) ─────────────────
    if (action === 'password') {
      const { current_password, new_password } = body;
      if (!current_password || !new_password) return json({ message: 'Enter your current and new password.' }, { status: 400 });
      if (String(new_password).length < 6) return json({ message: 'New password must be at least 6 characters.' }, { status: 400 });
      const ok = await bcrypt.compare(current_password, user.password_hash);
      if (!ok) return json({ message: 'Your current password is incorrect.' }, { status: 400 });
      const hash = await bcrypt.hash(new_password, 10);
      await pool.query('UPDATE users SET password_hash = $1 WHERE id = $2', [hash, user.id]);
      return json({ success: true, message: 'Password changed.' });
    }

    // ───────────────── NOTIFICATION PREFERENCES ─────────────────
    if (action === 'notify') {
      const b = (v) => v === true || v === 'true';
      await pool.query(
        'UPDATE users SET notify_approval = $1, notify_proxy_reminder = $2, notify_attachment_removed = $3 WHERE id = $4',
        [b(body.notify_approval), b(body.notify_proxy_reminder), b(body.notify_attachment_removed), user.id]
      );
      return json({ success: true, message: 'Notification preferences saved.' });
    }

    // ───────────────── REQUEST ACCOUNT DELETION (emails admin) ─────────────────
    if (action === 'request_deletion') {
      const adminTo = process.env.ADMIN_NOTIFY_TO || 'contact@proxyopenexchange.org';
      sendMail({
        to: adminTo,
        subject: `Account deletion requested — ${user.org_name}`,
        text: `${user.org_name} (${user.email}, contact ${user.contact_name}) has requested account deletion from the Account Settings page. Deleting a filer with published records needs a human decision.`,
      }).catch((e) => console.error('[mail] deletion request failed:', e));
      return json({ success: true, message: 'Your deletion request has been sent to a POE administrator.' });
    }

    return json({ message: 'Unknown action.' }, { status: 400 });
  } catch (err) {
    console.log('ACCOUNT UPDATE ERROR:', err);
    return json({ message: 'Server error' }, { status: 500 });
  }
};
