import { json } from '@sveltejs/kit';
import pool from '$lib/server/db';
import { sendMail } from '$lib/server/mail';
import { submittedDateError, submittedDateRequiredError } from '$lib/validateDates.js';
import { env } from '$env/dynamic/private';
import fs from 'fs';
import path from 'path';

// Where uploaded files are written. On staging/prod set UPLOAD_DIR to a
// persistent path OUTSIDE the repo (e.g. /var/poe/uploads) so a redeploy
// (`git reset --hard`) can't wipe files uploaded through the live site — the
// cause of broken 📄 links after deploys. Defaults to static/uploads for dev.
const UPLOAD_DIR = process.env.UPLOAD_DIR || 'static/uploads';

// Escape user-supplied text before placing it into an HTML email.
const esc = (s) =>
  String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

// Save an uploaded File and return { key, filename }. The key is always the
// stable URL path (uploads/<filename>), independent of the physical directory,
// so it is served by src/routes/uploads/[...file] regardless of UPLOAD_DIR.
function saveFile(file) {
  if (!file || typeof file === 'string' || file.size === 0) return { key: null, filename: null };
  if (!fs.existsSync(UPLOAD_DIR)) fs.mkdirSync(UPLOAD_DIR, { recursive: true });
  const filename = Date.now() + '-' + file.name;
  const filepath = path.join(UPLOAD_DIR, filename);
  return file.arrayBuffer().then((buf) => {
    fs.writeFileSync(filepath, Buffer.from(buf));
    return { key: 'uploads/' + filename, filename };
  });
}

export const POST = async ({ request, locals }) => {
  try {
    const form = await request.formData();
    const mode = form.get('mode') || 'standalone';
    const user = locals.user;
    // Admins upload standalone exempt solicitations on behalf of organizations via
    // the /admin/submit page. They have a server-verified admin session (locals.isAdmin,
    // set in hooks from the admin cookie) but no filer session, so the filer identity
    // comes from the form. Every other path still requires a signed-in filer.
    const isAdmin = locals.isAdmin === true;
    if (!user && !(isAdmin && mode === 'standalone')) {
      return json({ message: 'Not authenticated' }, { status: 401 });
    }

    // ─────────────────────────── NEW PROPOSAL ───────────────────────────
    if (mode === 'new') {
      const company_name = form.get('company_name');
      const registrant_cik = form.get('registrant_cik');
      const proposal_topic = form.get('proposal_topic');
      const proposal_text = form.get('proposal_text') || null;
      const meeting_date = form.get('meeting_date') || null;
      const meeting_date_known = form.get('meeting_date_known') === 'true';
      const proxy_status = form.get('proxy_status') || null;
      const date_submitted_to_company = form.get('date_submitted_to_company') || null;
      const proxy_preview_interest = form.get('proxy_preview_interest') === 'true';
      const primary = form.get('primary_file');

      if (!company_name || !registrant_cik || !proposal_topic || !primary || primary.size === 0) {
        return json({ message: 'Missing required proposal fields or supporting PDF' }, { status: 400 });
      }
      const dateErr = submittedDateRequiredError(date_submitted_to_company, meeting_date);
      if (dateErr) return json({ message: dateErr }, { status: 400 });
      const pdf = await saveFile(primary);

      await pool.query(
        `INSERT INTO filings
          (accession_number, filing_type, company_name, company_cik, memo_submitter,
           filer_user_id, filer_name, filer_cik, contact_name, contact_cik, contact_email,
           subject, proposal_topic, proposal_text, meeting_date, meeting_date_known, proxy_status, proxy_preview_interest,
           date_submitted_to_company, pdf_s3_key, pdf_filename, status)
         VALUES ($1,'proposal',$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,'pending')`,
        [
          'PROP-' + Date.now(), company_name, registrant_cik, company_name,
          user.id, user.org_name, user.cik, user.contact_name || '-', user.cik, user.email,
          proposal_topic, proposal_topic, proposal_text, meeting_date, meeting_date_known, proxy_status, proxy_preview_interest,
          date_submitted_to_company, pdf.key, pdf.filename,
        ]
      );
      // Notify the Proxy Preview team when the filer opts in (fire-and-forget so
      // the submission isn't blocked/delayed by email). Recipient is configurable
      // via PROXY_PREVIEW_NOTIFY_TO, defaulting to knoce@asyousow.org.
      if (proxy_preview_interest) {
        const notifyTo = env.PROXY_PREVIEW_NOTIFY_TO || 'knoce@asyousow.org';
        const org = user.org_name || '—';
        const contactName = user.contact_name || '—';
        const filerEmail = user.email || '—';
        const filerCik = user.cik || '—';
        const agm = meeting_date || 'Not provided';
        const resolved = proposal_text || 'Not provided';
        const submittedAt = new Date().toISOString().replace('T', ' ').slice(0, 16) + ' UTC';

        sendMail({
          to: notifyTo,
          subject: `Proxy Preview interest — ${company_name} (${org})`,
          text:
            `A filer checked "interested in Proxy Preview" while submitting a shareholder ` +
            `proposal on POE. Details below so you can follow up.\n\n` +
            `FILER (contact for follow-up)\n` +
            `  Organization: ${org}\n` +
            `  Contact name: ${contactName}\n` +
            `  Email:        ${filerEmail}\n` +
            `  Filer CIK:    ${filerCik}\n\n` +
            `PROPOSAL\n` +
            `  Company:      ${company_name} (CIK ${registrant_cik})\n` +
            `  Topic:        ${proposal_topic}\n` +
            `  Est. meeting: ${agm}\n` +
            `  Resolved clause: ${resolved}\n\n` +
            `Submitted: ${submittedAt}\n`,
          html: `
  <div style="background:#f4f1ea;padding:28px 12px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#2b2f36">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:580px;margin:0 auto">
      <tr><td style="background:#1a3a5c;padding:22px 28px;border-radius:8px 8px 0 0">
        <div style="color:#ffffff;font-size:18px;font-weight:700">Proxy Open Exchange</div>
        <div style="color:#c9a84c;font-size:11px;letter-spacing:.14em;margin-top:5px">PROXY PREVIEW — INTEREST</div>
      </td></tr>
      <tr><td style="background:#ffffff;padding:26px 28px;border:1px solid #e6e1d6;border-top:none;border-radius:0 0 8px 8px">
        <p style="margin:0 0 20px;font-size:15px;line-height:1.55">A filer checked <strong>&ldquo;interested in Proxy Preview&rdquo;</strong> while submitting a shareholder proposal. Their details are below so you can follow up.</p>
        <div style="font-size:11px;letter-spacing:.12em;color:#9aa0a8;font-weight:700;margin-bottom:8px">FILER — CONTACT FOR FOLLOW-UP</div>
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size:14px;line-height:1.6;margin-bottom:20px">
          <tr><td style="color:#6b7280;width:150px;padding:3px 0">Organization</td><td style="padding:3px 0"><strong>${esc(org)}</strong></td></tr>
          <tr><td style="color:#6b7280;padding:3px 0">Contact name</td><td style="padding:3px 0">${esc(contactName)}</td></tr>
          <tr><td style="color:#6b7280;padding:3px 0">Email</td><td style="padding:3px 0"><a href="mailto:${esc(filerEmail)}" style="color:#1a3a5c;font-weight:600">${esc(filerEmail)}</a></td></tr>
          <tr><td style="color:#6b7280;padding:3px 0">Filer CIK</td><td style="padding:3px 0">${esc(filerCik)}</td></tr>
        </table>
        <div style="font-size:11px;letter-spacing:.12em;color:#9aa0a8;font-weight:700;margin-bottom:8px">PROPOSAL</div>
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size:14px;line-height:1.6">
          <tr><td style="color:#6b7280;width:150px;padding:3px 0;vertical-align:top">Company</td><td style="padding:3px 0">${esc(company_name)} <span style="color:#9aa0a8">(CIK ${esc(registrant_cik)})</span></td></tr>
          <tr><td style="color:#6b7280;padding:3px 0;vertical-align:top">Topic</td><td style="padding:3px 0">${esc(proposal_topic)}</td></tr>
          <tr><td style="color:#6b7280;padding:3px 0;vertical-align:top">Est. meeting</td><td style="padding:3px 0">${esc(agm)}</td></tr>
          <tr><td style="color:#6b7280;padding:3px 0;vertical-align:top">Resolved clause</td><td style="padding:3px 0;white-space:pre-wrap">${esc(resolved)}</td></tr>
        </table>
        <p style="margin:22px 0 0;font-size:12px;color:#9aa0a8">Submitted ${esc(submittedAt)}</p>
      </td></tr>
      <tr><td style="padding:16px 28px;font-size:12px;color:#9aa0a8;text-align:center;line-height:1.5">Automated notification from Proxy Open Exchange.</td></tr>
    </table>
  </div>`,
        }).catch((e) => console.error('[mail] Proxy Preview notify failed:', e));
      }

      return json({ success: true, filing_type: 'proposal' });
    }

    // ───────────────────── ATTACH: NO-ACTION / EXCLUSION ─────────────────────
    if (mode === 'no_action') {
      const proposal_id = form.get('proposal_id');
      const exclusion_basis = form.get('exclusion_basis');
      const notice_date = form.get('notice_date') || null;
      if (!proposal_id || !exclusion_basis) {
        return json({ message: 'Missing proposal or exclusion basis' }, { status: 400 });
      }
      const parent = await ownedProposal(proposal_id, user);
      if (!parent) return json({ message: 'Proposal not found or not yours' }, { status: 403 });

      const letter = await saveFile(form.get('company_letter_file'));
      const response = await saveFile(form.get('response_file'));

      await pool.query(
        `INSERT INTO filings
          (accession_number, filing_type, proposal_id, company_name, company_cik,
           filer_user_id, filer_name, filer_cik, contact_email,
           exclusion_basis, notice_date,
           company_letter_pdf_s3_key, company_letter_pdf_filename,
           response_pdf_s3_key, response_pdf_filename, status)
         VALUES ($1,'no_action',$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,'approved')`,
        [
          'NA-' + Date.now(), proposal_id, parent.company_name, parent.company_cik,
          user.id, user.org_name, user.cik, user.email,
          exclusion_basis, notice_date,
          letter.key, letter.filename, response.key, response.filename,
        ]
      );
      // Attachments publish immediately (scope §2/§5) — set the parent flag now.
      await pool.query(`UPDATE filings SET has_no_action = true WHERE id = $1`, [proposal_id]);
      return json({ success: true, filing_type: 'no_action' });
    }

    // ───────────────────── ATTACH: EXEMPT SOLICITATION ─────────────────────
    if (mode === 'exempt') {
      const proposal_id = form.get('proposal_id');
      const def14a_link = form.get('def14a_link') || null;
      const item_number = form.get('item_number') || null;
      const voluntary = form.get('voluntary_5m') === 'true';
      const agm_date = form.get('agm_date') || null; // round-2 §6: optionally confirm the proposal's AGM
      const agm_known = form.get('agm_known') === 'true'; // Estimated vs Known (confirmed) from the exempt form
      const primary = form.get('primary_file');
      if (!proposal_id || !primary || primary.size === 0) {
        return json({ message: 'Missing proposal or exempt solicitation PDF' }, { status: 400 });
      }
      const parent = await ownedProposal(proposal_id, user);
      if (!parent) return json({ message: 'Proposal not found or not yours' }, { status: 403 });

      const pdf = await saveFile(primary);
      await pool.query(
        `INSERT INTO filings
          (accession_number, filing_type, proposal_id, company_name, company_cik,
           filer_user_id, filer_name, filer_cik, contact_email,
           def14a_link, item_number, voluntary_filing, pdf_s3_key, pdf_filename, status)
         VALUES ($1,'exempt_solicitation',$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,'approved')`,
        [
          'ES-' + Date.now(), proposal_id, parent.company_name, parent.company_cik,
          user.id, user.org_name, user.cik, user.email,
          def14a_link, item_number, voluntary, pdf.key, pdf.filename,
        ]
      );
      // Attachments publish immediately (scope §2/§5) — set the parent flag now.
      await pool.query(`UPDATE filings SET has_exempt_solicitation = true WHERE id = $1`, [proposal_id]);
      // round-2 §6: if an AGM date was supplied, confirm it on the parent proposal.
      if (agm_date) {
        await pool.query(
          `UPDATE filings SET meeting_date = $1, meeting_date_known = $2 WHERE id = $3`,
          [agm_date, agm_known, proposal_id]
        );
      }
      return json({ success: true, filing_type: 'exempt_solicitation' });
    }

    // ───────────────────── STANDALONE (legacy exempt sol) ─────────────────────
    const def14a_link = form.get('def14a_link');
    const company_name = form.get('company_name');
    const subject = form.get('subject');
    const item_number = form.get('item_number') || null;
    const contact_name = form.get('contact_name') || null;
    const voluntary = form.get('voluntary_5m') === 'true';
    // The admin page posts the PDF as `file`; the filer modal posts `primary_file`.
    const primary = form.get('primary_file') || form.get('file');
    if (!def14a_link || !subject || !primary || primary.size === 0) {
      return json({ message: 'Missing required fields' }, { status: 400 });
    }

    // Filer identity: a signed-in filer files under their own account; an admin files
    // on behalf of an organization and types it on the form (company_name = the filer
    // org, company_cik = its CIK), so the row isn't linked to a user account.
    const filerName   = isAdmin ? (form.get('company_name')  || null) : user.org_name;
    const filerCik    = isAdmin ? (form.get('company_cik')   || null) : user.cik;
    const filerEmail  = isAdmin ? (form.get('contact_email') || null) : user.email;
    const filerUserId = isAdmin ? null : user.id;
    // Subject company shown as "Company": the admin enters it as memo_submitter
    // ("Company Name"); a filer provides it as company_name on their own form.
    const memoCompany = isAdmin ? (form.get('memo_submitter') || null) : company_name;

    if (isAdmin && (!filerName || !filerCik || !filerEmail)) {
      return json({ message: 'Organization name, CIK and email are required.' }, { status: 400 });
    }

    const pdf = await saveFile(primary);
    await pool.query(
      `INSERT INTO filings
        (accession_number, filing_type, company_name, company_cik, def14a_link, item_number,
         filer_user_id, filer_name, filer_cik, memo_submitter,
         contact_name, contact_cik, contact_email, voluntary_filing,
         pdf_s3_key, pdf_filename, subject, status)
       VALUES ($1,'exempt_solicitation',$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,'pending')`,
      [
        'PX-' + Date.now(), filerName, filerCik, def14a_link, item_number,
        filerUserId, filerName, filerCik, memoCompany,
        contact_name || '-', filerCik, filerEmail, voluntary,
        pdf.key, pdf.filename, subject,
      ]
    );
    return json({ success: true, filing_type: 'exempt_solicitation' });
  } catch (err) {
    console.log('CREATE ERROR:', err);
    return json({ message: err.message || 'Server error' }, { status: 500 });
  }
};

// Fetch a proposal only if it belongs to this user (or user is admin).
async function ownedProposal(id, user) {
  const r = await pool.query(
    `SELECT id, company_name, company_cik, filer_user_id, filer_name FROM filings
      WHERE id = $1 AND filing_type = 'proposal'`,
    [id]
  );
  const p = r.rows[0];
  if (!p) return null;
  if (ownsProposal(p, user)) return p;
  return null;
}

// Ownership: the linked filer, an admin, OR — for rows never linked to a user id
// (imported / seeded) — the org whose name matches. Matches /api/filings/my-proposals.
function ownsProposal(p, user) {
  if (user.is_admin) return true;
  if (p.filer_user_id != null) return p.filer_user_id === user.id;
  const org = (user.org_name || '').trim().toLowerCase();
  return org !== '' && (p.filer_name || '').trim().toLowerCase() === org;
}
