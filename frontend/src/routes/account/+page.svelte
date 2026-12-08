<script>
  import { onMount } from "svelte";
  import { invalidateAll } from "$app/navigation";
  import { page } from "$app/stores";
  import { fmtDate } from "$lib/formatDate.js";
  import ProposalDetail from "$lib/ProposalDetail.svelte";

  let { data } = $props();
  let a = $derived(data.account);

  let tab = $state("account"); // "account" | "proposals"
  let notice = $state(null);   // { text, ok }
  function flash(text, ok = true) { notice = { text, ok }; if (ok) setTimeout(() => { if (notice?.ok) notice = null; }, 5000); }

  // which section is being edited
  let editing = $state("");    // "" | "org" | "contact_name" | "contact_email" | "password"
  let busy = $state(false);

  // form fields (seeded from account when a section opens)
  let f = $state({ org_name: "", cik: "", contact_name: "", email: "", cur_pw: "", new_pw: "", confirm_pw: "" });
  function startEdit(section) {
    editing = section; notice = null;
    f.org_name = a.org_name || ""; f.cik = a.cik || "";
    f.contact_name = a.contact_name || ""; f.email = a.email || "";
    f.cur_pw = ""; f.new_pw = ""; f.confirm_pw = "";
  }
  function cancelEdit() { editing = ""; }

  async function post(action, payload, { closeOnOk = true } = {}) {
    busy = true;
    try {
      const res = await fetch("/api/account", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, ...payload }),
      });
      const d = await res.json();
      if (!res.ok) { flash(d.message || "Could not save. Please try again.", false); return false; }
      flash(d.message || "Saved.", true);
      if (closeOnOk) editing = "";
      await invalidateAll(); // refresh account data from the server load
      return true;
    } catch { flash("Something went wrong. Please try again.", false); return false; }
    finally { busy = false; }
  }

  function saveOrg() { post("org", { org_name: f.org_name, cik: f.cik }); }
  function saveContactName() { post("contact_name", { contact_name: f.contact_name }); }
  function saveContactEmail() { post("contact_email", { email: f.email }); }
  function savePassword() {
    if (f.new_pw !== f.confirm_pw) { flash("New password and confirmation don't match.", false); return; }
    post("password", { current_password: f.cur_pw, new_password: f.new_pw });
  }
  function requestDeletion() {
    if (!confirm("Request account deletion? A POE administrator will review this — your account and published records are not deleted automatically.")) return;
    post("request_deletion", {}, { closeOnOk: false });
  }

  // notification prefs (bound; saved on change)
  let notify = $state({ approval: true, proxy_reminder: true, attachment_removed: true });
  $effect(() => { notify = { approval: a.notify_approval, proxy_reminder: a.notify_proxy_reminder, attachment_removed: a.notify_attachment_removed }; });
  function saveNotify() {
    post("notify", {
      notify_approval: notify.approval, notify_proxy_reminder: notify.proxy_reminder,
      notify_attachment_removed: notify.attachment_removed,
    }, { closeOnOk: false });
  }

  // ─── My Proposals tab ───
  let myProposals = $state([]);
  let publicFilings = $state([]);
  let loadedProposals = $state(false);
  let loadingProposals = $state(false);
  let selectedProposal = $state(null);
  let detailOpen = $state(false);
  // Pagination for the My Proposals table (match the admin dashboard: 10 per page).
  const MP_PAGE_SIZE = 10;
  let mpPage = $state(1);
  const mpTotalPages = $derived(Math.max(1, Math.ceil(myProposals.length / MP_PAGE_SIZE)));
  const mpPageRows = $derived(myProposals.slice((mpPage - 1) * MP_PAGE_SIZE, mpPage * MP_PAGE_SIZE));
  async function loadProposals() {
    if (loadedProposals || loadingProposals) return;
    loadingProposals = true;
    try {
      const [mine, pub] = await Promise.all([
        fetch("/api/filings/my-proposals?all=1").then((r) => r.json()),
        fetch("/api/filings/public").then((r) => r.json()),
      ]);
      myProposals = Array.isArray(mine) ? mine : [];
      publicFilings = Array.isArray(pub) ? pub : [];
      mpPage = 1;
    } catch { myProposals = []; }
    finally { loadingProposals = false; loadedProposals = true; }
  }
  $effect(() => { if (tab === "proposals") loadProposals(); });
  const detailExempt = (p) => publicFilings.find((x) => x.proposal_id === p.id && x.filing_type === "exempt_solicitation") ?? null;
  const detailNoAction = (p) => publicFilings.find((x) => x.proposal_id === p.id && x.filing_type === "no_action") ?? null;
  function openProposal(p) { selectedProposal = p; detailOpen = true; }

  // ─── Solicitations tab (standalone exempt solicitations — legacy Phase-1 records) ───
  let mySolicitations = $state([]);
  let loadedSolic = $state(false);
  let loadingSolic = $state(false);
  let msPage = $state(1);
  const msTotalPages = $derived(Math.max(1, Math.ceil(mySolicitations.length / MP_PAGE_SIZE)));
  const msPageRows = $derived(mySolicitations.slice((msPage - 1) * MP_PAGE_SIZE, msPage * MP_PAGE_SIZE));
  async function loadSolicitations() {
    if (loadedSolic || loadingSolic) return;
    loadingSolic = true;
    try {
      const mine = await fetch("/api/filings/my-solicitations?all=1").then((r) => r.json());
      mySolicitations = Array.isArray(mine) ? mine : [];
      msPage = 1;
    } catch { mySolicitations = []; }
    finally { loadingSolic = false; loadedSolic = true; }
  }
  $effect(() => { if (tab === "solicitations") loadSolicitations(); });

  onMount(() => {
    const e = $page.url.searchParams.get("email");
    if (e === "confirmed") flash("Your contact email has been updated.", true);
    else if (e === "invalid") flash("That email confirmation link is invalid or has expired.", false);
    else if (e === "taken") flash("That email is now registered to another account — your email was not changed.", false);
  });
</script>

<svelte:head><title>POE | Account Settings</title></svelte:head>

<div class="account-wrap">
  <div class="account-head">
    <h1>Account Settings</h1>
    <p class="sub">Manage your organization identity, contact details, and the proposals you've filed.</p>
  </div>

  {#if notice}
    <div class="acc-notice {notice.ok ? 'ok' : 'err'}" role="status">
      <span class="an-ic">{notice.ok ? "✓" : "!"}</span><span>{notice.text}</span>
    </div>
  {/if}

  <div class="acc-tabs">
    <button class:active={tab === "account"} onclick={() => (tab = "account")}>Account</button>
    <button class:active={tab === "proposals"} onclick={() => (tab = "proposals")}>
      My Proposals{#if a.filing_count}<span class="tab-count">{a.filing_count}</span>{/if}
    </button>
    {#if a.solicitation_count}
      <button class:active={tab === "solicitations"} onclick={() => (tab = "solicitations")}>
        Solicitations<span class="tab-count">{a.solicitation_count}</span>
      </button>
    {/if}
  </div>

  {#if tab === "account"}
    <div class="acc-grid">
      <!-- ORGANIZATION -->
      <section class="card">
        <div class="card-top"><h2>Organization</h2>{#if editing !== "org"}<button class="edit-btn" onclick={() => startEdit("org")}>Edit</button>{/if}</div>
        <p class="card-note">The filer identity shown on every published filing.</p>
        {#if editing === "org"}
          <div class="form">
            <label>Organization name</label>
            <input bind:value={f.org_name} />
            <label>Organization CIK</label>
            <input bind:value={f.cik} inputmode="numeric" maxlength="10" oninput={() => (f.cik = f.cik.replace(/\D/g, "").slice(0, 10))} placeholder="10-digit CIK" />
            <div class="helper">Look up your CIK on <a href="https://www.sec.gov/search-filings/cik-lookup" target="_blank" rel="noreferrer">SEC EDGAR</a>.</div>
            <p class="review-note">Changes to your organization name or CIK are reviewed by POE before they take effect.</p>
            <div class="form-actions"><button class="btn-primary" disabled={busy} onclick={saveOrg}>{busy ? "Saving…" : "Submit for review"}</button><button class="btn-cancel" onclick={cancelEdit}>Cancel</button></div>
          </div>
        {:else}
          <dl class="kv">
            <dt>Organization name</dt><dd>{a.org_name || "—"}{#if a.pending_org_name}<span class="pending">pending review: {a.pending_org_name}</span>{/if}</dd>
            <dt>Organization CIK</dt><dd>{a.cik || "—"}{#if a.pending_cik}<span class="pending">pending review: {a.pending_cik}</span>{/if}</dd>
            <dt>Email domain</dt><dd>{a.email_domain || "—"} <span class="muted">· locked; verified at registration</span></dd>
          </dl>
          <p class="card-foot">Changing your email domain means a new registration — contact a POE administrator from your {a.email_domain || "organization"} address.</p>
        {/if}
      </section>

      <!-- CONTACT -->
      <section class="card">
        <div class="card-top"><h2>Contact</h2></div>
        <p class="card-note">The person submitting on behalf of the organization.</p>
        <dl class="kv">
          <dt>Contact name</dt>
          <dd>
            {#if editing === "contact_name"}
              <div class="inline-edit"><input bind:value={f.contact_name} /><button class="btn-primary sm" disabled={busy} onclick={saveContactName}>Save</button><button class="btn-cancel sm" onclick={cancelEdit}>Cancel</button></div>
            {:else}{a.contact_name || "—"} <button class="edit-link" onclick={() => startEdit("contact_name")}>edit</button>{/if}
          </dd>

          <dt>Contact email</dt>
          <dd>
            {#if editing === "contact_email"}
              <div class="inline-edit"><input bind:value={f.email} type="email" /><button class="btn-primary sm" disabled={busy} onclick={saveContactEmail}>Send link</button><button class="btn-cancel sm" onclick={cancelEdit}>Cancel</button></div>
              <div class="helper">Must stay on <strong>@{a.email_domain}</strong>. A confirmation link is sent to the new address; it switches only after you click it.</div>
            {:else}
              {a.email || "—"}{#if a.pending_email}<span class="pending">confirm pending: {a.pending_email}</span>{/if} <button class="edit-link" onclick={() => startEdit("contact_email")}>edit</button>
            {/if}
          </dd>

          <dt>Password</dt>
          <dd>
            {#if editing === "password"}
              <div class="form compact">
                <input type="password" placeholder="Current password" bind:value={f.cur_pw} autocomplete="current-password" />
                <input type="password" placeholder="New password (min 8)" bind:value={f.new_pw} autocomplete="new-password" />
                <input type="password" placeholder="Confirm new password" bind:value={f.confirm_pw} autocomplete="new-password" />
                <div class="form-actions"><button class="btn-primary sm" disabled={busy} onclick={savePassword}>Change password</button><button class="btn-cancel sm" onclick={cancelEdit}>Cancel</button></div>
              </div>
            {:else}•••••••• <button class="edit-link" onclick={() => startEdit("password")}>change</button>{/if}
          </dd>
        </dl>
      </section>

      <!-- STATUS / META -->
      <section class="card">
        <h2>Account</h2>
        <dl class="kv">
          <dt>Status</dt><dd>{#if a.verified}<span class="badge ok">Verified</span>{:else}<span class="badge pend">Pending</span>{/if}</dd>
          <dt>Registered</dt><dd>{a.created_at ? fmtDate(a.created_at) : "—"}</dd>
          <dt>Filings</dt><dd>{a.filing_count} proposal{a.filing_count === 1 ? "" : "s"}{#if a.filing_count} · <button class="linkish" onclick={() => (tab = "proposals")}>view my proposals</button>{/if}</dd>
        </dl>

        <div class="notify">
          <h3>Email notifications</h3>
          <label class="chk"><input type="checkbox" bind:checked={notify.approval} onchange={saveNotify} /> When a proposal is approved or denied</label>
          <label class="chk"><input type="checkbox" bind:checked={notify.proxy_reminder} onchange={saveNotify} /> Reminder to update proxy status 30 days before the estimated meeting</label>
          <label class="chk"><input type="checkbox" bind:checked={notify.attachment_removed} onchange={saveNotify} /> When an admin removes an attached document</label>
        </div>

        <div class="danger">
          <button class="btn-danger" onclick={requestDeletion}>Request account deletion</button>
          <span class="muted">A POE administrator reviews deletion requests — records are not deleted automatically.</span>
        </div>
      </section>
    </div>

  {:else if tab === "proposals"}
    <!-- ───────────── MY PROPOSALS TAB ───────────── -->
    <div class="card">
      <h2>My Proposals</h2>
      <p class="card-note">Every proposal your organization has filed. Open one to attach documents or update its proxy status.</p>
      {#if loadingProposals || !loadedProposals}
        <div class="mp-loading">
          <span class="mp-spinner" aria-hidden="true"></span>
          <span>Loading your proposals…</span>
        </div>
      {:else if myProposals.length === 0}
        <p class="phase-note">You haven't filed any proposals yet.</p>
      {:else}
        <div class="mp-scroll">
        <table class="mp-table">
          <thead><tr><th>Company</th><th>Topic</th><th>Status</th><th>Submitted</th><th></th></tr></thead>
          <tbody>
            {#each mpPageRows as p}
              <tr>
                <td class="mp-co">{p.company_name}</td>
                <td>{p.proposal_topic ?? "—"}</td>
                <td><span class="badge {p.status === 'approved' ? 'ok' : p.status === 'rejected' ? 'rej' : 'pend'}">{p.status}</span></td>
                <td class="nowrap">{p.created_at ? fmtDate(p.created_at) : "—"}</td>
                <td class="nowrap"><button class="linkish" onclick={() => openProposal(p)}>Open</button></td>
              </tr>
            {/each}
          </tbody>
        </table>
        </div>
        {#if mpTotalPages > 1}
          <div class="mp-pager">
            <button class="mp-pg-btn" disabled={mpPage === 1} onclick={() => (mpPage = Math.max(1, mpPage - 1))}>← Prev</button>
            <span class="mp-pg-info">Page {mpPage} of {mpTotalPages} · {myProposals.length} proposals</span>
            <button class="mp-pg-btn" disabled={mpPage === mpTotalPages} onclick={() => (mpPage = Math.min(mpTotalPages, mpPage + 1))}>Next →</button>
          </div>
        {/if}
      {/if}
    </div>
  {:else}
    <!-- ───────────── SOLICITATIONS TAB ───────────── -->
    <div class="card">
      <h2>Solicitations</h2>
      <p class="card-note">Exempt solicitations your organization filed on their own (legacy records, not attached to a proposal). Open one to view its details.</p>
      {#if loadingSolic || !loadedSolic}
        <div class="mp-loading">
          <span class="mp-spinner" aria-hidden="true"></span>
          <span>Loading your solicitations…</span>
        </div>
      {:else if mySolicitations.length === 0}
        <p class="phase-note">You haven't filed any standalone exempt solicitations.</p>
      {:else}
        <div class="mp-scroll">
        <table class="mp-table">
          <thead><tr><th>Company</th><th>Subject</th><th>Status</th><th>Submitted</th><th></th></tr></thead>
          <tbody>
            {#each msPageRows as s}
              <tr>
                <td class="mp-co">{s.memo_submitter || s.company_name || "—"}</td>
                <td>{s.subject ?? "—"}</td>
                <td><span class="badge {s.status === 'approved' ? 'ok' : s.status === 'rejected' ? 'rej' : 'pend'}">{s.status}</span></td>
                <td class="nowrap">{s.created_at ? fmtDate(s.created_at) : "—"}</td>
                <td class="nowrap"><button class="linkish" onclick={() => openProposal(s)}>Open</button></td>
              </tr>
            {/each}
          </tbody>
        </table>
        </div>
        {#if msTotalPages > 1}
          <div class="mp-pager">
            <button class="mp-pg-btn" disabled={msPage === 1} onclick={() => (msPage = Math.max(1, msPage - 1))}>← Prev</button>
            <span class="mp-pg-info">Page {msPage} of {msTotalPages} · {mySolicitations.length} solicitations</span>
            <button class="mp-pg-btn" disabled={msPage === msTotalPages} onclick={() => (msPage = Math.min(msTotalPages, msPage + 1))}>Next →</button>
          </div>
        {/if}
      {/if}
    </div>
  {/if}
  {#if selectedProposal}
    <ProposalDetail bind:open={detailOpen} record={selectedProposal} exempt={detailExempt(selectedProposal)} noAction={detailNoAction(selectedProposal)} user={data.user} owned={true} />
  {/if}
</div>

<style>
  .account-wrap { max-width: 920px; margin: 0 auto; padding: 32px 20px 60px; }
  .account-head h1 { font-family: var(--serif, Georgia, serif); font-size: 28px; color: var(--blue, #27418a); margin: 0 0 6px; }
  .account-head .sub { color: var(--g4, #7a746a); font-size: 14px; margin: 0 0 18px; }

  .acc-notice { display: flex; align-items: center; gap: 10px; border-radius: 6px; padding: 11px 15px; margin-bottom: 16px; font-size: 14px; }
  .acc-notice.ok { background: #e9f7ef; border: 1px solid #b7e0c4; color: #1e7a45; }
  .acc-notice.err { background: #fdecea; border: 1px solid #f5bcb6; color: #b3261e; }
  .acc-notice .an-ic { flex: 0 0 auto; width: 20px; height: 20px; border-radius: 50%; color: #fff; display: flex; align-items: center; justify-content: center; font-size: 12px; font-weight: 700; }
  .acc-notice.ok .an-ic { background: #2f855a; } .acc-notice.err .an-ic { background: #b3261e; }

  .acc-tabs { display: flex; gap: 4px; border-bottom: 1px solid var(--g2, #d4cfc5); margin-bottom: 22px; }
  .acc-tabs button { background: none; border: none; border-bottom: 2px solid transparent; cursor: pointer; padding: 10px 16px; font-family: var(--mono, monospace); font-size: 12px; letter-spacing: 0.04em; text-transform: uppercase; color: var(--g4, #7a746a); }
  .acc-tabs button.active { color: var(--blue, #27418a); border-bottom-color: var(--blue, #27418a); }
  /* Count pill after each tab label — consistent spacing + a subtle badge. */
  .acc-tabs .tab-count {
    margin-left: 6px; display: inline-flex; align-items: center; justify-content: center;
    min-width: 18px; height: 18px; padding: 0 5px; border-radius: 9px;
    background: var(--g1, #eceae4); color: var(--g5, #4a453d);
    font-size: 10px; font-weight: 700; line-height: 1; vertical-align: middle;
  }
  .acc-tabs button.active .tab-count { background: var(--blue, #27418a); color: #fff; }

  .acc-grid { display: grid; grid-template-columns: 1fr; gap: 18px; }
  @media (min-width: 720px) { .acc-grid { grid-template-columns: 1fr 1fr; } .acc-grid section:last-child { grid-column: 1 / -1; } }

  .mp-loading { display: flex; align-items: center; gap: 10px; padding: 24px 2px; color: var(--g4, #7a746a); font-size: 14px; }
  .mp-spinner { width: 18px; height: 18px; flex: 0 0 auto; border: 2px solid var(--g2, #d4cfc5); border-top-color: var(--blue, #27418a); border-radius: 50%; animation: mp-spin 0.7s linear infinite; }
  @keyframes mp-spin { to { transform: rotate(360deg); } }

  .mp-pager { display: flex; align-items: center; justify-content: center; gap: 14px; margin-top: 16px; }
  .mp-pg-btn { background: #fff; border: 1px solid var(--g2, #d4cfc5); border-radius: 6px; padding: 6px 14px; font-size: 13px; color: var(--blue, #27418a); cursor: pointer; font-family: var(--sans, inherit); }
  .mp-pg-btn:hover:not(:disabled) { background: var(--blue, #27418a); color: #fff; border-color: var(--blue, #27418a); }
  .mp-pg-btn:disabled { opacity: 0.45; cursor: default; }
  .mp-pg-info { font-size: 12px; color: var(--g4, #7a746a); white-space: nowrap; }

  .card { background: #fff; border: 1px solid var(--g2, #d4cfc5); border-radius: 8px; padding: 20px 22px; }
  .card-top { display: flex; align-items: center; justify-content: space-between; }
  .card h2 { font-size: 15px; color: var(--blue, #27418a); margin: 0 0 4px; text-transform: uppercase; letter-spacing: 0.04em; font-family: var(--mono, monospace); }
  .card h3 { font-size: 12px; color: var(--g5, #4a453d); margin: 0 0 8px; text-transform: uppercase; letter-spacing: 0.04em; font-family: var(--mono, monospace); }
  .card-note { color: var(--g4, #7a746a); font-size: 12.5px; margin: 0 0 14px; }
  .card-foot { color: var(--g4, #7a746a); font-size: 12px; margin: 12px 0 0; }

  .kv { display: grid; grid-template-columns: auto 1fr; gap: 10px 18px; margin: 0; align-items: start; }
  .kv dt { color: #7a8699; font-size: 11px; text-transform: uppercase; letter-spacing: 0.04em; padding-top: 6px; }
  .kv dd { margin: 0; color: #1f2937; font-size: 14px; word-break: break-word; }

  .muted { color: var(--g3, #a9a298); font-size: 12px; }
  .pending { display: inline-block; margin-left: 8px; font-size: 11px; color: #92610a; background: #fdf1dc; border: 1px solid #f2d79a; border-radius: 4px; padding: 1px 7px; }
  .badge { display: inline-block; font-size: 11px; padding: 2px 10px; border-radius: 20px; font-weight: 600; text-transform: capitalize; }
  .badge.ok { background: #e9f7ef; color: #1e7a45; border: 1px solid #b7e0c4; }
  .badge.pend { background: #fdf1dc; color: #92610a; border: 1px solid #f2d79a; }
  .badge.rej { background: #fdecea; color: #b3261e; border: 1px solid #f5bcb6; }
  .linkish { background: none; border: none; color: var(--blue, #27418a); cursor: pointer; text-decoration: underline; font-size: 13.5px; padding: 0; }

  .edit-btn { font-family: var(--mono); font-size: 11px; text-transform: uppercase; letter-spacing: 0.04em; border: 1px solid var(--g2); background: #fff; color: var(--g5); border-radius: 4px; padding: 4px 12px; cursor: pointer; }
  .edit-btn:hover { border-color: var(--blue); color: var(--blue); }
  .edit-link { background: none; border: none; color: var(--blue); cursor: pointer; font-size: 12px; text-decoration: underline; padding: 0 0 0 4px; }

  .form { display: flex; flex-direction: column; gap: 6px; margin-top: 4px; }
  .form.compact { gap: 8px; }
  .form label { font-size: 11px; text-transform: uppercase; letter-spacing: 0.04em; color: #7a8699; margin-top: 6px; }
  .form input, .inline-edit input { padding: 9px 11px; border: 1.5px solid var(--g2); border-radius: 4px; font-size: 14px; font-family: var(--sans); outline: none; }
  .form input:focus, .inline-edit input:focus { border-color: var(--blue-light); }
  .inline-edit { display: flex; gap: 6px; align-items: center; flex-wrap: wrap; }
  .inline-edit input { flex: 1 1 200px; }
  .helper { font-size: 12px; color: var(--g4); margin-top: 2px; }
  .review-note { font-size: 12.5px; color: #92610a; background: #fdf1dc; border: 1px solid #f2d79a; border-radius: 4px; padding: 8px 10px; margin: 8px 0 0; }
  .form-actions { display: flex; gap: 8px; margin-top: 10px; }
  .btn-primary { background: var(--blue, #27418a); color: #fff; border: none; border-radius: 5px; padding: 9px 16px; font-weight: 600; font-size: 13px; cursor: pointer; }
  .btn-primary:disabled { opacity: 0.6; cursor: default; }
  .btn-primary.sm { padding: 7px 12px; font-size: 12px; }
  .btn-cancel { background: #fff; border: 1px solid var(--g2); color: var(--g5); border-radius: 5px; padding: 9px 16px; font-size: 13px; cursor: pointer; }
  .btn-cancel.sm { padding: 7px 12px; font-size: 12px; }

  .notify { margin-top: 18px; border-top: 1px solid var(--g1); padding-top: 16px; }
  .notify .chk { display: flex; align-items: flex-start; gap: 8px; font-size: 13px; color: #1f2937; margin-bottom: 8px; line-height: 1.4; }
  .notify .chk input { margin-top: 2px; }

  .danger { margin-top: 18px; border-top: 1px solid var(--g1); padding-top: 16px; display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
  .btn-danger { background: #fff; border: 1px solid #f5bcb6; color: #b3261e; border-radius: 5px; padding: 8px 14px; font-size: 13px; cursor: pointer; }
  .btn-danger:hover { background: #fdecea; }

  .phase-note { color: var(--g3, #a9a298); font-size: 13px; }
  .mp-scroll { overflow-x: auto; }
  .mp-table { width: 100%; border-collapse: collapse; margin-top: 12px; font-size: 13.5px; min-width: 520px; }
  .mp-table th { text-align: left; font-family: var(--mono); font-size: 10.5px; text-transform: uppercase; letter-spacing: 0.04em; color: #7a8699; padding: 8px 10px; border-bottom: 1px solid var(--g2); }
  .mp-table td { padding: 10px; border-bottom: 1px solid var(--g1); }
  .mp-table .mp-co { font-weight: 600; color: var(--blue); }
  .nowrap { white-space: nowrap; }
</style>
