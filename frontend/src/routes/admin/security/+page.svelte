<script>
  import { onMount } from "svelte";

  let loading = $state(true);
  let enabled = $state(false);
  let busy = $state(false);
  let message = $state("");
  let error = $state("");

  // enrollment state
  let setupMode = $state(false);
  let secret = $state("");
  let otpauth = $state("");
  let code = $state("");
  let disableCode = $state("");

  onMount(async () => {
    try { if (!localStorage.getItem("admin")) { window.location.href = "/admin/login"; return; } } catch {}
    await refreshStatus();
  });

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
      new window.QRCode(box, { text: otpauth, width: 180, height: 180, correctLevel: window.QRCode.CorrectLevel.M });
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
    if (!/^\d{6}$/.test(disableCode.trim())) { error = "Enter a current 6-digit code to turn MFA off."; return; }
    busy = true;
    try {
      const r = await fetch("/api/admin/mfa/disable", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: disableCode.trim() }),
      });
      const d = await r.json();
      if (r.ok) { enabled = false; disableCode = ""; message = "Two-factor authentication is now OFF."; }
      else { error = d.message || "Incorrect code."; }
    } catch { error = "Could not disable MFA. Try again."; }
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
  <div class="dash-head">
    <h2 class="title">Admin Security</h2>
    <div class="dash-actions">
      <a class="users-btn" href="/admin/dashboard">
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M19 12H5"/><path d="m12 19-7-7 7-7"/></svg>
        Dashboard
      </a>
      <button type="button" class="signout-btn" on:click={signOut}>Sign out</button>
    </div>
  </div>

  <div class="card">
    <h3>Two-factor authentication (2FA)</h3>
    <p class="sub">Protect the admin login with a code from an authenticator app (Google Authenticator, Microsoft Authenticator, Authy, 1Password…).</p>

    {#if loading}
      <p class="muted">Loading…</p>
    {:else if enabled && !setupMode}
      <p class="status on">● 2FA is ON</p>
      <p class="sub">Every admin sign-in now requires your 6-digit code.</p>
      <div class="danger">
        <label>Turn 2FA off (enter a current code)</label>
        <input inputmode="numeric" maxlength="6" placeholder="6-digit code" bind:value={disableCode} />
        <button class="btn-ghost" on:click={disableMfa} disabled={busy}>Disable 2FA</button>
      </div>
    {:else if setupMode}
      <ol class="steps">
        <li>Open your authenticator app and add a new account.</li>
        <li><b>Scan this QR code</b> — or enter the key manually:</li>
      </ol>
      <div id="qrbox" class="qrbox"></div>
      <div class="key">
        <span class="muted">Can't scan? Enter this key:</span>
        <code>{secret}</code>
      </div>
      <label>Then enter the 6-digit code it shows:</label>
      <input inputmode="numeric" maxlength="6" placeholder="6-digit code" bind:value={code} on:keydown={(e) => e.key === 'Enter' && confirmEnable()} />
      <div class="row">
        <button class="btn-primary" on:click={confirmEnable} disabled={busy}>Turn on 2FA</button>
        <button class="btn-ghost" on:click={cancelSetup} disabled={busy}>Cancel</button>
      </div>
    {:else}
      <p class="status off">● 2FA is OFF</p>
      <button class="btn-primary" on:click={startSetup} disabled={busy}>Enable 2FA</button>
    {/if}

    {#if error}<p class="msg err">{error}</p>{/if}
    {#if message}<p class="msg ok">{message}</p>{/if}
  </div>
</div>

<style>
  .container { padding: 40px 10px 0 !important; background: var(--paper); }
  .dash-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; margin-bottom: 25px; }
  .title { font-size: 28px; color: #1a3a5c; font-family: "DM Serif Display", Georgia, serif; margin-bottom: 0; }
  .dash-actions { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
  .users-btn { display: inline-flex; align-items: center; gap: 6px; background: var(--gold); color: var(--blue); border: none; border-radius: 6px; padding: 9px 15px; font-family: var(--sans); font-size: 13px; font-weight: 600; text-decoration: none; white-space: nowrap; cursor: pointer; }
  .users-btn:hover { background: #d4b45a; }
  .signout-btn { background: none; border: 1px solid #c9c4b8; border-radius: 6px; padding: 8px 14px; font-family: var(--sans); font-size: 13px; font-weight: 600; color: #1a3a5c; cursor: pointer; }
  .signout-btn:hover { background: #efe9dc; }

  .card { background: #fff; border: 1px solid var(--g2, #e4e0d6); border-radius: 10px; padding: 26px; max-width: 520px; box-shadow: 0 10px 30px rgba(0,0,0,0.06); }
  .card h3 { margin: 0 0 6px; color: #1a3a5c; }
  .sub { color: #6b6a66; font-size: 14px; margin: 0 0 16px; line-height: 1.5; }
  .muted { color: #8a8984; font-size: 13px; }
  .status { font-weight: 700; font-size: 15px; margin: 6px 0; }
  .status.on { color: #1b7a43; }
  .status.off { color: #9a5b00; }
  .steps { margin: 0 0 14px; padding-left: 18px; color: #333; font-size: 14px; line-height: 1.6; }
  .qrbox { width: 180px; height: 180px; margin: 6px 0 14px; display: flex; align-items: center; justify-content: center; }
  .key { margin-bottom: 16px; font-size: 13px; }
  .key code { display: inline-block; margin-top: 4px; background: #f4f1ea; border: 1px solid #e4e0d6; border-radius: 5px; padding: 6px 10px; letter-spacing: 2px; font-size: 14px; }
  label { display: block; font-size: 13px; color: #444; margin: 10px 0 5px; }
  input { width: 100%; box-sizing: border-box; padding: 11px 14px; border: 1px solid #ccc; border-radius: 6px; font-size: 15px; letter-spacing: 3px; }
  .row { display: flex; gap: 10px; margin-top: 14px; }
  .btn-primary { background: #1a3a5c; color: #fff; border: none; border-radius: 6px; padding: 11px 18px; font-weight: 600; cursor: pointer; }
  .btn-primary:hover { background: #16324a; }
  .btn-primary:disabled { opacity: .6; cursor: default; }
  .btn-ghost { background: #fff; border: 1px solid #c9c4b8; border-radius: 6px; padding: 11px 16px; font-weight: 600; color: #1a3a5c; cursor: pointer; }
  .btn-ghost:hover { background: #efe9dc; }
  .danger { margin-top: 18px; padding-top: 16px; border-top: 1px solid #eee; }
  .msg { margin-top: 14px; font-size: 14px; }
  .msg.err { color: #b3261e; }
  .msg.ok { color: #1b7a43; }
</style>
