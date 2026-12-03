import { redirect } from '@sveltejs/kit';

// Legacy route retired. The old "account settings" link pointed here; it now
// lives at /account, so forward any stale /dashboard link/bookmark there.
export const load = async () => {
  throw redirect(302, '/account');
};
