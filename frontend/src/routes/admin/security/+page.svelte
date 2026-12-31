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
  let total = $state(0);
  let range = $state("7d");
  let typeFilter = $state("all");
  let eventsLoading = $state(true);
  let loadingMore = $state(false);
  const PAGE = 50;

  const RANGE_LABEL = { "24h": "last 24 hours", "7d": "last 7 days", "30d": "last 30 days", all: "all time" };

  // Tabs + IP blocking
  let activeTab = $state("mfa"); // 'mfa' | 'activity' | 'blocked'
  let blocked = $state([]);
  let blockedLoading = $state(true);
  let newBlockIp = $state("");
  let newBlockReason = $state("");

  onMount(async () => {
    try { if (!localStorage.getItem("admin")) { window.location.href = "/admin/login"; return; } } catch {}
    await refreshStatus();
    await loadEvents(true);
    await loadBlocked();
  });

  async function loadBlocked() {
    blockedLoading = true;
    try { const r = await fetch("/api/admin/blocked-ips"); if (r.ok) blocked = (await r.json()).blocked || []; } catch {}
    blockedLoading = false;
  }
  const isBlocked = (ip) => blocked.some((b) => b.ip === ip);
  async function blockIp(ip, reason = "") {
    if (!ip || ip === "::1" || ip === "127.0.0.1") return;
    try {
      const r = await fetch("/api/admin/block-ip", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ip, reason }) });
      if (r.ok) await loadBlocked();
    } catch {}
  }
  async function addBlock() {
    const ip = newBlockIp.trim();
    if (!ip) return;
    await blockIp(ip, newBlockReason.trim());
    newBlockIp = ""; newBlockReason = "";
  }
  async function unblockIp(ip) {
    try {
      const r = await fetch("/api/admin/unblock-ip", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ip }) });
      if (r.ok) await loadBlocked();
    } catch {}
  }

  async function loadEvents(reset = true) {
    if (reset) eventsLoading = true; else loadingMore = true;
    const offset = reset ? 0 : events.length;
    try {
      const r = await fetch(`/api/admin/security-events?range=${range}&type=${typeFilter}&limit=${PAGE}&offset=${offset}`);
      if (r.ok) {
        const d = await r.json();
        events = reset ? (d.events || []) : [...events, ...(d.events || [])];
        total = d.total || 0;
        summary = d.summary || null;
      }
    } catch {}
    eventsLoading = false; loadingMore = false;
  }

  function setRange(r) { range = r; loadEvents(true); }
  function setType(t) { typeFilter = t; loadEvents(true); }

  const EVENT_LABEL = {
    admin_login_success: "Login",
    admin_login_failed: "Failed login",
    admin_login_locked: "Lockout",
    admin_action: "Admin action",
    admin_login_blocked: "Blocked IP",
    admin_access_denied: "Unauthorized",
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

  <div class="tabs">
    <button class="tab" class:active={activeTab === 'mfa'} on:click={() => (activeTab = 'mfa')}>
      Two-Factor Authentication
      <span class="tab-pill" class:on={enabled}>{enabled ? "ON" : "OFF"}</span>
    </button>
    <button class="tab" class:active={activeTab === 'activity'} on:click={() => (activeTab = 'activity')}>Activity Log</button>
    <button class="tab" class:active={activeTab === 'blocked'} on:click={() => (activeTab = 'blocked')}>
      Blocked IPs{#if blocked.length}<span class="tab-count">{blocked.length}</span>{/if}
    </button>
  </div>

  {#if activeTab === 'mfa'}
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

  {:else if activeTab === 'activity'}
  <!-- Recent security activity -->
  <div class="card log-card">
    <div class="card-head">
      <div class="shield"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 8v4l3 2"/><circle cx="12" cy="12" r="9"/></svg></div>
      <div class="card-head-text">
        <h3>Security activity</h3>
        <p class="sub">Admin logins, failed attempts, lockouts and admin actions.</p>
      </div>
      <button class="refresh" title="Refresh" on:click={() => loadEvents(true)} aria-label="Refresh">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-2.64-6.36"/><path d="M21 3v6h-6"/></svg>
      </button>
    </div>

    <!-- Summary stats for the selected range -->
    {#if summary}
      <div class="stats">
        <div class="stat"><span class="n">{summary.logins}</span><span class="l">Logins</span></div>
        <div class="stat"><span class="n amber">{summary.failed}</span><span class="l">Failed</span></div>
        <div class="stat"><span class="n red">{summary.locked}</span><span class="l">Lockouts</span></div>
        <div class="stat"><span class="n blue">{summary.actions}</span><span class="l">Admin actions</span></div>
      </div>
    {/if}

    <!-- Filters -->
    <div class="filters">
      <div class="chips">
        {#each [["all","All"],["login","Logins"],["failed","Failed"],["locked","Lockouts"],["action","Actions"]] as [val,label]}
          <button class="chip" class:active={typeFilter === val} on:click={() => setType(val)}>{label}</button>
        {/each}
      </div>
      <select class="range-sel" bind:value={range} on:change={() => loadEvents(true)}>
        <option value="24h">Last 24 hours</option>
        <option value="7d">Last 7 days</option>
        <option value="30d">Last 30 days</option>
        <option value="all">All time</option>
      </select>
    </div>

    <div class="log-body">
      {#if eventsLoading}
        <p class="muted pad">Loading…</p>
      {:else if events.length === 0}
        <p class="muted pad">No events in the {RANGE_LABEL[range]}.</p>
      {:else}
        <div class="log-scroll">
          <table class="log">
            <thead><tr><th>When</th><th>Event</th><th>Who</th><th>IP</th><th>Details</th></tr></thead>
            <tbody>
              {#each events as e (e.id)}
                <tr>
                  <td class="muted nowrap">{fmtWhen(e.created_at)}</td>
                  <td><span class="tag tag-{e.event_type}">{prettyEvent(e.event_type)}</span></td>
                  <td class="who">{e.actor || "—"}</td>
                  <td class="muted ip-cell">
                    <span>{e.ip || "—"}</span>
                    {#if e.ip && e.ip !== "::1" && e.ip !== "127.0.0.1"}
                      {#if isBlocked(e.ip)}
                        <span class="blocked-tag">blocked</span>
                      {:else}
                        <button class="block-btn" title="Block this IP from admin login" on:click={() => blockIp(e.ip, prettyEvent(e.event_type))}>Block</button>
                      {/if}
                    {/if}
                  </td>
                  <td class="muted">{e.path ? prettyPath(e.path) : (e.detail || "—")}</td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
        <div class="log-foot">
          <span class="muted">Showing {events.length} of {total}</span>
          {#if events.length < total}
            <button class="load-more" on:click={() => loadEvents(false)} disabled={loadingMore}>{loadingMore ? "Loading…" : "Load more"}</button>
          {/if}
        </div>
      {/if}
    </div>
  </div>

  {:else}
  <!-- Blocked IPs -->
  <div class="card">
    <div class="card-head">
      <div class="shield"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M5.6 5.6l12.8 12.8"/></svg></div>
      <div class="card-head-text">
        <h3>Blocked IPs</h3>
        <p class="sub">These addresses can't sign in to the admin. Add one below, or click <b>Block</b> on a row in the Activity Log.</p>
      </div>
    </div>
    <div class="card-body">
      <div class="block-add">
        <input placeholder="IP address (e.g. 203.0.113.5)" bind:value={newBlockIp} />
        <input placeholder="Reason (optional)" bind:value={newBlockReason} />
        <button class="btn-primary" on:click={addBlock} disabled={!newBlockIp.trim()}>Block IP</button>
      </div>
      {#if blockedLoading}
        <p class="muted" style="margin-top:14px">Loading…</p>
      {:else if blocked.length === 0}
        <p class="muted" style="margin-top:14px">No IP addresses are blocked.</p>
      {:else}
        <div class="log-scroll" style="margin-top:14px">
          <table class="log">
            <thead><tr><th>IP</th><th>Reason</th><th>Blocked by</th><th>When</th><th></th></tr></thead>
            <tbody>
              {#each blocked as b (b.ip)}
                <tr>
                  <td class="who">{b.ip}</td>
                  <td class="muted">{b.reason || "—"}</td>
                  <td class="muted">{b.blocked_by || "—"}</td>
                  <td class="muted nowrap">{fmtWhen(b.created_at)}</td>
                  <td><button class="block-btn unblock" on:click={() => unblockIp(b.ip)}>Unblock</button></td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
      {/if}
    </div>
  </div>
  {/if}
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

  .card { background: #fff; border: 1px solid #e7e3d9; border-radius: 12px; max-width: 880px; margin: 0 auto; box-shadow: 0 8px 26px rgba(26,58,92,0.07); overflow: hidden; }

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

  /* Tabs */
  .tabs { display: flex; gap: 6px; max-width: 880px; margin: 0 auto 18px; border-bottom: 1px solid #e4e0d6; flex-wrap: wrap; }
  .tab { display: inline-flex; align-items: center; gap: 8px; background: none; border: none; border-bottom: 2px solid transparent; margin-bottom: -1px; padding: 11px 16px; font-size: 14px; font-weight: 600; color: #6b6a66; cursor: pointer; }
  .tab:hover { color: #1a3a5c; }
  .tab.active { color: #1a3a5c; border-bottom-color: var(--gold, #c9a84c); }
  .tab-pill { font-size: 10px; font-weight: 700; letter-spacing: .05em; padding: 2px 7px; border-radius: 999px; background: #efe9dc; color: #9a5b00; }
  .tab-pill.on { background: #dff2e6; color: #1b7a43; }
  .tab-count { font-size: 11px; font-weight: 700; padding: 1px 7px; border-radius: 999px; background: #fbe3e0; color: #a1392b; }

  /* Block controls */
  .ip-cell { display: flex; align-items: center; gap: 8px; white-space: nowrap; }
  .block-btn { background: #fff; border: 1px solid #e3c4bf; color: #a1392b; border-radius: 6px; padding: 2px 9px; font-size: 11.5px; font-weight: 600; cursor: pointer; }
  .block-btn:hover { background: #fbf1ef; }
  .block-btn.unblock { border-color: #c9c4b8; color: #1a3a5c; }
  .block-btn.unblock:hover { background: #f3efe6; }
  .blocked-tag { font-size: 11px; font-weight: 700; color: #a1392b; background: #fbe3e0; border-radius: 999px; padding: 2px 8px; }
  .block-add { display: flex; gap: 10px; flex-wrap: wrap; }
  .block-add input { padding: 10px 13px; border: 1px solid #ccc; border-radius: 7px; font-size: 14px; }
  .block-add input:first-child { width: 220px; }
  .block-add input:nth-child(2) { flex: 1 1 200px; min-width: 160px; }

  /* Activity log card */
  .log-card { margin-top: 0; }
  .refresh { flex: 0 0 auto; background: #fff; border: 1px solid #e0dccf; border-radius: 8px; width: 34px; height: 34px; display: inline-flex; align-items: center; justify-content: center; color: #5f6b78; cursor: pointer; }
  .refresh:hover { background: #f3f0e9; color: #1a3a5c; }

  .stats { display: flex; gap: 10px; padding: 16px 24px 4px; flex-wrap: wrap; }
  .stat { flex: 1 1 90px; background: #faf8f3; border: 1px solid #efece4; border-radius: 9px; padding: 11px 14px; display: flex; flex-direction: column; gap: 2px; }
  .stat .n { font-family: "DM Serif Display", Georgia, serif; font-size: 24px; line-height: 1; color: #1a3a5c; }
  .stat .n.amber { color: #9a5b00; } .stat .n.red { color: #a1392b; } .stat .n.blue { color: #2a5a86; }
  .stat .l { font-size: 11px; text-transform: uppercase; letter-spacing: .06em; color: #8a8984; }

  .filters { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 14px 24px 12px; flex-wrap: wrap; border-bottom: 1px solid #efece4; }
  .chips { display: flex; gap: 6px; flex-wrap: wrap; }
  .chip { background: #f3f0e9; border: 1px solid transparent; border-radius: 999px; padding: 6px 13px; font-size: 12.5px; font-weight: 600; color: #5f6b78; cursor: pointer; }
  .chip:hover { background: #ece7dd; }
  .chip.active { background: #1a3a5c; color: #fff; }
  .range-sel { border: 1px solid #ccc; border-radius: 7px; padding: 7px 11px; font-size: 13px; background: #fff; color: #1a3a5c; cursor: pointer; }

  .log-body { padding: 0; }
  .pad { padding: 20px 24px; }
  /* Fixed-height scroll area so the card stays the same size as events grow. */
  .log-scroll { max-height: 360px; overflow: auto; }
  .log { width: 100%; border-collapse: collapse; font-size: 13px; }
  .log th { position: sticky; top: 0; z-index: 1; text-align: left; font-family: var(--mono, monospace); font-size: 10px; letter-spacing: .09em; text-transform: uppercase; color: #8a8984; padding: 11px 14px 9px; border-bottom: 1px solid #ece8df; background: #fcfbf8; }
  .log td { padding: 10px 14px; border-bottom: 1px solid #f3f0e9; vertical-align: middle; }
  .log tbody tr:hover { background: #fcfbf7; }
  .log .who { font-weight: 600; color: #333; }
  .nowrap { white-space: nowrap; }
  .tag { font-size: 11px; font-weight: 700; padding: 2px 9px; border-radius: 999px; background: #eef2f6; color: #4a6b8a; white-space: nowrap; }
  .tag-admin_login_success { background: #dff2e6; color: #1b7a43; }
  .tag-admin_login_failed { background: #fbefe0; color: #9a5b00; }
  .tag-admin_login_locked { background: #fbe3e0; color: #a1392b; }
  .tag-admin_login_blocked { background: #fbe3e0; color: #a1392b; }
  .tag-admin_access_denied { background: #f3e4f1; color: #8a3a7a; }
  .tag-admin_action { background: #eef2f6; color: #2a5a86; }

  .log-foot { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 13px 24px; font-size: 13px; }
  .load-more { background: #fff; border: 1px solid #c9c4b8; border-radius: 7px; padding: 8px 16px; font-weight: 600; font-size: 13px; color: #1a3a5c; cursor: pointer; }
  .load-more:hover { background: #f3efe6; }
  .load-more:disabled { opacity: .6; cursor: default; }
</style>
