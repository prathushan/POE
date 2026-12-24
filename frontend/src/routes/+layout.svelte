<script>
  import "../app.css";
  import { page } from "$app/stores";
  import SubmitFilingModal from "$lib/SubmitFilingModal.svelte";
  import NewsletterSignup from "$lib/NewsletterSignup.svelte";

  // Admin pages have their own header/nav, so the public marketing header,
  // "Submit a Filing" hero bar and footer are hidden on /admin/* routes.
  const isAdminRoute = $derived($page.url.pathname.startsWith("/admin"));

  let showSubmit = $state(false);

  //   let { data } = $props();
  // // let user = $state(data. User);

  // async function logout() {
  // await fetch('/api/auth/logout', {
  //   method: 'POST',
  //   credentials: 'include'
  // });

  // window.location.href = '/';

  let { data } = $props();

  let userMenuOpen = $state(false);

  async function logout() {
    await fetch("/api/auth/logout", {
      method: "POST",
      credentials: "include",
    });

    // force full reload
    window.location.href = "/";
  }
</script>

<svelte:head>
  <title>POE | Proxy Open Exchange</title>

  <link rel="icon" href="/favicon.png" />
  <link rel="apple-touch-icon" href="/favicon.png" />
  <meta name="theme-color" content="#000000" />

  <!-- Google Tag Manager -->
  <script>
    (function (w, d, s, l, i) {
      w[l] = w[l] || [];

      w[l].push({
        "gtm.start": new Date().getTime(),
        event: "gtm.js",
      });
      var f = d.getElementsByTagName(s)[0],
        j = d.createElement(s),
        dl = l != "dataLayer" ? "&l=" + l : "";
      j.async = true;
      j.src = "https://www.googletagmanager.com/gtm.js?id=" + i + dl;
      f.parentNode.insertBefore(j, f);
    })(window, document, "script", "dataLayer", "GTM-5N5WK7RG");
  </script>
  <!-- End Google Tag Manager -->
</svelte:head>

<!-- TOP BAR -->
<!-- <div class="top-bar">
  <div class="container">
    <span>POE — Public Proxy Filing System</span>
    <div class="top-links">
      <a href="/about">About POE</a>
     <a href="/terms">Terms</a>
      <a href="/login">Sign In</a>
           <div class="submit-bar-text">
        Want to publish a resolution?
        <a
          href="https://docs.google.com/forms/d/e/1FAIpQLSdP-3Ui9cAX_GkrbWAvAIleA0PV6s38GYP7C5kTZYpXjGY45A/viewform"
          target="_blank"
          rel="noopener noreferrer"
          >
          Click here.
          </a>
     </div>

    </div>
  </div>
</div> -->
<noscript>
  <iframe
    src="https://www.googletagmanager.com/ns.html?id=GTM-5N5WK7RG"
    height="0"
    width="0"
    style="display:none;visibility:hidden"
  ></iframe>
</noscript>
<!-- HEADER -->
{#if !isAdminRoute}
<header>
  <div class="container header-main">
    <a href="/" class="logo-group">
      <div class="logo-seal">POE</div>
      <div class="logo-text">
        <h1>Proxy Open Exchange</h1>
        <p>Shareholder Proposal Publishing Platform</p>
      </div>
    </a>

    <nav class="header-nav">
      <a href="/">Home</a>
      <a href="/about">About</a>

      {#if data.user}
        <button class="btn-link" onclick={() => (showSubmit = true)}>Submit Filing</button>

        <div class="user-menu">
          <button
            class="user-menu-trigger"
            onclick={() => (userMenuOpen = !userMenuOpen)}
            aria-haspopup="true"
            aria-expanded={userMenuOpen}
            aria-label="Account menu"
            title={data.user.contact_name || data.user.org_name || data.user.email || "Account"}
          >
            <span class="user-avatar">{(data.user.contact_name || data.user.org_name || "?").trim().charAt(0).toUpperCase()}</span>
            <span class="caret" class:open={userMenuOpen}>▾</span>
          </button>
          {#if userMenuOpen}
            <div class="user-menu-backdrop" onclick={() => (userMenuOpen = false)} role="presentation"></div>
            <div class="user-menu-dropdown" role="menu">
              <a href="/account" role="menuitem" data-sveltekit-preload-data="hover" onclick={() => (userMenuOpen = false)}>Account Settings</a>
              <button type="button" class="user-menu-logout" role="menuitem" onclick={logout}>Logout</button>
            </div>
          {/if}
        </div>
      {:else}
        <a href="/login">Sign In</a>
        <a href="/signup">Sign Up</a>
      {/if}
    </nav>
  </div>
</header>

<!-- SUBMIT BAR -->
<div class="submit-bar">
  <div class="container submit-bar-inner">
    {#if data.user}
      <button class="btn-cta" onclick={() => (showSubmit = true)}>Submit a Filing →</button>
    {:else}
      <a href="/login"><button class="btn-cta">Submit a Filing →</button></a>
    {/if}
    <div class="submit-bar-text">Submit a new shareholder proposal or attach documents to an existing one.</div>
  </div>
</div>
{/if}

<slot />

{#if data.user}
  <SubmitFilingModal bind:open={showSubmit} user={data.user} />
{/if}

<!-- FOOTER -->
{#if !isAdminRoute}
<footer>
  <div class="container">
    <div class="footer-grid">
      <!-- LEFT -->
      <div class="footer-brand">
        <h4>Proxy Open Exchange</h4>
        <p>
          An open, community-driven platform for publishing shareholder
          proposals and related documents, and tracking proxy
          exclusion/inclusion status.
        </p>
      </div>

      <!-- NAV -->
      <div>
        <h5>Navigate</h5>
        <ul>
          <li><a href="/">Browse Proposals</a></li>
          {#if data.user}
            <li><button type="button" class="footer-link-btn" onclick={() => (showSubmit = true)}>Submit a Filing</button></li>
          {:else}
            <li><a href="/login">Submit a Filing</a></li>
          {/if}
          <li><a href="/about">About POE</a></li>
          <li><a href="/terms">Terms of Use</a></li>
        </ul>
      </div>

      <!-- RESOURCES -->
      <div>
        <h5>Resources</h5>
        <ul>
          <li>
            <a
              href="https://www.sec.gov/about/divisions-offices/division-corporation-finance/proxy-rules-schedules-14a14c-notice-012725"
              target="_blank"
              rel="noopener noreferrer"
            >
              Proposed SEC Rescission
            </a>
          </li>

          <li>
            <a
              href="https://www.ecfr.gov/current/title-17/section-240.14a-8"
              target="_blank"
              rel="noopener noreferrer"
            >
              Rule 14a-8 (Shareholder Proposals)
            </a>
          </li>

          <!-- <li>
      <a
        href="https://www.sec.gov/submit-filings/forms-index/aboutformsformidpdf"
        target="_blank"
        rel="noopener noreferrer"
      >
        Register for a CIK Number
      </a>
    </li> -->

          <!-- <li>
      <a href="/about">
        About POE & Why It Exists
      </a>
    </li> -->

          <li>
            <a href="/admin/login" class="admin-link"> Admin Portal </a>
          </li>
        </ul>
      </div>

      <!-- NEWSLETTER -->
      <div class="footer-newsletter">
        <h5>Newsletter</h5>
        <NewsletterSignup variant="footer" />
      </div>
    </div>

    <div class="footer-bottom">
      <span>© 2026 Proxy Open Exchange</span>
      <span>All filings published under CC BY 4.0</span>
    </div>
  </div>
</footer>
{/if}

<style>
  /* Match the other nav links (.header-nav a) exactly */
  .btn-link {
    color: rgba(255, 255, 255, 0.85);
    background: none;
    border: none;
    text-decoration: none;
    font-family: var(--mono);
    font-size: 12px;
    padding: 8px 14px;
    border-radius: 4px;
    transition: all 0.2s;
    text-transform: uppercase;
    letter-spacing: 0.05em;
    cursor: pointer;
  }
  .btn-link:hover { background: rgba(255, 255, 255, 0.1); color: #fff; }

  /* Signed-in user dropdown (org name → Account Settings / Logout) */
  .user-menu { position: relative; }
  .user-menu-trigger {
    display: inline-flex; align-items: center; gap: 5px;
    color: rgba(255, 255, 255, 0.9); background: rgba(255, 255, 255, 0.06);
    border: 1px solid rgba(255, 255, 255, 0.18); border-radius: 999px;
    padding: 4px 9px 4px 4px; cursor: pointer;
  }
  .user-menu-trigger:hover { background: rgba(255, 255, 255, 0.12); color: #fff; }
  .user-avatar {
    display: inline-flex; align-items: center; justify-content: center;
    width: 26px; height: 26px; border-radius: 50%;
    background: #c9a84c; color: #13294b;
    font-family: var(--mono); font-size: 12px; font-weight: 700; line-height: 1;
  }
  .user-menu-trigger .caret { font-size: 10px; transition: transform 0.15s; }
  .user-menu-trigger .caret.open { transform: rotate(180deg); }

  .user-menu-backdrop { position: fixed; inset: 0; z-index: 90; }
  .user-menu-dropdown {
    position: absolute; right: 0; top: calc(100% + 6px); z-index: 95; min-width: 180px;
    background: #fff; border: 1px solid var(--g2); border-radius: 6px; box-shadow: var(--shadow-lg);
    padding: 4px; display: flex; flex-direction: column;
  }
  .user-menu-dropdown a, .user-menu-logout {
    text-align: left; background: none; border: none; cursor: pointer;
    font-family: var(--mono); font-size: 12px; text-transform: uppercase; letter-spacing: 0.04em;
    color: var(--g5); text-decoration: none; padding: 9px 12px; border-radius: 4px;
  }
  .user-menu-dropdown a:hover, .user-menu-logout:hover { background: var(--paper); color: var(--blue); }
  .user-menu-logout { color: var(--g5); border-top: 1px solid var(--g1); margin-top: 2px; }
  .user-menu-logout:hover { color: var(--accent); }
</style>
