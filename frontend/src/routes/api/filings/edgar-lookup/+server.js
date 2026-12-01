import { json } from '@sveltejs/kit';
import { getTickers } from '$lib/server/edgar';

// Optional EDGAR company lookup (scope §8). Lets the Company Name field also
// surface registrants that aren't on POE yet, auto-filling their 10-digit CIK
// from the SEC's public company_tickers.json (fetched + cached once in
// $lib/server/edgar, shared with the companies-list CIK enrichment).

export const GET = async ({ url, setHeaders }) => {
  setHeaders({ 'cache-control': 'no-store' });
  const q = (url.searchParams.get('q') || '').trim().toLowerCase();
  if (q.length < 1) return json([]);
  // Match on an alphanumeric-only basis so punctuation/spacing differences don't
  // block a hit: "coca-cola" must reach SEC's "COCA COLA CO", "o'reilly" → "OREILLY",
  // "bj's" → "BJS", etc. Rank exact normalized name first, then startsWith, then contains.
  const norm = (s) => (s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const qn = norm(q);
  if (!qn) return json([]);
  try {
    const all = await getTickers();
    const exact = [];
    const starts = [];
    const contains = [];
    for (const c of all) {
      const nn = norm(c.company_name);
      if (nn === qn) exact.push(c);
      else if (nn.startsWith(qn)) starts.push(c);
      else if (nn.includes(qn)) contains.push(c);
      if (exact.length + starts.length >= 12) break;
    }
    return json([...exact, ...starts, ...contains].slice(0, 8));
  } catch (err) {
    console.log('EDGAR LOOKUP ERROR:', err);
    // Fail soft — the form still works with POE-only companies.
    return json([]);
  }
};
