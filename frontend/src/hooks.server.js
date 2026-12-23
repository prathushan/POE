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

export async function handle({ event, resolve }) {
  const cookie = event.cookies.get('user');
 
  console.log("HOOK COOKIE:", cookie); // 🔍 debug
 
  if (cookie) {
    try {
      event.locals.user = JSON.parse(cookie);
    } catch (e) {
      console.log("PARSE ERROR:", e);
      event.locals.user = null;
    }
  } else {
    event.locals.user = null;
  }

  // Server-side admin session (set by /api/admin/login). Kept separate from the
  // filer `user` so the admin isn't treated as a filer elsewhere.
  event.locals.isAdmin = false;
  const adminCookie = event.cookies.get('admin');
  if (adminCookie) {
    try {
      const a = JSON.parse(adminCookie);
      if (a && a.id) event.locals.isAdmin = true;
    } catch { /* ignore a malformed admin cookie */ }
  }

  return resolve(event);
}