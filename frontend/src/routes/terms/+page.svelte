<script>
</script>
<svelte:head>
  <title>POE | Terms of Use</title>
</svelte:head>
<div class="terms-container">

  <h1>Terms of Use</h1>
  <p class="updated">Last updated: December 1, 2026</p>

  <section>
    <h2>1. Acceptance of Terms</h2>
    <p>
      By accessing or using the Proxy Open Exchange ("POE," "the Platform"), you agree to be bound by these Terms of Use.
      POE is operated by <em>As You Sow</em> ("Operator"), a 501(c)(3) nonprofit organization.
    </p>
  </section>

  <section>
    <h2>2. Purpose of the Platform</h2>
    <p>
      POE is a community-driven, open-access platform for the publication of shareholder proposals and related materials, including no-action notices, proxy-statement outcomes, and exempt solicitations.
      POE is not affiliated with, endorsed by, or part of the SEC or EDGAR filing system. Filings made on POE are voluntary, not SEC required filings.
    </p>
  </section>

  <section>
    <h2>3. User Accounts and Verification</h2>
    <p>
      To submit a filing, users must create an account verified through their CIK number and a matching organizational or individual email domain. The organization name, CIK, and contact details you register are used to populate the filer information on each submission. By filing on POE, you represent and warrant that:
    </p>
    <ul>
      <li>You are authorized to submit on behalf of the organization or as an approved individual when noted when you registered</li>
      <li>All information you provide is accurate and current</li>
      <li>You will maintain the confidentiality of your account credentials</li>
    </ul>
  </section>

  <section>
    <h2>4. Submitting Filings</h2>
    <p>By submitting a shareholder proposal, no-action notice, or exempt solicitation to POE, you represent and warrant that:</p>
    <ul>
      <li>You are authorized to act on behalf of the organization you register</li>
      <li>You have the authority to submit materials on behalf of the named proponent</li>
      <li>The submitted materials are accurate, current, and comply with applicable securities laws</li>
      <li>
        You grant POE a non-exclusive, royalty-free license to publish and distribute materials under
        Creative Commons Attribution 4.0 (CC BY 4.0)
      </li>
      <li>Documents you attach to a proposal will be published immediately, without prior POE administrator approval; all documents submitted are subject to content moderation review (Section 7)</li>
      <li>You will update the proxy status of your proposal once the company's definitive proxy statement is published or allow the administrator to do so.</li>
    </ul>
  </section>

  <section>
    <h2>5. Disclaimer of Liability</h2>
    <p class="highlight">
      THE POE PLATFORM IS PROVIDED "AS IS" AND "AS AVAILABLE." The Operator and all associated parties disclaim all warranties.
    </p>
    <p>
      In no event shall the Operator be liable for damages arising from use of the Platform, including errors, omissions, or reliance on content.
    </p>
  </section>

  <section>
    <h2>6. Hold Harmless</h2>
    <p>
      You agree to hold harmless the Operator and its affiliated organizations from any claims, damages, losses, liabilities or expenses arising from your use of the Platform, your submissions, or your violation of these Terms.
    </p>
  </section>

  <section>
    <h2>7. Content Moderation</h2>
    <p>
      POE reserves the right to review, approve, reject, or remove any filing or attached document that does not conform with the requirements of the site. New shareholder proposals are reviewed before publication. Documents attached to an approved proposal by its original filer are published on submission and may be removed after the fact.
    </p>
  </section>

  <section>
    <h2>8. Not Investment Advice</h2>
    <p>
      Nothing on POE constitutes investment advice or a recommendation to buy or sell any security.
    </p>
  </section>

  <section>
    <h2>9. Intellectual Property</h2>
    <p>
      User submissions are published under the Creative Commons Attribution 4.0 International (CC BY 4.0) license. Others may copy, share, republish, or adapt your content (with attribution), but you retain ownership of your original content. The platform design, branding, and code belong to <em>As You Sow</em>.
    </p>
  </section>

  <section>
    <h2>10. Limitation of Liability for Participating Organizations</h2>
    <p>
      Organizations submitting filings are solely responsible for their content. Other organizations and POE Operators are not liable.
    </p>
  </section>

  <section>
    <h2>11. Governing Law</h2>
    <p>
      These Terms are governed by the laws of California. Disputes shall be resolved in Contra Costa County courts.
    </p>
  </section>

  <section>
    <h2>12. Newsletter and Email Communications</h2>
    <p>
      If you opt in to POE Weekly — our Friday digest of new shareholder proposals, no-action
      requests and exclusion decisions — your email address (and, for account holders, your name
      and organization) is sent to and stored by <strong>Mailchimp</strong> (Intuit Mailchimp),
      the email service provider we use to manage subscriptions and send the newsletter. You can
      unsubscribe at any time using the link in every email, or, if you have an account, from your
      Account Settings. Opting in is never required to create an account or submit a filing.
    </p>
  </section>

  <section>
    <h2>13. Contact</h2>
    <p>
      For questions, contact: <a href="mailto:contact@proxyopenexchange.org">contact@proxyopenexchange.org</a>
    </p>
  </section>

</div>

<style>
.terms-container {
  max-width: 780px;
  margin: 56px auto 80px;
  padding: 48px 56px;
  background: #fff;
  border: 1px solid var(--g2);
  border-radius: 10px;
  box-shadow: var(--shadow-sm);
  line-height: 1.75;
  color: var(--g5);
  font-family: var(--sans);
  font-size: 15.5px;
}

h1 {
  font-family: var(--serif);
  font-size: 34px;
  font-weight: 400;
  line-height: 1.15;
  margin: 0 0 10px;
  color: var(--blue);
}

.updated {
  font-family: var(--mono);
  font-size: 12px;
  letter-spacing: .02em;
  text-transform: uppercase;
  color: var(--g4);
  margin: 0 0 8px;
}

/* gold divider under the title */
.terms-container > h1 + .updated::after {
  content: "";
  display: block;
  width: 56px;
  height: 3px;
  background: var(--gold);
  border-radius: 2px;
  margin-top: 20px;
}

section {
  margin-bottom: 30px;
}

h2 {
  font-family: var(--serif);
  font-size: 20px;
  font-weight: 400;
  margin: 0 0 10px;
  color: var(--blue);
}

p {
  margin: 0 0 10px;
}

ul {
  margin: 10px 0 0;
  padding-left: 22px;
}

li {
  margin-bottom: 7px;
}

a {
  color: var(--blue-light);
  text-decoration: underline;
  text-underline-offset: 2px;
  transition: color .15s ease;
}

a:hover {
  color: var(--gold);
}

.highlight {
  background: var(--paper-warm);
  border-left: 4px solid var(--gold);
  padding: 14px 18px;
  border-radius: 4px;
  font-size: 13.5px;
  font-weight: 600;
  color: var(--g5);
  letter-spacing: .01em;
}

@media (max-width: 640px) {
  .terms-container {
    margin: 24px 16px 48px;
    padding: 32px 24px;
  }
  h1 { font-size: 28px; }
}
</style>
