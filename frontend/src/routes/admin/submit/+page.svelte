

<script>
  import { onMount } from "svelte";
  import { TOPICS } from "$lib/topics.js";

  // Only reachable by a signed-in admin (server also enforces this on submit).
  onMount(() => {
    try { if (!localStorage.getItem("admin")) window.location.href = "/admin/login"; } catch {}
  });

  async function signOut() {
    try { await fetch("/api/admin/logout", { method: "POST" }); } catch {}
    try { localStorage.removeItem("admin"); } catch {}
    window.location.href = "/admin/login";
  }

  // 🔥 Admin enters EVERYTHING manually
  let company_name = "";
  let company_cik = "";
  let contact_email = "";
  let contact_name = "";

  let def14a_link = "";
  let item_number = "";
  let subject = $state("");       // runes mode: $state so the "Other" box toggles reactively
  let subject_other = $state(""); // free-text topic, used when subject === "Other"
  let memo_submitter = "";

  let file = null;

  let legal_agree = false;
  let terms_agree = false;

  // Per-field validation errors, shown inline under each field.
  let errors = $state({});

  function clearErr(k) {
    if (errors[k]) { delete errors[k]; errors = { ...errors }; }
  }

  function handleFile(e) {
    file = e.target.files[0];
    clearErr("file");
  }

  // Build the errors map for every required field; returns true when valid.
  function validate() {
    const e = {};
    if (!company_name.trim()) e.company_name = "Organization name is required";

    const cik = company_cik.trim();
    if (!cik) e.company_cik = "Organization CIK is required";
    else if (!/^\d{1,10}$/.test(cik)) e.company_cik = "CIK must be numbers only, 10 digits or fewer";

    const email = contact_email.trim();
    if (!email) e.contact_email = "Email is required";
    else if (!/^\S+@\S+\.\S+$/.test(email)) e.contact_email = "Enter a valid email address";

    if (!memo_submitter.trim()) e.memo_submitter = "Company name is required";
    if (!def14a_link.trim()) e.def14a_link = "Proxy statement link is required";

    if (!subject) e.subject = "Select a proposal topic";
    else if (subject === "Other" && !subject_other.trim()) e.subject_other = "Describe the topic";

    if (!file) e.file = "Upload the proxy memo PDF";

    errors = e;
    return Object.keys(e).length === 0;
  }

  async function submitFiling() {
    if (!validate()) {
      // Jump to the first field with an error so the admin sees what's missing.
      setTimeout(() => {
        const el = document.querySelector(".auth-card .field-error, .auth-card .err-msg");
        if (el) el.scrollIntoView({ block: "center", behavior: "smooth" });
      }, 0);
      return;
    }
    const topic = subject === "Other" ? subject_other.trim() : subject;

    // 🔥 Fix link
    if (def14a_link && !def14a_link.startsWith("http")) {
      def14a_link = "https://" + def14a_link;
    }

    // if (!legal_agree || !terms_agree) {
    //   alert("Please accept both declarations");
    //   return;
    // }

    const formData = new FormData();

    formData.append("company_name", company_name);
    formData.append("company_cik", company_cik);
    formData.append("contact_email", contact_email);
    formData.append("contact_name", contact_name);

    formData.append("def14a_link", def14a_link);
    formData.append("item_number", item_number);
    formData.append("subject", topic);
    formData.append("memo_submitter", memo_submitter);
    formData.append("file", file);

    try {
      const res = await fetch("/api/filings/create", {
        method: "POST",
        headers: {
          "x-admin": "true" // 🔥 IMPORTANT
        },
        body: formData,
      });

      const data = await res.json();

      if (res.ok) {
        alert("Proxy memo submitted successfully");

        window.location.reload();
      } else {
        alert("Error: " + data.message);
      }
    } catch (err) {
      console.error(err);
      alert("Something went wrong");
    }
  }
</script>

<svelte:head>
  <title>POE | Admin Submit Filing</title>
</svelte:head>

<div class="container">
  <div class="header"></div>
  <div class="dash-head">
    <h2 class="title">Submit a Filing</h2>
    <div class="dash-actions">
      <a class="users-btn" href="/admin/dashboard" title="Back to the admin dashboard">
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M19 12H5"/><path d="m12 19-7-7 7-7"/></svg>
        Dashboard
      </a>
      <a class="users-btn" href="/admin/users" title="Manage filer accounts and CIKs">Filers
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></svg>
      </a>
      <button type="button" class="signout-btn" on:click={signOut}>Sign out</button>
    </div>
  </div>
</div>

<div class="auth-wrapper">
  <div class="auth-card">
    <div class="auth-logo">POE</div>

    <h2>Admin Submit Proxy Memo</h2>

    <!-- 🔥 ADMIN FIELDS -->
    <label>Organization Name <span class="req">*</span></label>
    <input class:field-error={errors.company_name} bind:value={company_name} on:input={() => clearErr("company_name")} placeholder="Enter Organization Name" />
    {#if errors.company_name}<small class="err-msg">{errors.company_name}</small>{/if}

    <label>Organization CIK <span class="req">*</span></label>
    <input class:field-error={errors.company_cik} bind:value={company_cik} on:input={() => clearErr("company_cik")} placeholder="Enter CIK" />
    {#if errors.company_cik}<small class="err-msg">{errors.company_cik}</small>{/if}

    <label>Email <span class="req">*</span></label>
    <input class:field-error={errors.contact_email} bind:value={contact_email} on:input={() => clearErr("contact_email")} placeholder="Enter Email" />
    {#if errors.contact_email}<small class="err-msg">{errors.contact_email}</small>{/if}

    <label>Contact Name</label>
    <input bind:value={contact_name} placeholder="Enter Contact Name" />

    <!-- EXISTING FIELDS -->
    <label>Company Name <span class="req">*</span></label>
    <input class:field-error={errors.memo_submitter} bind:value={memo_submitter} on:input={() => clearErr("memo_submitter")} placeholder="Enter Company Name" />
    {#if errors.memo_submitter}<small class="err-msg">{errors.memo_submitter}</small>{/if}

    <label>Company Proxy Statement Link (DEF14A) <span class="req">*</span></label>
    <input class:field-error={errors.def14a_link} bind:value={def14a_link} on:input={() => clearErr("def14a_link")} placeholder="SEC filing link" />
    {#if errors.def14a_link}<small class="err-msg">{errors.def14a_link}</small>{/if}

    <label>Item Number</label>
    <input bind:value={item_number} placeholder="Optional item number" />

    <label>Proposal Topic <span class="req">*</span></label>
    <select class:field-error={errors.subject} bind:value={subject} on:change={() => clearErr("subject")}>
      <option value="" disabled selected>Select a topic</option>
      {#each TOPICS as t}<option value={t}>{t}</option>{/each}
    </select>
    {#if errors.subject}<small class="err-msg">{errors.subject}</small>{/if}
    {#if subject === "Other"}
      <input style="margin-top:10px" class:field-error={errors.subject_other} bind:value={subject_other} on:input={() => clearErr("subject_other")} placeholder="Describe the topic" />
      {#if errors.subject_other}<small class="err-msg">{errors.subject_other}</small>{/if}
    {/if}

    <label>Upload Proxy Memo PDF <span class="req">*</span></label>
    <input class:field-error={errors.file} type="file" on:change={handleFile} />
    {#if errors.file}<small class="err-msg">{errors.file}</small>{/if}

    <!-- CHECKBOXES -->
    <!-- <div class="checkbox-group">
      <label class="checkbox-row">
        <input type="checkbox" bind:checked={legal_agree} />
        <span>
          Filer confirms they do not beneficially own more than $5 million of the subject securities.
        </span>
      </label>

      <label class="checkbox-row">
        <input type="checkbox" bind:checked={terms_agree} />
        <span>
          I certify the information is accurate and acknowledge the
          <a href="/terms" class="terms-link">Terms of Use</a>.
        </span>
      </label>
    </div> -->

    <button class="btn-auth" on:click={submitFiling}>
      Submit Proxy Memo
    </button>
  </div>
</div>

<style>
  /* Flatten the shared login-style wrapper so this admin page matches the
     dashboard: flat paper background (no gradient band) and the card sits just
     below the header instead of being vertically centered. Scoped to this page,
     so /login and /signup keep their original centered treatment. */
  .auth-wrapper {
    background: none;
    min-height: 0;
    align-items: flex-start;
    padding-top: 0;
  }
  /* Match the dashboard's .container top padding (40px) on every screen size so
     the "Submit a Filing" title isn't flush against the blue hero bar on desktop,
     while keeping the bottom at 0 so the form card sits ~25px below the bar.
     !important overrides both the base rule and the @media container rule. */
  .container {
    padding: 40px 10px 0 !important;
    background: var(--paper);
  }

  /* Admin page header — matches the dashboard's .dash-head (title + actions). */
  .title {
    font-size: 28px;
    color: #1a3a5c;
    font-family: "DM Serif Display", Georgia, serif;
  }
  .dash-head {
    display: flex; align-items: center; justify-content: space-between;
    gap: 12px; flex-wrap: wrap; margin-bottom: 25px;
  }
  .dash-head .title { margin-bottom: 0 !important; }
  .dash-actions { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
  /* Gold cross-nav buttons (Dashboard, Filers) — same as the dashboard CTA. */
  .users-btn {
    display: inline-flex; align-items: center; justify-content: center; gap: 6px;
    background: var(--gold); color: var(--blue);
    border: none; border-radius: 6px; padding: 9px 15px;
    font-family: var(--sans); font-size: 13px; font-weight: 600; line-height: normal;
    text-decoration: none; white-space: nowrap; cursor: pointer;
  }
  .users-btn svg { flex: 0 0 auto; display: block; }
  .users-btn:hover { background: #d4b45a; }
  .signout-btn {
    background: none; border: 1px solid #c9c4b8; border-radius: 6px;
    padding: 8px 14px; font-family: var(--sans); font-size: 13px; font-weight: 600;
    color: #1a3a5c; cursor: pointer; white-space: nowrap;
  }
  .signout-btn:hover { background: #efe9dc; }

  .req {
    color: red;
  }

  /* Inline validation: red border on the offending field + a message below it. */
  .auth-card input.field-error,
  .auth-card select.field-error {
    border-color: #d33;
    background: #fff7f7;
  }
  .err-msg {
    display: block;
    color: #d33;
    font-size: 12px;
    margin: 2px 0 6px;
  }

  /* Match the Proposal Topic <select> to the card's text inputs. */
  .auth-card select {
    width: 100%;
    box-sizing: border-box;
    padding: 12px 14px;
    border: 1px solid #ccc;
    border-radius: 6px;
    font-size: 14px;
    font-family: inherit;
    background: #fff;
    color: #000;
    margin-bottom: 4px;
  }

  .checkbox-group {
    margin-top: 10px;
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .checkbox-row {
    display: grid;
    grid-template-columns: 18px 1fr;
    column-gap: 8px;
    font-size: 13px;
  }
</style>
