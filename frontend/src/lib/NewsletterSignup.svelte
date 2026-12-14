<script>
  // POE Weekly standalone sign-up field (Add-on 2, Option B).
  // Posts the email to /api/newsletter/subscribe and confirms inline — no page leave.
  // variant: "sidebar" (light card) | "footer" (on the dark footer).
  let { variant = "sidebar" } = $props();

  let email = $state("");
  let website = $state(""); // honeypot — real people leave this blank
  let busy = $state(false);
  let done = $state(false);
  let error = $state("");

  const fieldId = "poe-weekly-email-" + variant;

  async function submit(e) {
    e.preventDefault();
    if (busy) return;
    error = "";
    busy = true;
    try {
      const res = await fetch("/api/newsletter/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, website }),
      });
      const d = await res.json().catch(() => ({}));
      if (res.ok && d.success) {
        done = true;
      } else {
        error = d.message || "Could not subscribe. Please try again.";
      }
    } catch {
      error = "Could not reach the server. Please try again.";
    } finally {
      busy = false;
    }
  }
</script>

<div class="poe-weekly-signup {variant}">
  {#if done}
    <div class="nw-done">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>
      <span>You're on the list. The first issue arrives Friday.</span>
    </div>
  {:else}
    <form onsubmit={submit} novalidate>
      <label class="nw-label" for={fieldId}>Get POE Weekly</label>
      <p class="nw-hint">New shareholder proposals, no-action requests and exclusion decisions, every Friday.</p>
      <div class="nw-row">
        <input id={fieldId} type="email" bind:value={email} placeholder="you@organization.org" required autocomplete="email" />
        <button type="submit" disabled={busy}>{busy ? "…" : "Subscribe"}</button>
      </div>
      <!-- honeypot: hidden off-screen; bots fill it, people don't -->
      <div aria-hidden="true" style="position:absolute;left:-5000px" tabindex="-1">
        <input type="text" name="website" bind:value={website} tabindex="-1" autocomplete="off" />
      </div>
      {#if error}<p class="nw-err">{error}</p>{/if}
      <p class="nw-consent">Every Friday. Unsubscribe any time. <a href="/terms">Terms &amp; privacy</a>.</p>
    </form>
  {/if}
</div>

<style>
  .poe-weekly-signup { font-family: var(--sans, inherit); }
  .nw-label { display: block; font-size: 13px; font-weight: 700; letter-spacing: 0.02em; margin-bottom: 4px; }
  .nw-hint { font-size: 12px; line-height: 1.45; margin: 0 0 10px; }
  .nw-row { display: flex; gap: 8px; }
  .nw-row input {
    flex: 1 1 auto; min-width: 0; font-family: var(--sans, inherit); font-size: 13px;
    padding: 9px 11px; border-radius: 6px; border: 1px solid var(--g2, #d4cfc5); background: #fff; color: var(--ink, #2b2f36);
  }
  .nw-row input:focus { outline: none; border-color: var(--blue, #1a3a5c); box-shadow: 0 0 0 3px rgba(26,58,92,0.12); }
  .nw-row button {
    flex: 0 0 auto; font-family: var(--mono, monospace); font-size: 11px; font-weight: 600;
    text-transform: uppercase; letter-spacing: 0.08em; padding: 9px 14px; border-radius: 6px;
    border: none; cursor: pointer; background: var(--gold, #c9a84c); color: var(--blue, #1a3a5c); white-space: nowrap;
  }
  .nw-row button:hover:not(:disabled) { background: #d4b45a; }
  .nw-row button:disabled { opacity: 0.6; cursor: default; }
  .nw-err { font-size: 12px; margin: 8px 0 0; color: #b4433a; line-height: 1.4; }
  .nw-consent { font-size: 11px; line-height: 1.45; margin: 8px 0 0; }
  .nw-consent a { text-decoration: underline; }
  .nw-done { display: flex; align-items: flex-start; gap: 8px; font-size: 13px; line-height: 1.5; }
  .nw-done svg { flex: 0 0 auto; margin-top: 1px; }

  /* Light sidebar card — narrow, so stack the field and button */
  .poe-weekly-signup.sidebar .nw-label { color: var(--blue, #1a3a5c); }
  .poe-weekly-signup.sidebar .nw-hint { color: var(--g4, #7a746a); }
  .poe-weekly-signup.sidebar .nw-done { color: #1f6b34; }
  .poe-weekly-signup.sidebar .nw-consent { color: var(--g4, #7a746a); }
  .poe-weekly-signup.sidebar .nw-consent a { color: var(--blue, #1a3a5c); }
  .poe-weekly-signup.sidebar .nw-row { flex-direction: column; }
  .poe-weekly-signup.sidebar .nw-row input { width: 100%; }
  .poe-weekly-signup.sidebar .nw-row button { width: 100%; padding: 10px 14px; }

  /* Dark footer */
  .poe-weekly-signup.footer .nw-label { color: #fff; }
  .poe-weekly-signup.footer .nw-hint { color: rgba(255,255,255,0.72); }
  .poe-weekly-signup.footer .nw-row input { background: rgba(255,255,255,0.08); border-color: rgba(255,255,255,0.2); color: #fff; }
  .poe-weekly-signup.footer .nw-row input::placeholder { color: rgba(255,255,255,0.5); }
  .poe-weekly-signup.footer .nw-row input:focus { border-color: var(--gold, #c9a84c); box-shadow: 0 0 0 3px rgba(201,168,76,0.2); }
  .poe-weekly-signup.footer .nw-done { color: #d7e8d9; }
  .poe-weekly-signup.footer .nw-err { color: #f0b4ad; }
  .poe-weekly-signup.footer .nw-consent { color: rgba(255,255,255,0.6); }
  .poe-weekly-signup.footer .nw-consent a { color: rgba(255,255,255,0.85); }
</style>
