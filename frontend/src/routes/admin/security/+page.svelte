<script>
  import { onMount } from "svelte";
  import AdminNav from "$lib/AdminNav.svelte";

  let loading = $state(true);
  let enabled = $state(false);
  let busy = $state(false);
  let message = $state("");
  let error = $state("");
  let copied = $state(false);

  // enrollment state
  let setupMode = $state(false);
  let secret = $state("");
  let otpauth = $state("");
  let code = $state("");
  let disableCode = $state("");
  let showDisable = $state(false);

  // Security activity log
  let events = $state([]);
  let summary = $state(null);
  let eventsLoading = $state(true);

  onMount(async () => {
    try { if (!localStorage.getItem("admin")) { window.location.href = "/admin/login"; return; } } catch {}
    await refreshStatus();
    await loadEvents();
  });

  async function loadEvents() {
    eventsLoading = true;
    try {
      const r = await fetch("/api/admin/security-events?limit=50");
      if (r.ok) { const d = await r.json(); events = d.events || []; summary = d.summary || null; }
    } catch {}
    eventsLoading = false;
  }

  const EVENT_LABEL = {
    admin_login_success: "Login",
    admin_login_failed: "Failed login",
    admin_login_locked: "Lockout",
    admin_action: "Admin action",
    filer_login_failed: "Filer failed login",
  };
  const prettyEvent = (t) => EVENT_LABEL[t] || t;
  const prettyPath = (p) => (p || "").replace("/api/admin/", "").replace(/\/$/, "");
  function fmtWhen(s) { try { return new Date(s).toLocaleString(); } catch { return s; } }

  async function refreshStatus() {
    loading = true;
    try {
      const r = await fetch("/api/admin/mfa/status");
      if (r.status === 403) { window.location.href = "/admin/login"; return; }
      const d = await r.json();
      enabled = !!d.enabled;
    } catch { error = "Could not load MFA status."; }
    loading = false;
  }

  function loadQrLib() {
    return new Promise((resolve) => {
      if (window.QRCode) return resolve(true);
      const s = document.createElement("script");
      s.src = "https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js";
      s.onload = () => resolve(true);
      s.onerror = () => resolve(false);
      document.head.appendChild(s);
    });
  }

  async function renderQr() {
    const ok = await loadQrLib();
    const box = document.getElementById("qrbox");
    if (!box) return;
    box.innerHTML = "";
    if (ok && window.QRCode && otpauth) {
      new window.QRCode(box, { text: otpauth, width: 172, height: 172, correctLevel: window.QRCode.CorrectLevel.M });
    } else {
      box.innerHTML = '<span class="qr-fallback">Use the key below to add it manually.</span>';
    }
  }

  async function startSetup() {
    busy = true; error = ""; message = "";
    try {
      const r = await fetch("/api/admin/mfa/setup", { method: "POST" });
      if (r.status === 403) { window.location.href = "/admin/login"; return; }
      const d = await r.json();
      secret = d.secret; otpauth = d.otpauth;
      setupMode = true;
      setTimeout(renderQr, 0);
    } catch { error = "Could not start setup. Try again."; }
    busy = false;
  }

  async function copyKey() {
    try { await navigator.clipboard.writeText(secret); copied = true; setTimeout(() => (copied = false), 1500); } catch {}
  }

  async function confirmEnable() {
    error = ""; message = "";
    if (!/^\d{6}$/.test(code.trim())) { error = "Enter the 6-digit code from your app."; return; }
    busy = true;
    try {
      const r = await fetch("/api/admin/mfa/verify", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: code.trim() }),
      });
      const d = await r.json();
      if (r.ok) {
        enabled = true; setupMode = false; code = ""; secret = ""; otpauth = "";
        message = "Two-factor authentication is now ON. You'll need your app at every admin login.";
      } else {
        error = d.message || "Incorrect code.";
      }
    } catch { error = "Verification failed. Try again."; }
    busy = false;
  }

  function cancelSetup() { setupMode = false; code = ""; secret = ""; otpauth = ""; error = ""; }

  async function disableMfa() {
    error = ""; message = "";
    if (!/^\d{6}$/.test(disableCode.trim())) { error = "Enter a current 6-digit code to turn 2FA off."; return; }
    busy = true;
    try {
      const r = await fetch("/api/admin/mfa/disable", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: disableCode.trim() }),
      });
      const d = await r.json();
      if (r.ok) { enabled = false; disableCode = ""; showDisable = false; message = "Two-factor authentication is now OFF."; }
      else { error = d.message || "Incorrect code."; }
    } catch { error = "Could not disable 2FA. Try again."; }
    busy = false;
  }

  async function signOut() {
    try { await fetch("/api/admin/logout", { method: "POST" }); } catch {}
    try { localStorage.removeItem("admin"); } catch {}
    window.location.href = "/admin/login";
  }
</script>

<svelte:head><title>POE | Admin Security</title></svelte:head>

<div class="container">
  <AdminNav title="Admin Security" />

  <div class="card">
    <div class="card-head">
      <div class="shield" class:on={enabled}>
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>{#if enabled}<path d="m9 12 2 2 4-4"/>{:else}<path d="M12 8v4"/><path d="M12 16h.01"/>{/if}</svg>
      </div>
      <div class="card-head-text">
        <h3>Two-factor authentication</h3>
        <p class="sub">An extra code from an authenticator app at every admin login.</p>
      </div>
      {#if !loading}
        <span class="pill" class:pill-on={enabled}>{enabled ? "ON" : "OFF"}</span>
      {/if}
    </div>

    <div class="card-body">
      {#if loading}
        <p class="muted">Loading…</p>

      {:else if enabled && !setupMode}
        <div class="banner ok">
          <b>Two-factor authentication is active.</b>
          Every admin sign-in now requires your 6-digit code.
        </div>
        {#if !showDisable}
          <button class="btn-ghost danger-ghost" on:click={() => (showDisable = true)}>Turn off 2FA</button>
        {:else}
          <div class="disable-box">
            <label>Enter a current 6-digit code to turn 2FA off</label>
            <div class="inline">
              <input inputmode="numeric" maxlength="6" placeholder="000000" bind:value={disableCode} />
              <button class="btn-ghost danger-ghost" on:click={disableMfa} disabled={busy}>Disable</button>
              <button class="btn-text" on:click={() => { showDisable = false; disableCode = ''; error=''; }}>Cancel</button>
            </div>
          </div>
        {/if}

      {:else if setupMode}
        <div class="setup">
          <ol class="steps">
            <li>Open an authenticator app — <span class="apps">Google Authenticator, Microsoft Authenticator, Authy, 1Password</span>.</li>
            <li>Add a new account by scanning this QR code.</li>
            <li>Enter the 6-digit code it shows to finish.</li>
          </ol>

          <div class="qr-wrap">
            <div id="qrbox" class="qrbox"></div>
          </div>

          <div class="key-row">
            <span class="key-label">Can't scan? Enter this key manually</span>
            <div class="key-copy">
              <code>{secret}</code>
              <button class="btn-text" on:click={copyKey}>{copied ? "Copied ✓" : "Copy"}</button>
            </div>
          </div>

          <label>6-digit code from your app</label>
          <input class="code-input" inputmode="numeric" maxlength="6" placeholder="000000" bind:value={code} on:keydown={(e) => e.key === 'Enter' && confirmEnable()} />

          <div class="row">
            <button class="btn-primary" on:click={confirmEnable} disabled={busy}>{busy ? "Verifying…" : "Turn on 2FA"}</button>
            <button class="btn-text" on:click={cancelSetup} disabled={busy}>Cancel</button>
          </div>
        </div>

      {:else}
        <div class="banner off">
          Your admin account is protected by password only. Add 2FA for a second layer.
        </div>
        <button class="btn-primary" on:click={startSetup} disabled={busy}>{busy ? "Starting…" : "Enable 2FA"}</button>
      {/if}

      {#if error}<p class="msg err">{error}</p>{/if}
      {#if message}<p class="msg ok-msg">{message}</p>{/if}
    </div>
  </div>

  <!-- Recent security activity -->
  <div class="card log-card">
    <div class="card-head">
      <div class="shield"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 8v4l3 2"/><circle cx="12" cy="12" r="9"/></svg></div>
      <div class="card-head-text">
        <h3>Recent security activity</h3>
        <p class="sub">Admin logins, failed attempts, lockouts and admin actions.</p>
      </div>
      {#if summary}
        <span class="pill" class:pill-alert={Number(summary.locked_24h) > 0}>{summary.failed_24h} failed · {summary.locked_24h} locked (24h)</span>
      {/if}
    </div>
    <div class="log-body">
      {#if eventsLoading}
        <p class="muted">Loading…</p>
      {:else if events.length === 0}
        <p class="muted">No events recorded yet.</p>
      {:else}
        <table class="log">
          <thead><tr><th>When</th><th>Event</th><th>Who</th><th>IP</th><th>Details</th></tr></thead>
          <tbody>
            {#each events as e (e.id)}
              <tr>
                <td class="muted nowrap">{fmtWhen(e.created_at)}</td>
                <td><span class="tag tag-{e.event_type}">{prettyEvent(e.event_type)}</span></td>
                <td>{e.actor || "—"}</td>
                <td class="muted">{e.ip || "—"}</td>
                <td class="muted">{e.path ? prettyPath(e.path) : (e.detail || "—")}</td>
              </tr>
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

  .card { background: #fff; border: 1px solid #e7e3d9; border-radius: 12px; max-width: 560px; margin: 0 auto; box-shadow: 0 8px 26px rgba(26,58,92,0.07); overflow: hidden; }

  .card-head { display: flex; align-items: center; gap: 14px; padding: 22px 24px; border-bottom: 1px solid #efece4; background: linear-gradient(180deg,#fcfbf8,#fff); }
  .shield { flex: 0 0 auto; width: 44px; height: 44px; border-radius: 10px; display: flex; align-items: center; justify-content: center; background: #f1ede2; color: #9a7b2e; }
  .shield.on { background: #e7f3ec; color: #1b7a43; }
  .card-head-text { flex: 1 1 auto; min-width: 0; }
  .card-head h3 { margin: 0; color: #1a3a5c; font-size: 18px; }
  .sub { color: #6b6a66; font-size: 13.5px; margin: 3px 0 0; line-height: 1.45; }
  .pill { flex: 0 0 auto; font-size: 11px; font-weight: 700; letter-spacing: .08em; padding: 5px 11px; border-radius: 999px; background: #efe9dc; color: #9a5b00; }
  .pill-on { background: #dff2e6; color: #1b7a43; }

  .card-body { padding: 22px 24px 26px; }

  .banner { border-radius: 8px; padding: 13px 15px; font-size: 14px; line-height: 1.5; margin-bottom: 18px; }
  .banner.ok { background: #f0f8f3; border: 1px solid #cfe9d9; color: #1c5236; }
  .banner.off { background: #fbf7ee; border: 1px solid #ecdfc4; color: #6b5a2e; }

  .steps { margin: 0 0 18px; padding-left: 20px; color: #333; font-size: 14px; line-height: 1.7; }
  .steps .apps { color: #6b6a66; }

  .qr-wrap { display: flex; justify-content: center; margin-bottom: 18px; }
  .qrbox { width: 172px; height: 172px; display: flex; align-items: center; justify-content: center; padding: 10px; background: #fff; border: 1px solid #e7e3d9; border-radius: 10px; box-shadow: 0 2px 8px rgba(0,0,0,.04); }
  .qr-fallback { font-size: 12px; color: #999; text-align: center; padding: 0 10px; }

  .key-row { margin-bottom: 18px; }
  .key-label { display: block; font-size: 12.5px; color: #8a8984; margin-bottom: 6px; }
  .key-copy { display: flex; align-items: center; gap: 8px; }
  .key-copy code { flex: 1 1 auto; background: #f6f3ec; border: 1px solid #e7e3d9; border-radius: 6px; padding: 9px 12px; letter-spacing: 2px; font-size: 13.5px; color: #333; overflow-x: auto; white-space: nowrap; }

  label { display: block; font-size: 13px; color: #444; margin: 0 0 6px; font-weight: 600; }
  input { width: 100%; box-sizing: border-box; padding: 11px 14px; border: 1px solid #ccc; border-radius: 7px; font-size: 15px; }
  .code-input { letter-spacing: 8px; text-align: center; font-size: 20px; font-weight: 600; }
  .inline { display: flex; align-items: center; gap: 8px; }
  .inline input { width: 130px; letter-spacing: 4px; text-align: center; }

  .row { display: flex; align-items: center; gap: 12px; margin-top: 16px; }
  .btn-primary { background: #1a3a5c; color: #fff; border: none; border-radius: 7px; padding: 12px 20px; font-weight: 600; font-size: 14px; cursor: pointer; }
  .btn-primary:hover { background: #16324a; }
  .btn-primary:disabled { opacity: .6; cursor: default; }
  .btn-ghost { background: #fff; border: 1px solid #c9c4b8; border-radius: 7px; padding: 11px 16px; font-weight: 600; font-size: 14px; color: #1a3a5c; cursor: pointer; }
  .btn-ghost:hover { background: #f3efe6; }
  .danger-ghost { color: #a1392b; border-color: #e3c4bf; }
  .danger-ghost:hover { background: #fbf1ef; }
  .btn-text { background: none; border: none; color: #6b6a66; font-weight: 600; font-size: 14px; cursor: pointer; padding: 8px; }
  .btn-text:hover { color: #1a3a5c; }

  .disable-box { margin-top: 6px; padding: 16px; border: 1px solid #efece4; border-radius: 8px; background: #fbfaf7; }
  .disable-box label { font-weight: 600; }

  .muted { color: #8a8984; font-size: 13px; }
  .msg { margin: 16px 0 0; font-size: 14px; }
  .msg.err { color: #b3261e; }
  .msg.ok-msg { color: #1b7a43; }

  /* Activity log card */
  .log-card { margin-top: 22px; }
  .pill-alert { background: #fbe3e0 !important; color: #a1392b !important; }
  .log-body { padding: 8px 8px 12px; overflow-x: auto; }
  .log { width: 100%; border-collapse: collapse; font-size: 13px; }
  .log th { text-align: left; font-family: var(--mono, monospace); font-size: 10px; letter-spacing: .09em; text-transform: uppercase; color: #8a8984; padding: 8px 12px; border-bottom: 1px solid #ece8df; }
  .log td { padding: 9px 12px; border-bottom: 1px solid #f3f0e9; vertical-align: middle; }
  .nowrap { white-space: nowrap; }
  .tag { font-size: 11px; font-weight: 700; padding: 2px 8px; border-radius: 999px; background: #eef2f6; color: #4a6b8a; white-space: nowrap; }
  .tag-admin_login_success { background: #dff2e6; color: #1b7a43; }
  .tag-admin_login_failed { background: #fbefe0; color: #9a5b00; }
  .tag-admin_login_locked { background: #fbe3e0; color: #a1392b; }
  .tag-admin_action { background: #eef2f6; color: #2a5a86; }
</style>
