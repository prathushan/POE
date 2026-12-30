// Hardened file-upload handling for filing PDFs. Shared by every upload
// endpoint so the rules can't drift.
//
// Protections:
//  - PDF only: checked by extension AND the %PDF magic bytes, so an attacker
//    can't upload .html/.svg/.js and get stored XSS when it's served back.
//  - Size cap (20 MB): blocks resource-exhaustion / disk-filling uploads.
//  - The on-disk filename is random and server-generated — NEVER taken from
//    the client — which removes any path-traversal ("../../") risk.
//  - The display filename (shown in the UI / stored in pdf_filename) is
//    sanitized and length-capped.
import fs from 'fs';
import path from 'path';
import { randomBytes } from 'node:crypto';

const UPLOAD_DIR = process.env.UPLOAD_DIR || 'static/uploads';
const MAX_BYTES = 20 * 1024 * 1024; // 20 MB
const PDF_MAGIC = Buffer.from('%PDF-');

export class UploadError extends Error {
  constructor(message) {
    super(message);
    this.name = 'UploadError';
    this.status = 400;
  }
}

// Validate + store an uploaded PDF. Returns { key, filename }; { null, null }
// when there is no file. Throws UploadError (status 400) on a bad upload.
export async function savePdf(file) {
  if (!file || typeof file === 'string' || file.size === 0) return { key: null, filename: null };

  if (typeof file.size === 'number' && file.size > MAX_BYTES) {
    throw new UploadError('File is too large (maximum 20 MB).');
  }

  const original = String(file.name || 'upload.pdf');
  const base = original.split(/[\\/]/).pop(); // strip any path the client sent
  if (!/\.pdf$/i.test(base)) throw new UploadError('Only PDF files are allowed.');

  const buf = Buffer.from(await file.arrayBuffer());
  if (buf.length > MAX_BYTES) throw new UploadError('File is too large (maximum 20 MB).');
  if (buf.length < 5 || !buf.subarray(0, 5).equals(PDF_MAGIC)) {
    throw new UploadError('That file does not look like a valid PDF.');
  }

  if (!fs.existsSync(UPLOAD_DIR)) fs.mkdirSync(UPLOAD_DIR, { recursive: true });

  // Random, server-controlled name — client input never touches the path.
  const safeName = `${Date.now()}-${randomBytes(8).toString('hex')}.pdf`;
  fs.writeFileSync(path.join(UPLOAD_DIR, safeName), buf);

  // Sanitized, capped display name for storage / UI.
  const display = (base.replace(/[^\w.\- ]+/g, '_').replace(/\s+/g, ' ').trim() || 'document.pdf').slice(0, 120);

  // Stable URL path, independent of the physical UPLOAD_DIR (served by
  // src/routes/uploads/[...file]).
  return { key: 'uploads/' + safeName, filename: display };
}
