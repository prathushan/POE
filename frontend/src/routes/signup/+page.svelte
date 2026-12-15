<script>
  import { goto } from '$app/navigation';

  let filer_name = $state('');
  let cik = $state('');
  let email = $state('');
  let contact_name = $state('');
  let password = $state('');
  let org_name = $state('');
  let message = $state('');

  // POE Weekly newsletter opt-in (2.2 Add-on 1). Unticked by default; never required.
  let newsletterOptIn = $state(false);

  // ✅ Toast state
  let accountCreated = $state(false);

  async function checkCIK() {
    if (cik.length < 5) return;

    const res = await fetch(`/api/cik?cik=${cik}`);
    const data = await res.json();

    if (data.found) {
      org_name = data.org_name;
      filer_name = data.org_name;
    } else {
      org_name = '';
    }
  }

  async function signup() {
    if (!filer_name || !email || !password || !contact_name) {
      message = 'Please fill in all required (*) fields.';
      return;
    }
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) {
      message = 'Please enter a valid organization email address (e.g. name@organization.org).';
      return;
    }
    if (cik && /\D/.test(cik.trim())) {
      message = 'Organization CIK must contain numbers only.';
      return;
    }
    if (cik && cik.replace(/\D/g, '').length > 10) {
      message = 'Organization CIK must be 10 digits or fewer.';
      return;
    }
    if (password.length < 6) {
      message = 'Password must be at least 6 characters.';
      return;
    }

    const res = await fetch('/api/auth/signup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email,
        password,
        cik,
        filer_name,
        contact_name,
        newsletter_opt_in: newsletterOptIn
      })
    });

    const data = await res.json();

    if (data.success) {
      // Account is created, but a server session is only established at sign in —
      // so show the success state, then send them to sign in.
      org_name = data.org_name || org_name;
      accountCreated = true;
      message = '';
      // If they don't click "sign in", drop them on the homepage after a moment.
      setTimeout(() => {
        goto('/');
      }, 6000);
    } else {
      message = data.message;
    }
  }
</script>
<svelte:head>
  <title>POE | Sign Up</title>
</svelte:head>
<div class="auth-wrapper">
  <div class="auth-card">

    {#if accountCreated}
      <div class="signup-success">
        <div class="success-badge">
          <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>
        </div>
        <h2>Welcome to Proxy Open Exchange</h2>
        <p class="success-msg">Your account has been created{#if org_name}, <strong>{org_name}</strong>{/if}. Sign in to start submitting shareholder proposals and related filings — your details will be filled in automatically on each submission.</p>
        <button class="btn-auth" on:click={() => goto('/login')}>Continue to sign in</button>
        <p class="redirect-note">Or go <a class="redirect-link" href="/" on:click|preventDefault={() => goto('/')}>back to the homepage</a> — redirecting in a few seconds…</p>
      </div>
    {:else}

    <div class="auth-logo">POE</div>

    <h2>Create Account</h2>
    <p class="auth-sub">
      Register your organization to submit shareholder proposals and related
      filings on the Proxy Open Exchange. The details you enter here will be
      filled in as filer information automatically on every subsequent
      submission.
    </p>

    <!-- 🔴 ERROR MESSAGE -->
    {#if message}
      <div class="error-banner">
        {message}
      </div>
    {/if}

    <label>Organization Name <span class="req">*</span></label>
    <input bind:value={filer_name} placeholder="i.e., Organization or Shareholder Name/Entity" />

    <label>Organization CIK Number </label>
    <input bind:value={cik} on:input={checkCIK} placeholder="10-digit Central Index Key" />

    <div class="helper-links">
      <a href="https://www.sec.gov/search-filings/cik-lookup" target="_blank">
        Look up your CIK on SEC EDGAR →
      </a>
      <a href="https://www.sec.gov/submit-filings/forms-index/aboutformsformidpdf" target="_blank">
        Don't have a CIK? Register here →
      </a>
    </div>

    <label>Organization Email <span class="req">*</span></label>
    <input bind:value={email} placeholder="e.g., name@organization.org" />

    <small class="note">
      Must match your organization's email domain. Consumer emails are not accepted.
    </small>

    <div class="row">
      <div>
        <label>Contact Name <span class="req">*</span></label>
        <input bind:value={contact_name} placeholder="Full name" />
      </div>

      <div>
        <label>Password <span class="req">*</span></label>
        <input type="password" bind:value={password} placeholder="Min. 6 characters" />
      </div>
    </div>

    <label class="newsletter-optin">
      <input type="checkbox" bind:checked={newsletterOptIn} />
      <span>Send me <strong>POE Weekly</strong>, the Friday digest of new shareholder proposals, no-action requests and exclusion decisions on POE. Unsubscribe any time.</span>
    </label>

    <button class="btn-auth" on:click={signup}>
      CREATE ACCOUNT
    </button>

    <p class="auth-footer">
      Already have an account?
      <a href="#" on:click={() => goto('/login')}>Sign in</a>
    </p>
    {/if}

  </div>
</div>

<style>
.req {
  color: red;
}

/* POE Weekly opt-in checkbox — matches the ".note" helper text style (color/family),
   keeping a slightly larger size for the checkbox label. */
.newsletter-optin {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  margin: 18px 0 20px;
  font-family: var(--sans, "Source Sans 3", "Helvetica Neue", sans-serif);
  font-size: 13px;
  font-weight: 400;
  line-height: 1.5;
  letter-spacing: normal;
  text-transform: none;
  color: #777;
  cursor: pointer;
}
.newsletter-optin input[type="checkbox"] {
  width: 16px;
  height: 16px;
  margin-top: 2px;
  flex: 0 0 auto;
  cursor: pointer;
  accent-color: #1a3a5c;
}
.newsletter-optin strong {
  color: #1a3a5c;
}

.error-banner {
  background: #f8d7da;
  color: #842029;
  padding: 10px;
  border-radius: 6px;
  margin: 10px 0 15px 0;
  text-align: center;
  font-size: 14px;
}

/* Account-created success state */
.signup-success {
  text-align: center;
  padding: 10px 4px 6px;
  animation: successIn 0.35s ease;
}
.success-badge {
  width: 64px;
  height: 64px;
  margin: 0 auto 18px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  color: #fff;
  background: linear-gradient(145deg, #2a8f4a, #1f6b34);
  box-shadow: 0 6px 16px rgba(31,107,52,0.35);
  animation: badgePop 0.4s ease 0.05s both;
}
.signup-success h2 {
  margin: 0 0 10px;
}
.success-msg {
  font-size: 14px;
  line-height: 1.6;
  color: #4b5563;
  max-width: 360px;
  margin: 0 auto 22px;
}
.success-msg strong { color: #1a3a5c; }
.signup-success .btn-auth { width: 100%; }
.redirect-note {
  font-size: 12px;
  color: #9aa0a8;
  margin: 14px 0 0;
}
.redirect-link {
  color: #1a3a5c;
  font-weight: 600;
  text-decoration: underline;
}
.redirect-link:hover {
  color: #c9a84c;
}
@keyframes successIn {
  from { opacity: 0; transform: translateY(8px); }
  to { opacity: 1; transform: none; }
}
@keyframes badgePop {
  from { transform: scale(0.4); opacity: 0; }
  60% { transform: scale(1.08); }
  to { transform: scale(1); opacity: 1; }
}
</style>