<script>
  import { onMount } from "svelte";
  import { goto, pushState } from "$app/navigation";
  import { page } from "$app/state";
  import ProposalDetail from "$lib/ProposalDetail.svelte";
  import NewsletterSignup from "$lib/NewsletterSignup.svelte";
  import { fmtDate } from "$lib/formatDate.js";
  import linkIcon from "$lib/assets/link-icon.png";
  import linkedinLogo from "$lib/assets/linkedin-logo.png";

  // Layout provides the signed-in user (for the owner panel in the detail popup).
  let { data } = $props();
  let search = $state("");
  let prevSearch = ""; // ✅ FIX ADDED
  let filings = $state([]);
  let loading = $state(true); // branded loader while the index + stats load
  let selectedFiling = $state(null);
  let stats = $state({
    total: 0,
    companies: 0,
    filers: 0,
    pending: 0,
  });

  let sortColumn = $state("created_at");
  let sortDirection = $state("desc"); // V2 copy doc (rev): default sort is Date Filed; newest-first

  let detailOpen = $state(false);

  function openModal(filing) {
    // Proposal-centric: clicking a row opens the unified detail popup.
    selectedFiling = filing;
    detailOpen = true;
    // Reflect the open proposal in the URL via shallow routing, so the link is
    // shareable and the browser Back button closes the popup (no full navigation).
    pushState(`/filing/${filing.id}`, { proposalId: filing.id });
  }

  function closeModal() {
    detailOpen = false;
    selectedFiling = null;
  }

  // Back/forward: shallow-routing state is the source of truth for whether the
  // popup is open. When the proposal id leaves the history state (Back pressed),
  // close the popup.
  $effect(() => {
    if (page.state.proposalId == null && detailOpen) {
      detailOpen = false;
      selectedFiling = null;
    }
  });

  // Popup closed from inside the component (×, Esc, overlay click) while the
  // proposal URL is still active → pop that entry so the URL returns to the index.
  $effect(() => {
    if (!detailOpen && page.state.proposalId != null) {
      history.back();
    }
  });

  // the selected proposal's approved attachments (for the detail popup tabs)
  const detailExempt = $derived(
    selectedFiling
      ? filings.find((x) => x.proposal_id === selectedFiling.id && x.filing_type === "exempt_solicitation") ?? null
      : null
  );
  const detailNoAction = $derived(
    selectedFiling
      ? filings.find((x) => x.proposal_id === selectedFiling.id && x.filing_type === "no_action") ?? null
      : null
  );

  // ── proposal-centric helpers ──
  const isLegacy = (f) =>
    f.filing_type === "exempt_solicitation" && !f.proposal_id;
  const isIndexRow = (f) => f.filing_type === "proposal" || isLegacy(f);
  const companyLabel = (f) =>
    f.filing_type === "proposal" ? f.company_name || "-" : f.memo_submitter || f.company_name || "-";
  const topicLabel = (f) => f.proposal_topic || f.subject || "";
  const exemptLabel = (f) => (isLegacy(f) ? "Legacy" : f.has_exempt_solicitation ? "Yes" : "No");
  const noActionLabel = (f) => (isLegacy(f) ? "—" : f.has_no_action ? "Yes" : "No");
  const exclusionLabel = (f) =>
    isLegacy(f) ? "—" : f.proxy_status ? f.proxy_status.charAt(0).toUpperCase() + f.proxy_status.slice(1) : "Pending";

  function colValue(f, col) {
    switch (col) {
      case "company": return companyLabel(f).trim().toLowerCase();
      case "created_at": return new Date(f.created_at).getTime();
      case "filer": return (f.filer_name || "").trim().toLowerCase();
      case "topic": return topicLabel(f).trim().toLowerCase();
      case "exempt": return exemptLabel(f).toLowerCase();
      case "no_action": return noActionLabel(f);
      case "exclusion": return exclusionLabel(f).toLowerCase();
      default: return "";
    }
  }

  function arrow(col) {
    // non-breaking space so the arrow never drops to its own line below the label
    if ((sortColumn || "company") !== col) return " ↕";
    return sortDirection === "asc" ? " ↑" : " ↓";
  }

  // Dynamic tracker — computed from the live approved data, so it updates
  // automatically whenever records are added/removed (on next load of public data).
  const tracker = $derived.by(() => {
    const indexRows = filings.filter(isIndexRow);
    const companies = new Set(
      indexRows.map((f) => companyLabel(f).trim().toLowerCase()).filter(Boolean)
    );
    const filers = new Set(
      filings.map((f) => (f.filer_name || "").trim().toLowerCase()).filter(Boolean)
    );
    return {
      proposals: filings.filter((f) => f.filing_type === "proposal").length,
      noAction: filings.filter((f) => f.filing_type === "no_action").length,
      exempt: filings.filter((f) => f.filing_type === "exempt_solicitation").length,
      companies: companies.size,
      filers: filers.size,
    };
  });

  // pagination
  let currentPage = $state(1);
  const pageSize = 10;

  async function loadData() {
    const res = await fetch("/api/filings/public");
    filings = await res.json();
    const statsRes = await fetch("/api/filings/stats");
    stats = await statsRes.json();
  }

  onMount(async () => {
    try {
      await loadData();
    } finally {
      loading = false;
    }
  });

  // Refresh the tracker + table without a full page reload (the POE badge below).
  // Also resets search / sort / pagination back to the original defaults.
  let refreshing = $state(false);
  async function refreshTracker() {
    if (refreshing) return;
    refreshing = true;
    search = "";
    sortColumn = "created_at";
    sortDirection = "desc";
    currentPage = 1;
    try {
      await loadData();
    } finally {
      refreshing = false;
    }
  }

  function getPaginated() {
    const start = (currentPage - 1) * pageSize;
    return filteredFilings.slice(start, start + pageSize);
  }

  function totalPages() {
    return Math.ceil(filteredFilings.length / pageSize) || 1;
  }

  function getShareUrl() {
    if (!selectedFiling) return "#";

    return `${window.location.origin}/filing/${selectedFiling.id}`;
  }

  function sortBy(column) {
    if (sortColumn === column) {
      sortDirection = sortDirection === "asc" ? "desc" : "asc";
    } else {
      sortColumn = column;
      sortDirection = "asc";
    }
  }

  // const filteredFilings = $derived(
  //   filings.filter((f) => {
  //     const term = search.toLowerCase();

  //     return (
  //       f.company_name?.toLowerCase().includes(term) ||
  //       f.filer_name?.toLowerCase().includes(term) ||
  //       f.company_cik?.includes(term) ||
  //       f.filer_cik?.includes(term) ||
  //       f.memo_submitter?.toLowerCase().includes(term) ||
  //       f.created_at?.toLowerCase().includes(term) ||
  //       f.accession_number?.toLowerCase().includes(term)
  //     );
  //   }),
  // );

  // Normalize to lowercase alphanumerics only, so search ignores spaces and
  // punctuation: "PaloAlto" / "palo alto" both match "Palo Alto Networks, Inc.".
  const normalize = (s) => (s || "").toString().toLowerCase().replace(/[^a-z0-9]/g, "");

  const filteredFilings = $derived.by(() => {
    const term = normalize(search);
    let filtered = filings.filter((f) => {
      // proposal-centric: only proposals + legacy standalone exempt solicitations
      if (!isIndexRow(f)) return false;
      if (!term) return true;
      return [
        companyLabel(f),
        f.filer_name,
        f.company_cik,
        f.filer_cik,
        topicLabel(f),
        f.proposal_text,
        f.exclusion_basis,
      ].some((v) => normalize(v).includes(term));
    });

    // default sort: Company A–Z
    const col = sortColumn || "company";
    // Columns where legacy filings carry no real value ("—"). Keep those rows at
    // the bottom regardless of sort direction, like the guide.
    const legacyLastCols = new Set(["exclusion", "no_action"]);
    filtered = [...filtered].sort((a, b) => {
      if (legacyLastCols.has(col)) {
        const la = isLegacy(a), lb = isLegacy(b);
        if (la !== lb) return la ? 1 : -1; // legacy always sorts last
      }
      const va = colValue(a, col);
      const vb = colValue(b, col);
      let cmp;
      if (typeof va === "number" && typeof vb === "number") cmp = va - vb;
      else cmp = String(va).localeCompare(String(vb));
      return sortDirection === "asc" ? cmp : -cmp;
    });

    return filtered;
  });

  // Jump back to page 1 whenever the search term changes (reading `search`
  // makes this effect re-run on every new search, not just on mount).
  $effect(() => {
    search;
    currentPage = 1;
  });
</script>

<svelte:head>
  <title>POE | Home</title>
</svelte:head>

<!-- SEARCH HERO -->
<div class="search-hero">
  <div class="container">
    <h2>Search Proposals</h2>
    <p class="hero-line">
      Publish your shareholder proposals and related documents to the public
      record. <a href="/about" class="why-poe">Why POE?</a>
    </p>

    <div class="search-box">
      <input
        bind:value={search}
        placeholder="Search by company, filer, proposal topic, or resolution text..."
      />
      <button>Search</button>
    </div>
  </div>
</div>

<!-- MAIN -->
<div class="container main-layout">
  <!-- LEFT TABLE -->
  <div class="col-main">
    <div class="section-header">
      <h3>All Proposals</h3>
    </div>

    {#if loading}
      <div class="poe-loader">
        <div class="poe-spinner"><span>POE</span></div>
        <p>Loading proposals…</p>
      </div>
    {:else}
    <!-- ✅ SHOWING TEXT -->
    <p style="margin:10px 0; font-size:13px; color:#666;">
      {#if filings.length === 0}
        Showing 0 proposals
      {:else if filteredFilings.length === 0}
        {#if search.trim()}No proposals match “{search.trim()}”{:else}No proposals yet{/if}
      {:else}
        Showing {Math.min((currentPage - 1) * pageSize + 1, filteredFilings.length)}
        –
        {Math.min(currentPage * pageSize, filteredFilings.length)}
        of {filteredFilings.length} proposals
      {/if}
    </p>

    <div class="table-scroll">
    <table class="filing-table">
      <!-- <thead>
        <tr>
          <th>Company</th>
         
           <th>Form</th> 
          <th>Submitted By</th>
        
          <th>Proposal Topic</th>
           <th>Posted</th>
        </tr>
      </thead> -->

      <thead>
        <tr>
          <th class:active={sortColumn === "company"} on:click={() => sortBy("company")}>Company{arrow("company")}</th>
          <th class:active={sortColumn === "created_at"} on:click={() => sortBy("created_at")}>Date{arrow("created_at")}</th>
          <th class:active={sortColumn === "filer"} on:click={() => sortBy("filer")}>Filer{arrow("filer")}</th>
          <th class:active={sortColumn === "topic"} on:click={() => sortBy("topic")}>Proposal Topic{arrow("topic")}</th>
          <th class="ctr" class:active={sortColumn === "exempt"} on:click={() => sortBy("exempt")}>Exempt Sol{arrow("exempt")}</th>
          <th class="ctr" class:active={sortColumn === "no_action"} on:click={() => sortBy("no_action")}>No-Action{arrow("no_action")}</th>
          <th class="ctr" class:active={sortColumn === "exclusion"} on:click={() => sortBy("exclusion")}>Exclusion{arrow("exclusion")}</th>
        </tr>
      </thead>
      <tbody>
        {#if filteredFilings.length === 0}
          <tr><td colspan="7" style="text-align:center;color:#888;padding:24px;">{search.trim() ? `No proposals match “${search.trim()}”` : "No proposals yet"}</td></tr>
        {:else}
          {#each getPaginated() as f}
            <tr class="clickable-row" on:click={() => openModal(f)}>
              <td>
                <strong>{companyLabel(f)}</strong>
                {#if isLegacy(f)}<br /><span class="legacy-tag">Legacy filing</span>{/if}
              </td>
              <td class="nowrap">{fmtDate(f.created_at)}</td>
              <td class="filer-td"><div class="filer-inner"><span class="f-name">{f.filer_name || "-"}</span>{#if f.filer_verified}<span class="vcheck" title="Verified filer — identity confirmed by POE"><svg width="15" height="15" viewBox="0 0 24 24" aria-hidden="true"><path fill="#1f9d4d" d="M12 2 4 4.8v6.4c0 4.9 3.4 8.3 8 9.8 4.6-1.5 8-4.9 8-9.8V4.8z"/><path fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" d="m8.4 12 2.5 2.5 4.7-5"/></svg></span>{/if}</div></td>
              <td>{#if topicLabel(f)}<span class="topic-badge">{topicLabel(f)}</span>{:else}—{/if}</td>
              <td class="ctr"><span class={exemptLabel(f) === 'Yes' ? 'yn-yes' : exemptLabel(f) === 'Legacy' ? 'yn-legacy' : 'yn-no'}>{exemptLabel(f)}</span></td>
              <td class="ctr"><span class={noActionLabel(f) === 'Yes' ? 'yn-yes' : 'yn-no'}>{noActionLabel(f)}</span></td>
              <td class="ctr">{#if exclusionLabel(f) === '—'}<span class="yn-no">—</span>{:else}<span class="proxy-status-badge proxy-{exclusionLabel(f).toLowerCase()}">{exclusionLabel(f)}</span>{/if}</td>
            </tr>
          {/each}
        {/if}
      </tbody>
    </table>
    </div>
    <ProposalDetail bind:open={detailOpen} record={selectedFiling} exempt={detailExempt} noAction={detailNoAction} user={data.user} />
    <!-- ✅ PAGINATION -->
    <div class="pagination">
      <button
        class="pagination-btn"
        disabled={currentPage === 1}
        on:click={() => currentPage--}
      >
        ← Previous
      </button>

      <span class="pagination-text">
        Page {currentPage} / {totalPages()}
      </span>

      <button
        class="pagination-btn"
        disabled={currentPage === totalPages()}
        on:click={() => currentPage++}
      >
        Next →
      </button>
    </div>
    {/if}
  </div>

  <!-- RIGHT SIDEBAR -->
  <div class="sidebar">
    <div class="sidebar-card">
      <div class="sidebar-card-header">Proposal Tracker</div>
      <div class="sidebar-card-body">
        <div class="stat-grid">
          <div class="stat-item">
            <div class="stat-number">{tracker.companies}</div>
            <div class="stat-label">Companies</div>
          </div>
          <div class="stat-item">
            <div class="stat-number">{tracker.filers}</div>
            <div class="stat-label">Filers</div>
          </div>
          <div class="stat-item">
            <div class="stat-number">{tracker.proposals}</div>
            <div class="stat-label">Proposals</div>
          </div>
          <div class="stat-item">
            <div class="stat-number">{tracker.noAction}</div>
            <div class="stat-label">No-Action</div>
          </div>
          <div class="stat-item">
            <div class="stat-number">{tracker.exempt}</div>
            <div class="stat-label">Exempt Solicitation</div>
          </div>
          <button
            type="button"
            class="stat-item stat-refresh"
            class:spinning={refreshing}
            on:click={refreshTracker}
            title="Refresh — reset the list to the latest data"
            aria-label="Refresh and reset the list"
          >
            <span class="refresh-logo">POE</span>
          </button>
        </div>
      </div>
    </div>

    <div class="sidebar-card">
      <div class="sidebar-card-header">Newsletter</div>
      <div class="sidebar-card-body">
        <NewsletterSignup variant="sidebar" />
      </div>
    </div>

    <div class="sidebar-card">
      <div class="sidebar-card-header">Resources</div>
      <div class="sidebar-card-body">
        <ul class="resource-list">
          <li>
            <a
              href="https://www.sec.gov/about/divisions-offices/division-corporation-finance/proxy-rules-schedules-14a14c-notice-012725"
              target="_blank"
              rel="noopener noreferrer"
            >
              → SEC Rule Change
            </a>
          </li>
          <li>
            <a
              href="https://www.ecfr.gov/current/title-17/section-240.14a-8"
              target="_blank"
              rel="noopener noreferrer"
            >
              → Rule 14a-8 (Shareholder Proposals)
            </a>
          </li>
          <li>
            <a
              href="https://www.sec.gov/submit-filings/forms-index/aboutformsformidpdf"
              target="_blank"
              rel="noopener noreferrer"
            >
              → Register for a CIK Number
            </a>
          </li>

          <li><a href="/about">→ About POE</a></li>
          <li><a href="/terms">→ Terms</a></li>
        </ul>
      </div>
    </div>
  </div>
</div>

<style>
  .hero-line .why-poe {
    color: var(--blue);
    font-weight: 600;
    text-decoration: underline;
    white-space: nowrap;
  }
  .hero-line .why-poe:hover { color: var(--gold); }

  /* Branded loading spinner — gold ring spinning around a static POE mark */
  .poe-loader {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 16px;
    padding: 72px 0;
  }
  .poe-spinner {
    width: 60px;
    height: 60px;
    border-radius: 50%;
    border: 3px solid var(--g2);
    border-top-color: var(--gold);
    display: flex;
    align-items: center;
    justify-content: center;
    animation: poe-spin 0.9s linear infinite;
  }
  .poe-spinner span {
    font-family: var(--serif);
    font-weight: 700;
    font-size: 15px;
    color: var(--blue);
    animation: poe-spin-rev 0.9s linear infinite; /* keep the POE text upright */
  }
  .poe-loader p {
    font-family: var(--mono);
    font-size: 12px;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--g4);
  }
  @keyframes poe-spin { to { transform: rotate(360deg); } }
  @keyframes poe-spin-rev { to { transform: rotate(-360deg); } }

  /* CLICKABLE ROW */
  .clickable-row {
    cursor: pointer;
  }
  .clickable-row:hover {
    background: #f9f7f3;
  }

  /* proposal-centric index — fixed layout so it never scrolls horizontally */
  /* The table lives in a grid column; grid/flex items default to min-width:auto,
     which lets the table's min-width push the page wide. min-width:0 lets the
     column shrink so the scroll container (below) can take over instead. */
  .col-main { min-width: 0; }
  /* Let the table scroll sideways instead of squishing on narrow screens. */
  .table-scroll { width: 100%; max-width: 100%; overflow-x: auto; -webkit-overflow-scrolling: touch; }
  .filing-table { table-layout: fixed; width: 100%; }
  /* On phones, keep columns at readable widths and scroll horizontally so every
     field stays aligned across all proposals. */
  @media (max-width: 680px) {
    .table-scroll { border: 1px solid var(--g2, #d4cfc5); border-radius: 6px; }
    /* Wider so each column has room for its header on a single line. */
    .filing-table { min-width: 860px; }
    /* Keep headers on one line (e.g. "Proposal Topic", "No-Action") — the table
       scrolls sideways, so there's room. (.table-scroll prefix out-specifies the
       base "white-space: normal" rule that comes later in the file.) */
    .table-scroll .filing-table thead th { white-space: nowrap; }
  }
  .filing-table thead th {
    cursor: pointer; user-select: none;
    white-space: normal; word-break: normal; overflow-wrap: break-word; hyphens: auto;
    font-size: 10px; letter-spacing: 0.03em; color: var(--g4);
    padding: 11px 7px; vertical-align: bottom; line-height: 1.25;
  }
  /* only change vs staging: the active sort column is highlighted in blue */
  .filing-table thead th.active { color: var(--blue); font-weight: 700; }
  .filing-table td { word-break: normal; overflow-wrap: break-word; padding: 11px 7px; vertical-align: top; font-size: 15px; line-height: 1.3; }
  .filing-table th:nth-child(1), .filing-table td:nth-child(1) { width: 21%; }  /* Company */
  .filing-table th:nth-child(2), .filing-table td:nth-child(2) { width: 10%; white-space: nowrap; font-size: 13.5px; }  /* Date */
  .filing-table th:nth-child(3), .filing-table td:nth-child(3) { width: 17%; }  /* Filer */
  .filing-table th:nth-child(4), .filing-table td:nth-child(4) { width: 20%; }  /* Proposal Topic */
  .filing-table th:nth-child(5), .filing-table td:nth-child(5) { width: 10%; white-space: nowrap; }  /* Exempt Solicitation */
  .filing-table th:nth-child(6), .filing-table td:nth-child(6) { width: 10%; white-space: nowrap; }  /* No-Action */
  .filing-table th:nth-child(7), .filing-table td:nth-child(7) { width: 12%; }  /* Exclusion */
  .filing-table td.ctr, .filing-table th.ctr { text-align: left; }
  .nowrap { white-space: nowrap; }
  .legacy-tag { font-size: 13px; color: #9a8f78; font-style: italic; }
  /* Filer cell: an inner flexbox pushes the verified shield to the right of the
     column so the shields form a straight vertical line (the <td> stays a normal
     fixed-width table cell). align-items:flex-start keeps the shield on the first
     line even when a long filer name wraps, so it never drops to a line below. */
  .filer-inner { display: flex; align-items: flex-start; gap: 6px; }
  .filer-inner .f-name { flex: 1 1 auto; min-width: 0; overflow-wrap: break-word; }
  .filer-inner .vcheck { flex: 0 0 auto; margin: 1px 0 0; }
  .vcheck { display: inline-flex; align-items: center; margin-left: 6px; vertical-align: middle; }
  .vcheck svg { display: block; }
  /* Status pills — match the prototype (.topic-badge / .yn-yes / .proxy-status-badge) */
  .topic-badge {
    display: block; width: 100%; box-sizing: border-box;
    font-family: var(--mono); font-size: 12px; font-weight: 600; line-height: 1.35;
    padding: 3px 8px; border-radius: 3px; background: #e8f0fe; color: var(--blue);
  }
  .yn-yes {
    display: inline-block; font-family: var(--mono); font-size: 13px; font-weight: 600;
    color: var(--green); background: var(--green-light); padding: 2px 8px; border-radius: 3px;
  }
  .yn-no { font-family: var(--mono); font-size: 13px; color: var(--g3); }
  .yn-legacy {
    display: inline-block; font-family: var(--mono); font-size: 13px; font-weight: 600;
    color: var(--orange); background: var(--orange-light); padding: 2px 8px; border-radius: 3px;
  }
  .proxy-status-badge {
    display: inline-block; box-sizing: border-box; min-width: 82px; text-align: center;
    font-family: var(--mono); font-size: 12px; font-weight: 600;
    padding: 3px 8px; border-radius: 3px;
  }
  .proxy-included { background: var(--green-light); color: var(--green); }
  .proxy-excluded { background: var(--red-light); color: var(--red); }
  .proxy-withdrawn { background: #fde68a; color: #6b5300; }
  .proxy-pending { background: #f0f0ec; color: var(--g4); }

  /* MODAL */
  .modal-overlay {
    position: fixed;
    top: 0;
    left: 0;
    width: 100%;
    height: 100%;
    background: rgba(0, 0, 0, 0.4);

    display: flex;
    align-items: center;
    justify-content: center;
  }
  .modal {
    position: fixed;
    top: 40px; /* space from top */
    left: 50%;
    transform: translateX(-50%);

    width: 100%;
    max-width: 600px;

    background: #fff;
    border-radius: 8px;
    box-shadow: 0 8px 30px rgba(0, 0, 0, 0.2);

    max-height: 97vh; /* prevents overflow */
    overflow-y: auto; /* scroll if content is long */
  }
  /* MODAL */
  .modal {
    width: 760px;
    max-height: 90vh;
    background: #f8f6f2;
    border-radius: 8px;
    overflow: hidden;
    display: flex;
    flex-direction: column;
  }

  /* HEADER */
  .modal-header {
    background: #1f3b5b;
    color: #fff;
    padding: 14px 20px;
    font-family: var(--mono);
    font-size: 13px;
    display: flex;
    justify-content: flex-end;
  }

  /* BODY */
  .modal-body {
    padding: 24px 28px;
    overflow-y: auto;
  }

  /* TAG */
  .tag {
    display: inline-block;
    background: #e6f4ea;
    color: #2f855a;
    font-size: 11px;
    padding: 4px 8px;
    border-radius: 4px;
    font-family: var(--mono);
    margin-bottom: 10px;
  }

  /* TITLE */
  .modal-title {
    font-size: 20px;
    margin: 10px 0;
    color: #1f3b5b;
    font-weight: 600;
  }

  /* META */
  .meta {
    font-size: 16px;
    color: #777;
    margin-bottom: 15px;
  }

  /* SECTION TITLE */
  .section-title {
    font-size: 16px;
    letter-spacing: 1.5px;
    color: #777;
    margin: 20px 0 10px;
    font-family: var(--mono);
  }

  /* GRID */
  .info-grid {
    display: grid;
    grid-template-columns: 180px 1fr;
    row-gap: 10px;
    column-gap: 20px;
  }

  /* LABEL */
  .label {
    font-size: 15px;
    color: #888;
    font-family: var(--mono);
    letter-spacing: 1px;
  }

  /* VALUE */
  .value {
    font-size: 15px;
    color: #222;
  }

  /* LINK */
  .value a {
    color: #2b6cb0;
    text-decoration: none;
  }

  /* FILE */
  .file-box {
    background: #fde8e4;
    padding: 10px 12px;
    border-radius: 6px;
    display: inline-block;
    font-size: 13px;
    margin: 10px 0;
  }

  /* DESCRIPTION */
  .desc {
    font-size: 13px;
    line-height: 1.6;
    color: #333;
  }

  /* DISCLAIMER */
  .disclaimer {
    margin-top: 20px;
    border: 1px solid #e6d8a8;
    background: #fffbea;
    padding: 12px;
    font-size: 11px;
    color: #6b5e2e;
    border-radius: 4px;
    font-family: var(--mono);
  }
  .modal-body {
    word-wrap: break-word;
    overflow-wrap: break-word;
    word-break: break-word;
  }

  th {
    cursor: pointer;
    user-select: none;
  }

  .share-buttons {
    display: flex;
    gap: 40px;
    flex-wrap: wrap;
  }

  .share-btn {
    padding: 10px 14px;
    border-radius: 6px;
    border: 1px solid #d1d5db;
    background: white;
    cursor: pointer;
    font-size: 14px;
    text-decoration: none;
    color: #1f3b5b;
    font-weight: 600;
  }

  .share-btn:hover {
    background: #f3f4f6;
  }

  .share-section {
    display: flex;
    align-items: center;
    /* justify-content: space-between; */
      gap: 16px; 
    padding: 20px 0;
  }

  .section-title {
    font-size: 18px;
    font-weight: 700;
    color: #2d3748;
    margin: 0;
    letter-spacing: 1px;
    text-transform: uppercase;
  }

  .share-icons {
    display: flex;
    align-items: center;
    gap: 14px;
  }

  .icon-btn {
    width: 52px;
    height: 52px;
    border-radius: 50%;
    border: 1.5px solid #cbd5e1;
    background: #ffffff;
    display: flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
    transition: all 0.25s ease;
    padding: 0;
    text-decoration: none;
    box-shadow: 0 2px 6px rgba(0, 0, 0, 0.04);
  }

  .icon-btn:hover {
    transform: translateY(-2px);
    border-color: #2563eb;
    box-shadow: 0 6px 14px rgba(37, 99, 235, 0.16);
  }

  .icon-btn img {
    width: 50px;
    height: 50px;
    object-fit: contain;
  }
</style>
