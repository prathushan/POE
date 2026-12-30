<script>
  import { onMount } from "svelte";

  let admins = $state([]);
  let me = $state(null);
  let loading = $state(true);
  let busy = $state(false);
  let error = $state("");
  let message = $state("");

  // add form
  let newUsername = $state("");
  let newPassword = $state("");

  // inline password reset
  let pwFor = $state(null);
  let pwValue = $state("");

  onMount(async () => {
    try { if (!localStorage.getItem("admin")) { window.location.href = "/admin/login"; return; } } catch {}
    await load();
  });

  async function load() {
    loading = true; error = "";
    try {
      const r = await fetch("/api/admin/admins");
      if (r.status === 403) { window.location.href = "/admin/login"; return; }
      const d = await r.json();
      admins = d.admins || [];
      me = d.me;
    } catch { error = "Could not load admins."; }
    loading = false;
  }

  function fmtDate(s) { if (!s) return "—"; try { return new Date(s).toLocaleDateString(); } catch { return "—"; } }

  async function addAdmin() {
    error = ""; message = "";
    if (!newUsername.trim()) { error = "Enter a username."; return; }
    if (newPassword.length < 8) { error = "Temporary password must be at least 8 characters."; return; }
    busy = true;
    try {
      const r = await fetch("/api/admin/admins/create", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: newUsername.trim(), password: newPassword }),
      });
      const d = await r.json();
      if (r.ok) {
        message = `Admin "${d.admin.username}" created. Share the temporary password with them — they can enable 2FA from Security after signing in.`;
        newUsername = ""; newPassword = "";
        await load();
      } else { error = d.message || "Could not create admin."; }
    } catch { error = "Could not create admin."; }
    busy = false;
  }

  async function removeAdmin(a) {
    if (!confirm(`Remove admin "${a.username}"? This cannot be undone.`)) return;
    busy = true; error = ""; message = "";
    try {
      const r = await fetch("/api/admin/admins/delete", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: a.id }),
      });
      const d = await r.json();
      if (r.ok) { message = `Removed "${a.username}".`; await load(); } else { error = d.message || "Could not remove."; }
    } catch { error = "Could not remove admin."; }
    busy = false;
  }

  async function resetMfa(a) {
    if (!confirm(`Turn off 2FA for "${a.username}"? They'll re-enroll on next login.`)) return;
    busy = true; error = ""; message = "";
    try {
      const r = await fetch("/api/admin/admins/reset-mfa", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: a.id }),
      });
      const d = await r.json();
      if (r.ok) { message = `2FA reset for "${a.username}".`; await load(); } else { error = d.message || "Could not reset."; }
    } catch { error = "Could not reset 2FA."; }
    busy = false;
  }

  function openPw(a) { pwFor = pwFor === a.id ? null : a.id; pwValue = ""; error = ""; }

  async function savePw(a) {
    if (pwValue.length < 8) { error = "New password must be at least 8 characters."; return; }
    busy = true; error = ""; message = "";
    try {
      const r = await fetch("/api/admin/admins/set-password", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: a.id, password: pwValue }),
      });
      const d = await r.json();
      if (r.ok) { message = `Password updated for "${a.username}".`; pwFor = null; pwValue = ""; } else { error = d.message || "Could not update password."; }
    } catch { error = "Could not update password."; }
    busy = false;
  }

  async function signOut() {
    try { await fetch("/api/admin/logout", { method: "POST" }); } catch {}
    try { localStorage.removeItem("admin"); } catch {}
    window.location.href = "/admin/login";
  }
</script>

<svelte:head><title>POE | Manage Admins</title></svelte:head>

<div class="container">
  <div class="dash-head">
    <h2 class="title">Manage Admins</h2>
    <div class="dash-actions">
      <a class="users-btn" href="/admin/dashboard">
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M19 12H5"/><path d="m12 19-7-7 7-7"/></svg>
        Dashboard
      </a>
      <button type="button" class="signout-btn" on:click={signOut}>Sign out</button>
    </div>
  </div>

  <div class="card">
    <div class="card-body">
      <p class="intro">Give each person their own admin login so they can set up their own two-factor authentication. Share the temporary password privately; they'll enable 2FA from the <b>Security</b> page after signing in.</p>

      <!-- Add admin -->
      <div class="add-row">
        <input class="f-user" placeholder="username" bind:value={newUsername} autocomplete="off" />
        <input class="f-pass" type="text" placeholder="temporary password (min 8)" bind:value={newPassword} autocomplete="off" />
        <button class="btn-primary" on:click={addAdmin} disabled={busy}>Add admin</button>
      </div>

      {#if error}<p class="msg err">{error}</p>{/if}
      {#if message}<p class="msg ok">{message}</p>{/if}

      <!-- List -->
      {#if loading}
        <p class="muted">Loading…</p>
      {:else}
        <table class="admins">
          <thead>
            <tr><th>Username</th><th>2FA</th><th>Added</th><th class="r">Actions</th></tr>
          </thead>
          <tbody>
            {#each admins as a (a.id)}
              <tr>
                <td class="u">{a.username}{#if a.id === me}<span class="you">you</span>{/if}</td>
                <td><span class="pill" class:on={a.mfa_enabled}>{a.mfa_enabled ? "ON" : "OFF"}</span></td>
                <td class="muted">{fmtDate(a.created_at)}</td>
                <td class="r actions">
                  <button class="link" on:click={() => openPw(a)}>Password</button>
                  <button class="link" on:click={() => resetMfa(a)} disabled={!a.mfa_enabled}>Reset 2FA</button>
                  <button class="link danger" on:click={() => removeAdmin(a)} disabled={a.id === me}>Remove</button>
                </td>
              </tr>
              {#if pwFor === a.id}
                <tr class="pwrow">
                  <td colspan="4">
                    <div class="pwbox">
                      <span>New password for <b>{a.username}</b>:</span>
                      <input type="text" placeholder="min 8 characters" bind:value={pwValue} />
                      <button class="btn-primary sm" on:click={() => savePw(a)} disabled={busy}>Save</button>
                      <button class="link" on:click={() => (pwFor = null)}>Cancel</button>
                    </div>
                  </td>
                </tr>
              {/if}
            {/each}
          </tbody>
        </table>
      {/if}
    </div>
  </div>
</div>

<style>
  .container { padding: 40px 10px 64px !important; background: var(--paper); min-height: calc(100vh - 430px); }
  .dash-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; margin-bottom: 25px; }
  .title { font-size: 28px; color: #1a3a5c; font-family: "DM Serif Display", Georgia, serif; margin-bottom: 0; }
  .dash-actions { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
  .users-btn { display: inline-flex; align-items: center; gap: 6px; background: var(--gold); color: var(--blue); border: none; border-radius: 6px; padding: 9px 15px; font-family: var(--sans); font-size: 13px; font-weight: 600; text-decoration: none; white-space: nowrap; cursor: pointer; }
  .users-btn:hover { background: #d4b45a; }
  .signout-btn { background: none; border: 1px solid #c9c4b8; border-radius: 6px; padding: 8px 14px; font-family: var(--sans); font-size: 13px; font-weight: 600; color: #1a3a5c; cursor: pointer; }
  .signout-btn:hover { background: #efe9dc; }

  .card { background: #fff; border: 1px solid #e7e3d9; border-radius: 12px; max-width: 760px; margin: 0 auto; box-shadow: 0 8px 26px rgba(26,58,92,0.07); overflow: hidden; }
  .card-body { padding: 24px; }
  .intro { color: #5f5e5a; font-size: 14px; line-height: 1.55; margin: 0 0 18px; }

  .add-row { display: flex; gap: 10px; flex-wrap: wrap; margin-bottom: 8px; }
  .add-row input { padding: 10px 13px; border: 1px solid #ccc; border-radius: 7px; font-size: 14px; }
  .f-user { width: 180px; } .f-pass { flex: 1 1 240px; min-width: 200px; }

  .admins { width: 100%; border-collapse: collapse; margin-top: 16px; font-size: 14px; }
  .admins th { text-align: left; font-family: var(--mono, monospace); font-size: 10px; letter-spacing: .1em; text-transform: uppercase; color: #8a8984; padding: 8px 10px; border-bottom: 1px solid #ece8df; }
  .admins td { padding: 11px 10px; border-bottom: 1px solid #f1eee7; vertical-align: middle; }
  .admins .r { text-align: right; }
  .u { font-weight: 600; color: #1a3a5c; }
  .you { margin-left: 7px; font-size: 10px; font-weight: 700; letter-spacing: .06em; background: #eef2f6; color: #4a6b8a; padding: 2px 6px; border-radius: 4px; text-transform: uppercase; }
  .muted { color: #8a8984; }
  .pill { font-size: 11px; font-weight: 700; letter-spacing: .06em; padding: 3px 9px; border-radius: 999px; background: #efe9dc; color: #9a5b00; }
  .pill.on { background: #dff2e6; color: #1b7a43; }

  .actions { white-space: nowrap; }
  .link { background: none; border: none; color: #2a5a86; font-weight: 600; font-size: 13px; cursor: pointer; padding: 5px 7px; border-radius: 5px; }
  .link:hover { background: #eef2f6; }
  .link.danger { color: #a1392b; }
  .link.danger:hover { background: #fbf1ef; }
  .link:disabled { color: #bdbbb4; cursor: default; background: none; }

  .pwrow td { background: #fbfaf7; }
  .pwbox { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; font-size: 14px; color: #444; }
  .pwbox input { padding: 8px 12px; border: 1px solid #ccc; border-radius: 6px; font-size: 14px; width: 220px; }

  .btn-primary { background: #1a3a5c; color: #fff; border: none; border-radius: 7px; padding: 10px 16px; font-weight: 600; font-size: 14px; cursor: pointer; }
  .btn-primary:hover { background: #16324a; }
  .btn-primary.sm { padding: 8px 14px; }
  .btn-primary:disabled { opacity: .6; cursor: default; }

  .msg { margin: 14px 0 0; font-size: 14px; }
  .msg.err { color: #b3261e; }
  .msg.ok { color: #1b7a43; }
</style>
