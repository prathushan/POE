import { json } from '@sveltejs/kit';

// Clear the server-side admin session cookie (set by /api/admin/login). Called by
// the admin "Sign out" action alongside clearing the client-side localStorage flag.
export const POST = async ({ cookies }) => {
  cookies.delete('admin', { path: '/' });
  return json({ success: true });
};
