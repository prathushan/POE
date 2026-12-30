// TOTP (RFC 6238) for admin MFA, implemented with Node's built-in crypto so we
// don't pull in a native dependency. Compatible with Google/Microsoft/Authy, etc.
import { createHmac, randomBytes } from 'node:crypto';

const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

// Generate a new base32 secret (default 20 bytes → 32 chars).
export function generateSecret(bytes = 20) {
  const buf = randomBytes(bytes);
  let bits = '';
  for (const b of buf) bits += b.toString(2).padStart(8, '0');
  let out = '';
  for (let i = 0; i + 5 <= bits.length; i += 5) out += B32[parseInt(bits.slice(i, i + 5), 2)];
  return out;
}

function base32Decode(s) {
  const clean = String(s).replace(/=+$/, '').toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = '';
  for (const c of clean) bits += B32.indexOf(c).toString(2).padStart(5, '0');
  const bytes = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) bytes.push(parseInt(bits.slice(i, i + 8), 2));
  return Buffer.from(bytes);
}

function hotp(secretBuf, counter) {
  const buf = Buffer.alloc(8);
  buf.writeBigUInt64BE(BigInt(counter));
  const h = createHmac('sha1', secretBuf).update(buf).digest();
  const offset = h[h.length - 1] & 0xf;
  const code =
    ((h[offset] & 0x7f) << 24) |
    ((h[offset + 1] & 0xff) << 16) |
    ((h[offset + 2] & 0xff) << 8) |
    (h[offset + 3] & 0xff);
  return (code % 1_000_000).toString().padStart(6, '0');
}

// Verify a 6-digit token against the secret, allowing ±`window` time steps for
// clock drift.
export function verifyTOTP(secretB32, token, { window = 1, step = 30 } = {}) {
  if (!secretB32 || !token) return false;
  const t = String(token).trim();
  if (!/^\d{6}$/.test(t)) return false;
  const secretBuf = base32Decode(secretB32);
  const counter = Math.floor(Date.now() / 1000 / step);
  for (let w = -window; w <= window; w++) {
    if (hotp(secretBuf, counter + w) === t) return true;
  }
  return false;
}

// Build the otpauth:// URI that the QR encodes.
export function otpauthURL(secretB32, label, issuer = 'POE Admin') {
  const l = encodeURIComponent(label);
  const i = encodeURIComponent(issuer);
  return `otpauth://totp/${i}:${l}?secret=${secretB32}&issuer=${i}&algorithm=SHA1&digits=6&period=30`;
}
