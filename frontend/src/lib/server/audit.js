// Security audit log + brute-force alerting (Point 5).
import pool from '$lib/server/db';
import { sendMail } from '$lib/server/mail';
import { env } from '$env/dynamic/private';
import { rateLimit } from '$lib/server/rateLimit';

// Record a security event. Never throws — logging must not break the request.
export async function logEvent({ type, actor = null, actorId = null, ip = null, path = null, detail = null }) {
  try {
    await pool.query(
      `INSERT INTO security_events (event_type, actor, actor_id, ip, path, detail)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [type, actor, actorId == null ? null : Number(actorId) || null, ip, path, detail]
    );
  } catch (e) {
    console.error('audit logEvent failed:', e?.message);
  }
}

// Email the admin address on a brute-force lockout. Throttled to at most one
// alert per IP per 30 min so a sustained attack can't spam the inbox.
export async function alertLockout({ actor, ip }) {
  if (process.env.POE_DISABLE_ALERT_EMAIL) return; // test-only guard
  if (!rateLimit('alert-lockout:' + ip, { max: 1, windowMs: 30 * 60 * 1000 })) return;
  const to = env.ADMIN_NOTIFY_TO || 'contact@proxyopenexchange.org';
  const when = new Date().toISOString();
  try {
    await sendMail({
      to,
      subject: 'POE security alert — admin login locked out (possible brute force)',
      text:
        `An admin login was locked out after too many failed attempts.\n\n` +
        `Username tried: ${actor || '(unknown)'}\n` +
        `IP address: ${ip || '(unknown)'}\n` +
        `Time (UTC): ${when}\n\n` +
        `If this wasn't you, the account is protected by the lockout, but consider ` +
        `rotating the password and confirming 2FA is enabled.`,
    });
  } catch (e) {
    console.error('alertLockout email failed:', e?.message);
  }
}

// Email on a burst of unauthorized admin requests from one IP (probing /
// scanning). Throttled to 1/IP/30min.
export async function alertSuspicious({ ip, path }) {
  if (process.env.POE_DISABLE_ALERT_EMAIL) return; // test-only guard
  if (!rateLimit('alert-suspicious:' + ip, { max: 1, windowMs: 30 * 60 * 1000 })) return;
  const to = env.ADMIN_NOTIFY_TO || 'contact@proxyopenexchange.org';
  try {
    await sendMail({
      to,
      subject: 'POE security alert — suspicious traffic (repeated unauthorized admin requests)',
      text:
        `An IP is making repeated unauthorized requests to admin endpoints — this ` +
        `looks like probing or scanning.\n\n` +
        `IP address: ${ip || '(unknown)'}\n` +
        `Latest path: ${path || '(unknown)'}\n` +
        `Time (UTC): ${new Date().toISOString()}\n\n` +
        `You can block this IP from the admin Security → Blocked IPs tab.`,
    });
  } catch (e) {
    console.error('alertSuspicious email failed:', e?.message);
  }
}
