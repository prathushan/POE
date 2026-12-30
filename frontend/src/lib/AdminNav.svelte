<script>
  // Shared admin top bar — same buttons on every admin page so the nav never
  // changes as you move around. `title` is the page title shown on the left;
  // `children` is for page-specific actions (e.g. the dashboard's Export).
  let { title = "", children } = $props();

  async function signOut() {
    try { await fetch("/api/admin/logout", { method: "POST" }); } catch {}
    try { localStorage.removeItem("admin"); } catch {}
    window.location.href = "/admin/login";
  }
</script>

<div class="dash-head">
  <h2 class="title">{title}</h2>
  <div class="dash-actions">
    <a class="nav-btn" href="/admin/dashboard" title="Dashboard">
      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M9 22V12h6v10"/></svg>
      Dashboard
    </a>
    <a class="nav-btn" href="/admin/submit" title="Upload a filing as POE admin">
      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14"/><path d="M5 12h14"/></svg>
      Submit a filing
    </a>
    <a class="nav-btn" href="/admin/users" title="Manage filer accounts and CIKs">
      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>
      Filers
    </a>
    <a class="nav-btn" href="/admin/security" title="Two-factor authentication for the admin login">
      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
      Security
    </a>
    {@render children?.()}
    <button type="button" class="signout-btn" on:click={signOut}>Sign out</button>
  </div>
</div>

<style>
  .dash-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; margin-bottom: 25px; }
  .title { font-size: 28px; color: #1a3a5c; font-family: "DM Serif Display", Georgia, serif; margin-bottom: 0; }
  .dash-actions { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
  .nav-btn { display: inline-flex; align-items: center; gap: 6px; background: var(--gold); color: var(--blue); border: none; border-radius: 6px; padding: 9px 15px; font-family: var(--sans); font-size: 13px; font-weight: 600; line-height: normal; text-decoration: none; white-space: nowrap; cursor: pointer; }
  .nav-btn:hover { background: #d4b45a; }
  .nav-btn svg { flex: 0 0 auto; display: block; }
  .signout-btn { background: none; border: 1px solid #c9c4b8; border-radius: 6px; padding: 8px 14px; font-family: var(--sans); font-size: 13px; font-weight: 600; color: #1a3a5c; cursor: pointer; white-space: nowrap; }
  .signout-btn:hover { background: #efe9dc; }
</style>
