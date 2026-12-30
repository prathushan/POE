import pool from '$lib/server/db';
import ExcelJS from 'exceljs';

// Admin export: all filings as a formatted .xlsx (proper column widths, a bold
// frozen header, and filters) so it reads well in Excel / Google Sheets. One row
// per filing (proposals + their no-action / exempt-solicitation attachments).
// key = DB column, label = header, width = column width in characters.
const COLUMNS = [
  ['id', 'ID', 8],
  ['filing_type', 'Type', 18],
  ['status', 'Status', 12],
  ['company_name', 'Company', 32],
  ['company_cik', 'Company CIK', 14],
  ['filer_name', 'Filer', 28],
  ['filer_cik', 'Filer CIK', 12],
  ['contact_name', 'Contact Name', 20],
  ['contact_email', 'Contact Email', 30],
  ['proposal_topic', 'Topic', 28],
  ['proposal_text', 'Resolved Clause', 60],
  ['meeting_date', 'Annual Meeting', 15],
  ['meeting_date_known', 'Meeting Date Known', 16],
  ['date_submitted_to_company', 'Submitted to Company', 18],
  ['proxy_status', 'Proxy Status', 13],
  ['has_no_action', 'Has No-Action', 13],
  ['exclusion_basis', 'Exclusion Basis', 30],
  ['notice_date', 'No-Action Notice Date', 18],
  ['has_exempt_solicitation', 'Has Exempt Sol.', 15],
  ['def14a_link', 'DEF 14A Link', 42],
  ['item_number', 'Item Number', 12],
  ['anti_esg', 'Anti-ESG', 10],
  ['proxy_preview_url', 'Proxy Preview Link', 42],
  ['proxy_preview_interest', 'Proxy Preview Interest', 18],
  ['pdf_filename', 'PDF Filename', 30],
  ['created_at', 'Submitted At', 18],
];

const BOOL_KEYS = new Set([
  'meeting_date_known', 'has_no_action', 'has_exempt_solicitation',
  'anti_esg', 'proxy_preview_interest',
]);

import { requireAdmin } from '$lib/server/session';
export const GET = async ({ locals }) => {
  const denied = requireAdmin(locals); if (denied) return denied;
  try {
    const result = await pool.query(`
      SELECT id, filing_type, status, company_name, company_cik, filer_name, filer_cik,
             contact_name, contact_email, proposal_topic, proposal_text,
             to_char(meeting_date, 'YYYY-MM-DD') AS meeting_date, meeting_date_known,
             to_char(date_submitted_to_company, 'YYYY-MM-DD') AS date_submitted_to_company,
             proxy_status, has_no_action, exclusion_basis,
             to_char(notice_date, 'YYYY-MM-DD') AS notice_date,
             has_exempt_solicitation, def14a_link, item_number,
             anti_esg, proxy_preview_url, proxy_preview_interest, pdf_filename,
             to_char(created_at, 'YYYY-MM-DD HH24:MI') AS created_at
        FROM filings
       WHERE status <> 'deleted'
       ORDER BY created_at DESC
    `);

    const wb = new ExcelJS.Workbook();
    wb.creator = 'Proxy Open Exchange';
    wb.created = new Date();
    const ws = wb.addWorksheet('Filings', {
      views: [{ state: 'frozen', ySplit: 1 }], // freeze the header row
    });

    ws.columns = COLUMNS.map(([key, label, width]) => ({ header: label, key, width }));

    // Header row styling: bold white on navy, taller.
    const head = ws.getRow(1);
    head.height = 22;
    head.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 11 };
    head.alignment = { vertical: 'middle' };
    head.eachCell((cell) => {
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1A3A5C' } };
    });

    // Data rows (booleans → Yes/No, nulls → blank).
    for (const r of result.rows) {
      const row = {};
      for (const [key] of COLUMNS) {
        const v = r[key];
        row[key] = v === null || v === undefined ? '' : BOOL_KEYS.has(key) ? (v ? 'Yes' : 'No') : v;
      }
      ws.addRow(row);
    }

    // Filter dropdowns on every column.
    ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: COLUMNS.length } };

    const buf = await wb.xlsx.writeBuffer();
    const today = new Date().toISOString().slice(0, 10);
    return new Response(buf, {
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="poe-filings-${today}.xlsx"`,
        'cache-control': 'no-store',
      },
    });
  } catch (err) {
    console.log('ADMIN EXPORT ERROR:', err);
    return new Response('Export failed', { status: 500 });
  }
};
