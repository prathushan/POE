<script>
  import { onMount } from "svelte";

  let adminUser = $state(null);
  let users = $state([]);
  let loading = $state(true);
  let search = $state("");
  let toast = $state("");

  // Pagination — 10 per page, matching My Proposals / Solicitations.
  const PAGE_SIZE = 10;
  let page = $state(1);

  // Filters
  let onlyPending = $state(false);
  let onlyUnverified = $state(false);

  // Edit popup state
  let editUser = $state(null); // the account open in the Edit dialog
  let editCik = $state("");    // CIK input value in the dialog
  let cikEditing = $state(false); // CIK shown read-only (false) vs. editable (true)
  let busy = $state(false);    // an action is in flight

  let toastTimer;
  function flash(msg) {
    toast = msg;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (toast = ""), 3200);
  }

  onMount(async () => {
    const admin = localStorage.getItem("admin");
    if (!admin) { window.location.href = "/admin/login"; return; }
    try { adminUser = JSON.parse(admin); } catch { adminUser = null; }
    await load();
  });

  async function load(silent = false) {
    if (!silent) loading = true;
    try {
      const res = await fetch("/api/admin/users");
      users = res.ok ? await res.json() : [];
    } finally {
      if (!silent) loading = false;
    }
  }

  const hasPending = (u) => !!u && (u.pending_cik != null || u.pending_org_name != null);
  const pendingCount = $derived(users.filter(hasPending).length);
  const unverifiedCount = $derived(users.filter((u) => !u.verified).length);

  const filtered = $derived.by(() => {
    let rows = users;
    if (onlyPending) rows = rows.filter(hasPending);
    if (onlyUnverified) rows = rows.filter((u) => !u.verified);
    const t = search.trim().toLowerCase();
    if (!t) return rows;
    return rows.filter(
      (u) =>
        (u.org_name || "").toLowerCase().includes(t) ||
        (u.email || "").toLowerCase().includes(t) ||
        (u.contact_name || "").toLowerCase().includes(t) ||
        (u.cik || "").includes(t) ||
        (u.pending_cik || "").includes(t)
    );
  });

  const totalPages = $derived(Math.max(1, Math.ceil(filtered.length / PAGE_SIZE)));
  const pageRows = $derived(filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE));
  const rangeStart = $derived(filtered.length === 0 ? 0 : (page - 1) * PAGE_SIZE + 1);
  const rangeEnd = $derived(Math.min(page * PAGE_SIZE, filtered.length));

  $effect(() => { if (page > totalPages) page = totalPages; });
  // If nothing is awaiting review, the chip is hidden — drop the filter too.
  $effect(() => { if (pendingCount === 0 && onlyPending) onlyPending = false; });
  let lastKey = "";
  $effect(() => {
    const key = search + "|" + onlyPending + "|" + onlyUnverified;
    if (key !== lastKey) { lastKey = key; page = 1; }
  });

  const edgar = (cik) =>
    "https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&CIK=" +
    encodeURIComponent((cik || "").trim());

  const emailDomain = (email) => {
    const e = (email || "").trim();
    return e.includes("@") ? e.split("@").pop() : "";
  };
  const plural = (n, one, many) => `${n ?? 0} ${(n === 1 ? one : many)}`;

  function openEdit(u) { editUser = u; editCik = u.cik || ""; cikEditing = false; }
  function closeEdit() { if (!busy) { editUser = null; editCik = ""; cikEditing = false; } }
  function startCikEdit() { editCik = editUser?.cik || ""; cikEditing = true; }
  function cancelCikEdit() { cikEditing = false; editCik = editUser?.cik || ""; }

  // Re-point editUser at the freshly loaded row so the dialog reflects saved state.
  function syncEdit() {
    if (!editUser) return;
    editUser = users.find((x) => x.id === editUser.id) || null;
  }

  async function saveCik() {
    if (busy || !editUser) return;
    busy = true;
    try {
      const res = await fetch("/api/admin/update-user-cik", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: editUser.id, cik: editCik, changed_by: adminUser?.email || null }),
      });
      const data = await res.json();
      if (res.ok) {
        await load(true);
        syncEdit();
        editCik = editUser?.cik || "";
        cikEditing = false;
        flash(data.unchanged ? "CIK unchanged." : "CIK updated.");
      } else {
        flash(data.message || "Update failed.");
      }
    } catch {
      flash("Update failed. Please try again.");
    } finally {
      busy = false;
    }
  }

  // Status + pending-request actions all go through review-user-change.
  async function act(action) {
    if (busy || !editUser) return;
    busy = true;
    try {
      const res = await fetch("/api/admin/review-user-change", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: editUser.id, action, changed_by: adminUser?.email || null }),
      });
      const data = await res.json();
      if (res.ok) {
        await load(true);
        syncEdit();
        if (editUser) editCik = editUser.cik || "";
        flash(
          action === "approve" ? "Requested change approved — account verified."
          : action === "reject" ? "Requested change rejected."
          : action === "verify" ? "Account marked verified."
          : "Account set back to pending."
        );
      } else {
        flash(data.message || "Could not complete the action.");
      }
    } catch {
      flash("Could not complete the action. Please try again.");
    } finally {
      busy = false;
    }
  }

  function signOut() {
    try { localStorage.removeItem("admin"); } catch {}
    window.location.href = "/admin/login";
  }
</script>

<svelte:head>
  <title>POE | Admin · Users</title>
</svelte:head>

<svelte:window on:keydown={(e) => { if (e.key === "Escape") closeEdit(); }} />

{#if toast}
  <div class="admin-toast" role="status">{toast}</div>
{/if}

<div class="container">
  <div class="header"></div>
  <div class="dash-head">
    <h2 class="title">Filer Accounts</h2>
    <div class="dash-actions">
      <a class="btn-nav" href="/admin/dashboard">
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M19 12H5"/><path d="m12 19-7-7 7-7"/></svg>
        Dashboard
      </a>
      <button type="button" class="btn btn-ghost" on:click={signOut}>Sign out</button>
    </div>
  </div>

  <p class="sub">
    Open <b>Edit</b> on any account to see its details and manage the CIK or verification status.
  </p>

  {#if loading}
    <div class="poe-loader"><div class="poe-spinner"><span>POE</span></div><p>Loading users…</p></div>
  {:else}
    <div class="filter-bar">
      <input class="admin-search" type="search" bind:value={search} placeholder="Search organization, email, contact, CIK…" />
      {#if pendingCount > 0}
        <button type="button" class="chip has-pending" class:active={onlyPending} on:click={() => (onlyPending = !onlyPending)} title="Accounts with a change awaiting review">
          Needs review <span class="chip-count">{pendingCount}</span>
        </button>
      {/if}
      <button type="button" class="chip neutral" class:active={onlyUnverified} on:click={() => (onlyUnverified = !onlyUnverified)} title="Accounts not yet verified">
        Unverified <span class="chip-count">{unverifiedCount}</span>
      </button>
      <span class="result-count">{rangeStart}–{rangeEnd} of {filtered.length}</span>
    </div>

    <div class="table-wrap">
      <table class="user-table">
        <thead>
          <tr>
            <th>Organization</th>
            <th>Email</th>
            <th class="center">Filings</th>
            <th>Account status</th>
            <th>Organization CIK</th>
            <th>Last CIK Change</th>
            <th class="center">Edit</th>
          </tr>
        </thead>
        <tbody>
          {#each pageRows as u (u.id)}
            <tr class:pending-row={hasPending(u)}>
              <td>
                <div class="org-name">{u.org_name || "—"}</div>
                <div class="sub-line">{u.contact_name || "No contact name"}</div>
              </td>
              <td class="email"><span class="email-text" title={u.email || ""}>{u.email || "—"}</span></td>
              <td class="center num">{u.filing_count ?? 0}</td>
              <td>
                {#if u.verified}
                  <span class="pill ok">Verified</span>
                {:else}
                  <span class="pill pending">Not verified</span>
                {/if}
                {#if hasPending(u)}<div class="needs-tag">Review requested</div>{/if}
              </td>
              <td class="cik-val">{u.cik || "—"}</td>
              <td class="change">
                {#if u.cik_updated_at}
                  <div>{u.cik_updated_at}</div>
                  {#if u.cik_updated_by}<div class="sub-line">by {u.cik_updated_by}</div>{/if}
                {:else}<span class="dash">—</span>{/if}
              </td>
              <td class="center">
                <button class="icon-btn" title="Edit account" aria-label="Edit account" on:click={() => openEdit(u)}>
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>
                </button>
              </td>
            </tr>
          {/each}
          {#if pageRows.length === 0}
            <tr><td colspan="7" class="empty">
              {#if onlyPending}
                No accounts are awaiting review.
              {:else if onlyUnverified}
                No unverified accounts — every account is verified.
              {:else if search.trim()}
                No accounts match “{search.trim()}”.
              {:else}
                No accounts yet.
              {/if}
            </td></tr>
          {/if}
        </tbody>
      </table>
    </div>

    {#if totalPages > 1}
      <div class="mp-pager">
        <button class="btn btn-ghost btn-sm" disabled={page === 1} on:click={() => (page = Math.max(1, page - 1))}>← Prev</button>
        <span class="mp-pg-info">Page {page} of {totalPages}</span>
        <button class="btn btn-ghost btn-sm" disabled={page === totalPages} on:click={() => (page = Math.min(totalPages, page + 1))}>Next →</button>
      </div>
    {/if}
  {/if}
</div>

{#if editUser}
  <div class="modal-overlay" on:click={closeEdit} role="presentation">
    <div class="modal" on:click|stopPropagation role="dialog" aria-modal="true" aria-label="Edit account">
      <div class="modal-head">
        <h3>Account Details</h3>
        <button class="modal-x" aria-label="Close" on:click={closeEdit}>×</button>
      </div>

      <div class="modal-body">
        <!-- ORGANIZATION -->
        <div class="sec">
          <div class="sec-title">Organization</div>
          <dl class="kv">
            <dt>Organization name</dt><dd class="strong">{editUser.org_name || "—"}</dd>

            <dt>Organization CIK</dt>
            <dd>
              {#if cikEditing}
                <div class="cik-row">
                  <input id="edit-cik" class="edit-input" bind:value={editCik} placeholder="10-digit CIK (or leave blank)" disabled={busy} />
                  <button class="btn btn-primary btn-sm" on:click={saveCik} disabled={busy}>Save</button>
                  <button class="btn btn-ghost btn-sm" on:click={cancelCikEdit} disabled={busy}>Cancel</button>
                </div>
                <div class="field-foot">
                  <span class="field-help">Sets the default CIK for this filer's future submissions. Past filings keep their value.</span>
                  {#if editCik.trim()}<a class="edgar-link" href={edgar(editCik)} target="_blank" rel="noopener">Check on SEC EDGAR →</a>{/if}
                </div>
              {:else}
                <div class="cik-display">
                  <span class="cik-val">{editUser.cik || "—"}</span>
                  <button class="inline-edit" title="Edit CIK" aria-label="Edit CIK" on:click={startCikEdit}>
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>
                  </button>
                  {#if editUser.cik}<a class="edgar-link" href={edgar(editUser.cik)} target="_blank" rel="noopener">SEC EDGAR →</a>{/if}
                </div>
              {/if}
            </dd>

            <dt>Email domain</dt>
            <dd>{emailDomain(editUser.email) || "—"}</dd>
          </dl>
        </div>

        <!-- CONTACT -->
        <div class="sec">
          <div class="sec-title">Contact</div>
          <dl class="kv">
            <dt>Contact name</dt><dd>{editUser.contact_name || "—"}</dd>
            <dt>Contact email</dt><dd>{editUser.email || "—"}</dd>
          </dl>
        </div>

        <!-- PENDING REQUEST -->
        {#if hasPending(editUser)}
          <div class="review-box">
            <div class="review-label">Filer requested a change</div>
            {#if editUser.pending_org_name}<div class="review-item">Organization name → <b>{editUser.pending_org_name}</b></div>{/if}
            {#if editUser.pending_cik}<div class="review-item">CIK → <b>{editUser.pending_cik}</b> <a class="edgar-link" href={edgar(editUser.pending_cik)} target="_blank" rel="noopener">verify →</a></div>{/if}
            <div class="review-actions">
              <button class="btn btn-success btn-sm" on:click={() => act("approve")} disabled={busy}>Approve &amp; verify</button>
              <button class="btn btn-danger btn-sm" on:click={() => act("reject")} disabled={busy}>Reject</button>
            </div>
          </div>
        {/if}

        <!-- ACCOUNT -->
        <div class="sec">
          <div class="sec-title">Account</div>
          <dl class="kv">
            <dt>Status</dt>
            <dd>
              <div class="status-line">
                <span class="status-ind {editUser.verified ? 'ok' : 'pending'}">{editUser.verified ? "Verified" : "Not verified"}</span>
                {#if editUser.verified}
                  <button class="btn btn-warn btn-xs" on:click={() => act("unverify")} disabled={busy}>Set to pending</button>
                {:else}
                  <button class="btn btn-success btn-xs" on:click={() => act("verify")} disabled={busy}>Verify account</button>
                {/if}
              </div>
              <p class="info-note">
                {#if editUser.verified}
                  Changing this sets the account back to <b>Not verified</b>, which the filer sees in their own Account Settings. Use it only if the account was verified by mistake.
                {:else}
                  Verifying marks this organization as confirmed — the filer sees the updated status in their own Account Settings. It doesn't approve their filings, which are reviewed separately in the <a href="/admin/dashboard">dashboard</a>.
                {/if}
              </p>
            </dd>

            <dt>Registered on</dt><dd>{editUser.registered || "—"}</dd>

            <dt>Filings</dt>
            <dd>{plural(editUser.proposal_count, "proposal", "proposals")} · {plural(editUser.solicitation_count, "solicitation", "solicitations")}</dd>
          </dl>
        </div>
      </div>

      <div class="modal-actions">
        <button class="btn btn-ghost" on:click={closeEdit} disabled={busy}>Done</button>
      </div>
    </div>
  </div>
{/if}

<style>
  .container {
    max-width: 1200px; margin: 0 auto; padding: 40px 20px 60px;
    font-family: var(--sans, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif);
    color: var(--ink, #2b2f36);
  }
  .header { height: 0; }

  .dash-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
  .title { font-size: 28px; color: #1a3a5c; margin: 0; font-family: var(--serif, "DM Serif Display", Georgia, serif); }
  .dash-actions { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
  .sub { font-size: 13px; color: var(--g4, #7a746a); line-height: 1.55; max-width: 760px; margin: 14px 0 18px; }
  .sub a { color: var(--blue, #27418a); }

  .filter-bar { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; margin-bottom: 14px; }
  .admin-search {
    flex: 1 1 300px; min-width: 0; font-family: var(--sans, inherit); font-size: 13.5px;
    padding: 9px 12px; border: 1px solid var(--g2, #d4cfc5); border-radius: 7px; background: #fff; color: var(--ink, #2b2f36);
  }
  .admin-search:focus { outline: none; border-color: var(--blue, #27418a); box-shadow: 0 0 0 3px rgba(39,65,138,0.08); }
  .result-count { font-size: 12px; color: var(--g4, #7a746a); font-family: var(--mono, monospace); white-space: nowrap; margin-left: auto; }

  .chip {
    display: inline-flex; align-items: center; gap: 7px; white-space: nowrap;
    background: #fff; border: 1px solid var(--g2, #d4cfc5); border-radius: 7px;
    padding: 8px 12px; font-family: var(--sans, inherit); font-size: 12.5px; font-weight: 600;
    color: var(--g4, #7a746a); cursor: pointer;
  }
  .chip.has-pending { color: #92610a; border-color: #f2d79a; background: #fdf6e8; }
  .chip.active { color: #fff; background: #92610a; border-color: #92610a; }
  .chip.neutral.active { background: var(--blue, #27418a); border-color: var(--blue, #27418a); }
  .chip-count {
    display: inline-grid; place-items: center; min-width: 18px; height: 18px; padding: 0 5px;
    border-radius: 9px; font-size: 11px; font-weight: 700; background: #eceae4; color: #6b6a64;
  }
  .chip.has-pending .chip-count { background: #f2d79a; color: #7a5208; }
  .chip.active .chip-count { background: rgba(255,255,255,0.25); color: #fff; }

  /* Buttons — match the admin dashboard header buttons exactly. */
  .btn {
    display: inline-flex; align-items: center; justify-content: center; text-decoration: none;
    border: 1px solid #c9c4b8; background: #fff; color: var(--blue, #1a3a5c);
    border-radius: 6px; padding: 8px 14px; font-size: 13px; font-weight: 600; line-height: normal;
    cursor: pointer; white-space: nowrap; font-family: var(--sans, inherit);
    transition: background 0.12s, border-color 0.12s, color 0.12s;
  }
  .btn:hover { background: #efe9dc; }
  .btn:disabled { opacity: 0.55; cursor: default; }
  .btn-sm { padding: 6px 12px; font-size: 12.5px; }
  .btn-primary { background: var(--blue, #1a3a5c); color: #fff; border-color: var(--blue, #1a3a5c); }
  .btn-primary:hover { background: #16324a; }
  .btn-success { background: #1f6b34; color: #fff; border-color: #1f6b34; }
  .btn-success:hover { background: #185427; }
  .btn-danger { background: #fff; color: #9a3412; border-color: #e7c3b2; }
  .btn-danger:hover { background: #fbeae2; border-color: #d98f72; }
  .btn-warn { background: #b45309; color: #fff; border-color: #b45309; }
  .btn-warn:hover { background: #973f06; }
  .btn-ghost { background: #fff; color: var(--blue, #1a3a5c); border-color: #c9c4b8; }
  .btn-ghost:hover { background: #efe9dc; color: var(--blue, #1a3a5c); }
  /* Cross-nav to the dashboard — styled like the "Submit a Filing" CTA (gold). */
  .btn-nav {
    display: inline-flex; align-items: center; justify-content: center; gap: 7px;
    background: var(--gold, #c9a84c); color: var(--blue, #1a3a5c);
    border: none; border-radius: 4px; padding: 11px 18px;
    font-family: var(--mono, monospace); font-size: 12px; font-weight: 600; line-height: 1;
    text-transform: uppercase; letter-spacing: 0.1em; text-decoration: none; white-space: nowrap; cursor: pointer;
  }
  .btn-nav svg { flex: 0 0 auto; display: block; }
  .btn-nav:hover { background: #d4b45a; }

  .table-wrap {
    background: #fff; border-radius: 10px; overflow-x: auto; -webkit-overflow-scrolling: touch;
    border: 1px solid var(--g2, #d4cfc5);
  }
  .user-table { width: 100%; border-collapse: collapse; table-layout: fixed; min-width: 920px; }
  .user-table thead th {
    text-align: left; padding: 11px 14px; font-size: 10px; font-weight: 600; letter-spacing: 0.06em;
    text-transform: uppercase; color: var(--g4, #7a746a); background: var(--paper-warm, #faf7f0);
    border-bottom: 1px solid var(--g2, #d4cfc5); white-space: nowrap;
  }
  .user-table td { padding: 12px 14px; border-top: 1px solid #eee; font-size: 14px; vertical-align: middle; }
  .user-table tbody tr:hover { background: #fcfaf4; }
  .user-table tbody tr.pending-row { background: #fdf9ef; box-shadow: inset 3px 0 0 #e0b84a; }
  .user-table tbody tr.pending-row:hover { background: #fcf5e4; }
  .center { text-align: center; }

  /* Column widths (sum = 100%) — Org/Email kept tight together. */
  th:nth-child(1), td:nth-child(1) { width: 20%; }   /* Organization */
  th:nth-child(2), td:nth-child(2) { width: 19%; }   /* Email */
  th:nth-child(3), td:nth-child(3) { width: 8%; }    /* Filings */
  th:nth-child(4), td:nth-child(4) { width: 15%; }   /* Account status */
  th:nth-child(5), td:nth-child(5) { width: 16%; }   /* CIK */
  th:nth-child(6), td:nth-child(6) { width: 15%; }   /* Last change */
  th:nth-child(7), td:nth-child(7) { width: 7%; }    /* Edit */

  .org-name { font-weight: 600; color: var(--ink, #2b2f36); line-height: 1.3; word-break: break-word; }
  .sub-line { font-size: 12px; color: var(--g4, #7a746a); margin-top: 2px; }
  .email { color: var(--g5, #4a453d); font-size: 13px; }
  .email .email-text { display: block; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .num { font-variant-numeric: tabular-nums; }
  .cik-val { font-family: var(--mono, monospace); font-size: 13px; letter-spacing: 0.02em; }
  .change { font-size: 12.5px; color: var(--g4, #7a746a); line-height: 1.4; }
  .change .dash { color: #c3bdb0; }
  .empty { text-align: center; color: var(--g3, #a9a298); padding: 28px; font-size: 13.5px; }
  .needs-tag {
    display: inline-block; margin-top: 5px; font-size: 10.5px; font-weight: 700;
    color: #92610a; background: #fdf1dc; border: 1px solid #f2d79a; border-radius: 4px; padding: 1px 7px;
  }

  .icon-btn {
    display: inline-grid; place-items: center; width: 32px; height: 32px;
    border: 1px solid var(--g2, #d4cfc5); border-radius: 7px; background: #fff; color: var(--blue, #27418a); cursor: pointer;
    transition: background 0.12s, color 0.12s, border-color 0.12s;
  }
  .icon-btn:hover { background: var(--blue, #27418a); color: #fff; border-color: var(--blue, #27418a); }

  .pill { display: inline-block; font-size: 11px; font-weight: 600; padding: 2px 9px; border-radius: 4px; letter-spacing: 0.02em; }
  .pill.ok { background: #e3f0e4; color: #1f6b34; border: 1px solid #bfe0c4; }
  .pill.pending { background: #fdf1dc; color: #92610a; border: 1px solid #f2d79a; }

  .mp-pager { display: flex; align-items: center; justify-content: center; gap: 14px; margin-top: 18px; }
  .mp-pg-info { font-size: 12px; color: var(--g4, #7a746a); white-space: nowrap; }

  .edgar-link { font-size: 12px; color: var(--blue, #27418a); text-decoration: none; white-space: nowrap; }
  .edgar-link:hover { text-decoration: underline; }

  /* ───────── Edit dialog ───────── */
  .modal-overlay {
    position: fixed; inset: 0; z-index: 10000; background: rgba(28,32,38,0.5);
    display: flex; align-items: center; justify-content: center; padding: 20px;
  }
  .modal {
    background: #fff; border-radius: 14px; max-width: 580px; width: 100%;
    max-height: calc(100vh - 40px); display: flex; flex-direction: column;
    box-shadow: 0 18px 50px rgba(0,0,0,0.3); overflow: hidden;
  }
  .modal-head {
    display: flex; align-items: center; justify-content: space-between; gap: 12px;
    padding: 16px 22px; flex: 0 0 auto;
    background: var(--blue, #27418a); border-bottom: 3px solid var(--gold, #c9a84c);
  }
  .modal-head h3 { margin: 0; font-size: 18px; font-weight: 700; color: #fff; line-height: 1.3; letter-spacing: -0.01em; }
  .modal-x {
    flex: 0 0 auto; width: 30px; height: 30px; border: none; background: rgba(255,255,255,0.16); border-radius: 7px;
    font-size: 18px; line-height: 1; color: #fff; cursor: pointer;
  }
  .modal-x:hover { background: rgba(255,255,255,0.3); }

  .modal-body {
    flex: 1 1 auto; min-height: 0; overflow-y: auto; padding: 4px 24px;
    scroll-behavior: smooth; overscroll-behavior: contain;
    scrollbar-width: thin; scrollbar-color: #d6d0c4 transparent;
  }
  .modal-body::-webkit-scrollbar { width: 8px; }
  .modal-body::-webkit-scrollbar-track { background: transparent; }
  .modal-body::-webkit-scrollbar-thumb { background: #dcd6ca; border-radius: 8px; border: 2px solid #fff; }
  .modal-body::-webkit-scrollbar-thumb:hover { background: #cbc4b4; }

  .sec { padding: 16px 0; border-top: 1px solid #f0ece2; }
  .sec:first-child { border-top: none; }
  .sec-title { font-size: 12px; font-weight: 700; letter-spacing: 0.05em; text-transform: uppercase; color: var(--blue, #27418a); }
  .sec-note { font-size: 12px; color: var(--g4, #7a746a); margin-top: 3px; line-height: 1.5; }

  .kv { display: grid; grid-template-columns: 128px 1fr; gap: 12px 16px; margin: 12px 0 0; align-items: start; }
  .kv dt { font-size: 11px; text-transform: uppercase; letter-spacing: 0.03em; color: #7a8699; padding-top: 3px; }
  .kv dd { margin: 0; font-size: 13.5px; color: var(--ink, #2b2f36); word-break: break-word; }
  .kv dd.strong { font-weight: 600; }
  .muted { color: var(--g4, #7a746a); font-size: 12px; }

  .cik-row { display: flex; gap: 8px; align-items: center; }
  .edit-input {
    flex: 1 1 auto; min-width: 0; font-family: var(--mono, monospace); font-size: 13.5px; padding: 7px 10px;
    border: 1px solid var(--g2, #d4cfc5); border-radius: 7px; background: #fff; color: var(--ink, #2b2f36);
  }
  .edit-input:focus { outline: none; border-color: var(--blue, #27418a); box-shadow: 0 0 0 3px rgba(39,65,138,0.08); }
  .field-foot { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; margin-top: 7px; }
  .field-help { display: block; font-size: 12px; color: var(--g4, #7a746a); line-height: 1.5; margin-top: 7px; }

  .status-line { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
  /* Status reads as an indicator (dot + label), not a button. */
  .status-ind { display: inline-flex; align-items: center; gap: 7px; font-size: 13.5px; font-weight: 600; }
  .status-ind::before { content: ""; width: 8px; height: 8px; border-radius: 50%; flex: 0 0 auto; }
  .status-ind.ok { color: #1f6b34; }
  .status-ind.ok::before { background: #1f6b34; }
  .status-ind.pending { color: #92610a; }
  .status-ind.pending::before { background: #d9a441; }

  .cik-display { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
  .cik-display .cik-val { font-family: var(--mono, monospace); font-size: 14px; letter-spacing: 0.02em; }
  .inline-edit {
    display: inline-grid; place-items: center; width: 26px; height: 26px;
    border: 1px solid var(--g2, #d4cfc5); border-radius: 6px; background: #fff; color: var(--blue, #27418a); cursor: pointer;
  }
  .inline-edit:hover { background: var(--blue, #27418a); color: #fff; border-color: var(--blue, #27418a); }

  .info-note {
    margin: 10px 0 0; padding: 9px 12px; font-size: 12px; line-height: 1.55;
    color: var(--g5, #4a453d); background: #f4f6f9; border: 1px solid #e3e8ef;
    border-radius: 7px;
  }
  .info-note b { color: var(--ink, #2b2f36); }
  .info-note a { color: var(--blue, #27418a); text-decoration: none; }
  .info-note a:hover { text-decoration: underline; }

  .btn-xs { padding: 5px 10px; font-size: 11.5px; border-radius: 6px; }

  .review-box {
    margin: 4px 0 0; padding: 12px 14px; background: #fdf6e8; border: 1px solid #f2d79a; border-radius: 9px;
    display: flex; flex-direction: column; gap: 7px;
  }
  .review-label { font-size: 10.5px; font-weight: 700; letter-spacing: 0.05em; text-transform: uppercase; color: #92610a; }
  .review-item { font-size: 13px; color: var(--ink, #2b2f36); }
  .review-item b { font-family: var(--mono, monospace); }
  .review-actions { display: flex; gap: 8px; margin-top: 3px; }

  .modal-actions { flex: 0 0 auto; display: flex; justify-content: flex-end; gap: 10px; padding: 14px 22px; background: var(--paper-warm, #faf7f0); border-top: 1px solid #efe9dc; }

  .admin-toast {
    position: fixed; top: 18px; right: 18px; z-index: 10001;
    background: var(--blue, #27418a); color: #fff; padding: 12px 18px; border-radius: 9px;
    font-size: 13.5px; box-shadow: 0 8px 26px rgba(0,0,0,0.25); max-width: 360px;
  }

  .poe-loader { text-align: center; padding: 70px 0; color: var(--g4, #7a746a); }
  .poe-spinner {
    width: 54px; height: 54px; border-radius: 50%; margin: 0 auto 14px;
    border: 3px solid var(--g2, #e6e1d6); border-top-color: var(--blue, #27418a); animation: spin 0.9s linear infinite;
    display: grid; place-items: center;
  }
  .poe-spinner span { font-size: 11px; font-weight: 700; color: var(--blue, #27418a); }
  @keyframes spin { to { transform: rotate(360deg); } }

  @media (max-width: 680px) {
    .title { font-size: 23px; }
    .admin-search { flex-basis: 100%; }
    .result-count { margin-left: 0; }
  }
</style>
