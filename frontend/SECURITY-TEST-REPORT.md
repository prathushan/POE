# POE — Security test report (Point 7)

A full test pass over key protections, access controls, file uploads, and common
web vulnerabilities, with in-scope fixes applied. Verified on the running app.

## Results

| Area | What was tested | Result |
|---|---|---|
| **Access control** | Admin APIs with no session | ✅ 403 (blocked) |
| | Admin APIs with a forged/edited cookie | ✅ 403 (HMAC signature rejected) |
| | Valid admin session | ✅ 200 |
| | Filer write endpoints with no session | ✅ 401 |
| **IDOR** | Filer editing another filer's proposal | ✅ 403 ("Not your proposal") — ownership checked server-side |
| **Auth / sessions** | Password storage | ✅ bcrypt (admin + filer) |
| | Brute force | ✅ lockout after 8 fails / 15 min + email alert + log |
| | MFA (TOTP) | ✅ required when enabled; wrong code rejected |
| | IP blocking | ✅ blocked IP rejected at admin login |
| | Account suspend | ✅ suspended filer rejected (403), reversible |
| **File uploads** | Fake PDF (HTML bytes, `.pdf` name) | ✅ 400 (magic-byte check) |
| | Wrong extension | ✅ 400 |
| | Path-traversal filename | ✅ stored with a random server name; nothing escapes the uploads dir |
| | Oversized file | ✅ 400 (20 MB cap) |
| **SQL injection** | All 42 endpoints | ✅ fully parameterized; no dynamic/concatenated SQL |
| **XSS** | Raw HTML rendering (`{@html}`) | ✅ none; Svelte auto-escapes output |
| **CSRF** | State-changing requests | ✅ cookies are `sameSite=lax` (blocks cross-site); GET-mutating routes are token-gated or session-gated |
| **Secrets** | Keys in client code / repo | ✅ `.env` gitignored; no secret keys in client bundle |

## Fixes applied in Point 7

1. **Security headers** on every response (`hooks.server.js`):
   `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`
   (clickjacking), `Referrer-Policy: strict-origin-when-cross-origin`,
   `Permissions-Policy` (camera/mic/geo off), and `Strict-Transport-Security`
   (HSTS) on HTTPS.
2. **No internal error leakage** — 500 responses now return a generic
   "Server error" instead of the raw exception message (create / attach).
3. **No user enumeration** — filer login returns a single
   "Invalid email or password." for both unknown-email and wrong-password
   (admin login was already generic).
4. **Content-Security-Policy** — added on HTML responses, allowlisting exactly
   the external resources the app loads (Google Tag Manager + Analytics, the QR
   CDN, Google Fonts) and blocking everything else, plus `frame-ancestors`,
   `object-src 'none'`, `base-uri` and `form-action`. Verified in-browser: no
   CSP violations; fonts, GTM/GA and the QR all work.
5. **Suspicious-traffic detection** — repeated unauthorized requests to admin
   endpoints (403s from non-admins = probing/scanning) are logged as
   `admin_access_denied` and trigger an email alert once an IP crosses a
   threshold.

## Out of scope (other points / infra)
- **Network-level protections** (WAF, DDoS, bot filtering): Cloudflare — Point 1.
- **DB/infra hardening** (RDS private, TLS cert verification): Point 4.
- **CSP note:** uses `'unsafe-inline'` for script/style (required by SvelteKit
  hydration, Svelte scoped styles and GTM). Tightening that to nonces/hashes is
  a possible future enhancement; the allowlist already blocks off-list external
  scripts.

## How to re-test
- `security-check-point2.sh` — access control + signed sessions (5 checks).
- `security-check-point3.sh` — file-upload hardening (safe; submits only
  rejected files).
Run either against local, staging, or prod (set `BASE=`).
