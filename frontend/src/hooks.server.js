// export async function handle({ event, resolve }) {
//   const cookie = event.cookies.get('user');
 
//   if (cookie) {
//     try {
//       event.locals.user = JSON.parse(cookie);
//     } catch {
//       event.locals.user = null;
//     }
//   } else {
//     event.locals.user = null;
//   }
 
//   return resolve(event);
//}

import { readSession } from '$lib/server/session';

export async function handle({ event, resolve }) {
  // Verify the signed `user` cookie. A tampered/forged cookie fails the HMAC
  // check and readSession returns null (treated as logged out).
  event.locals.user = readSession(event.cookies.get('user'));

  // Server-side admin session (set by /api/admin/login), also signed. Kept
  // separate from the filer `user` so the admin isn't treated as a filer.
  const admin = readSession(event.cookies.get('admin'));
  event.locals.admin = admin && admin.id ? admin : null;
  event.locals.isAdmin = !!event.locals.admin;

  return resolve(event);
}