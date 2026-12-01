// Shared SEC EDGAR helpers: a cached copy of SEC's company_tickers.json plus a
// conservative name→CIK resolver. Used by the EDGAR typeahead AND to enrich the
// companies list so it shows real CIKs even before the user types a full name.
let CACHE = null;
let CACHE_TIME = 0;
let INDEX = null;
const TTL = 24 * 60 * 60 * 1000; // 24h

// Fuzzy key: drop a leading "the", map & → "and", strip non-alphanumerics.
const core = (s) => (s || '').toString().toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]/g, '').replace(/^the(?=.)/, '');

export async function getTickers() {
  if (CACHE && Date.now() - CACHE_TIME < TTL) return CACHE;
  const res = await fetch('https://www.sec.gov/files/company_tickers.json', {
    headers: { 'User-Agent': 'Proxy Open Exchange (proxyopenexchange.org)' },
  });
  if (!res.ok) throw new Error('SEC fetch failed: ' + res.status);
  const data = await res.json();
  CACHE = Object.values(data).map((e) => ({
    company_name: e.title,
    company_cik: String(e.cik_str).padStart(10, '0'),
    ticker: e.ticker,
  }));
  CACHE_TIME = Date.now();
  INDEX = null; // rebuilt lazily
  return CACHE;
}

// Strip a trailing corporate suffix so "AGCO Corporation" (agcocorporation) and
// SEC's "AGCO CORP" (agcocorp) both reduce to "agco". "co" is intentionally NOT
// stripped (would wreck cisco/costco/tesco); exact-core match already covers "… Co".
const SUFFIX = /(corporation|incorporated|companies|company|holdings|holding|group|corp|inc|plc|ltd|llc|lp)$/;
const strip = (c) => { let s = c; for (;;) { const m = s.match(SUFFIX); if (!m || s.length - m[0].length < 3) break; s = s.slice(0, -m[0].length); } return s; };

async function buildIndex() {
  const all = await getTickers();
  if (INDEX) return INDEX;
  const byCore = new Map();     // core → cik (first wins; share classes share a CIK)
  const byStripped = new Map(); // suffix-stripped core → cik, or null when ambiguous
  for (const e of all) {
    const c = core(e.company_name);
    if (!c) continue;
    if (!byCore.has(c)) byCore.set(c, e.company_cik);
    const s = strip(c);
    if (s.length >= 3) {
      if (!byStripped.has(s)) byStripped.set(s, e.company_cik);
      else if (byStripped.get(s) !== e.company_cik) byStripped.set(s, null); // different companies → ambiguous
    }
  }
  INDEX = { byCore, byStripped, sortedCores: Array.from(byCore.keys()).sort() };
  return INDEX;
}

// Resolve a company name to a CIK, but ONLY when the match is unambiguous — an
// exact core match, or a single SEC company whose core starts with the query's
// core (e.g. "Adobe" → "ADOBE INC."). Ambiguous or short names return null so we
// never stamp the wrong CIK onto a company.
export async function resolveCik(name) {
  const p = core(name);
  if (p.length < 3) return null;
  let idx;
  try { idx = await buildIndex(); } catch { return null; }
  const { byCore, byStripped, sortedCores } = idx;
  if (byCore.has(p)) return byCore.get(p);
  // suffix-insensitive exact match (AGCO Corporation ↔ AGCO CORP), unambiguous only
  const ps = strip(p);
  if (ps.length >= 3 && byStripped.has(ps)) {
    const v = byStripped.get(ps);
    if (v) return v;
  }
  // prefix: a single SEC company whose core starts with the query core (Adobe → ADOBE INC)
  let lo = 0, hi = sortedCores.length;
  while (lo < hi) { const mid = (lo + hi) >> 1; if (sortedCores[mid] < p) lo = mid + 1; else hi = mid; }
  const matches = [];
  for (let i = lo; i < sortedCores.length && sortedCores[i].startsWith(p); i++) {
    matches.push(sortedCores[i]);
    if (matches.length > 1) break; // ambiguous → give up
  }
  return matches.length === 1 ? byCore.get(matches[0]) : null;
}
