// Generate a bcrypt hash for an admin password, to paste into a DB INSERT.
//
// Usage:
//   node scripts/hash-password.mjs 'the-password'
//
// Then insert the admin with the printed hash, e.g.:
//   INSERT INTO admin_users (username, password_hash) VALUES ('newadmin', '<hash>');
//
// The app also auto-upgrades any legacy plain-text admin password to a hash on
// that admin's next successful login, so this is only needed for brand-new admins.
import bcrypt from 'bcryptjs';

const pw = process.argv[2];
if (!pw) {
  console.error("Usage: node scripts/hash-password.mjs '<password>'");
  process.exit(1);
}

const hash = await bcrypt.hash(pw, 10);
console.log(hash);
