/**
 * Tether reserves fetcher — covers USDT.
 *
 * Data path: Tether publishes a quarterly Consolidated Reserves Report (CRR)
 * as a PDF, plus an interactive transparency page at
 * https://tether.to/en/transparency that renders a per-asset composition
 * chart. The HTML page exposes the breakdown numbers inline (they're not
 * fetched dynamically) so we scrape the page's static markup.
 *
 * Fallback: hand-maintained snapshot at the bottom of this file, updated
 * after each quarterly CRR.
 *
 * Confidence: 'attested_quarterly' — BDO Italia attests USDT reserves
 * quarterly. Not a Big-4 firm; we flag this in the confidence tier so
 * users can weight it appropriately against USDC's monthly Deloitte
 * attestations.
 */

import type { ReserveSnapshot, ReserveAssetCategory } from '../../../shared/reserves';

const TETHER_TRANSPARENCY_URL = 'https://tether.to/en/transparency';

// Snapshot from Tether's most recent Consolidated Reserves Report. Updated
// each quarter alongside the new CRR publication. Headline numbers historically:
//   ~80%  US Treasury bills (direct + via repos / money market funds)
//   ~5%   Secured loans
//   ~5%   Bitcoin
//   ~4%   Gold
//   ~3%   Cash & bank deposits
//   ~3%   Other investments (corporate bonds, etc.)
const USDT_FALLBACK: ReserveSnapshot = {
  composition: {
    tbills: 80,
    secured_loans: 5,
    bitcoin: 5,
    gold: 4,
    cash: 3,
    other: 3,
  },
  totalUsd: null,
  asOf: '2026-04-01T00:00:00.000Z',
  fetchedAt: new Date(0).toISOString(),
  confidence: 'attested_quarterly',
  attestor: 'BDO Italia',
  sourceUrl: TETHER_TRANSPARENCY_URL,
  custodians: [
    { name: 'Cantor Fitzgerald (T-bill custody)' },
    { name: 'Britannia Bank & Trust' },
  ],
  summary:
    'USDT reserves are reported quarterly by BDO Italia. The bulk is US ' +
    'Treasury bills, with smaller allocations to Bitcoin, gold, secured ' +
    'loans, and cash. Composition is not verifiable on-chain.',
};

// Tether's transparency page renders the composition as HTML text. We scrape
// the most-frequent patterns and try to normalise them. If the page changes
// structure, we drop back to USDT_FALLBACK.
function parseTetherHtml(html: string): Partial<Record<ReserveAssetCategory, number>> | null {
  // Each composition row historically renders as something like:
  //   <div class="...">U.S. Treasury Bills</div><div class="...">79.94%</div>
  // We match label + percent pairs without depending on the class names,
  // which Tether changes frequently.
  const pairs: Array<{ label: string; pct: number }> = [];
  const regex = /([A-Za-z][A-Za-z .&/-]{2,60})[\s\S]{0,200}?(\d{1,2}(?:\.\d{1,4})?)\s*%/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(html)) !== null) {
    const label = match[1].trim();
    const pct = parseFloat(match[2]);
    if (!Number.isFinite(pct) || pct <= 0 || pct > 100) continue;
    // De-dupe — Tether often repeats the same row in a mobile / desktop variant.
    if (pairs.some(p => p.label.toLowerCase() === label.toLowerCase())) continue;
    pairs.push({ label, pct });
    if (pairs.length > 30) break;
  }
  if (pairs.length < 3) return null;

  // Map raw labels to canonical categories. Anything we don't recognise lands
  // in 'other'.
  const composition: Partial<Record<ReserveAssetCategory, number>> = {};
  for (const { label, pct } of pairs) {
    const l = label.toLowerCase();
    let cat: ReserveAssetCategory = 'other';
    if (l.includes('treasury') || l.includes('t-bill') || l.includes('t bill')) cat = 'tbills';
    else if (l.includes('cash') || l.includes('deposit') || l.includes('bank')) cat = 'cash';
    else if (l.includes('repo') || l.includes('repurchase')) cat = 'repo';
    else if (l.includes('money market') || l.includes('mmf')) cat = 'mmf';
    else if (l.includes('commercial paper')) cat = 'commercial_paper';
    else if (l.includes('bitcoin') || l === 'btc') cat = 'bitcoin';
    else if (l.includes('gold')) cat = 'gold';
    else if (l.includes('loan')) cat = 'secured_loans';
    else if (l.includes('corporate bond') || l.includes('precious')) cat = 'other';
    else continue; // Skip totally unmappable labels — they're usually nav text
    composition[cat] = (composition[cat] ?? 0) + pct;
  }

  // Need at least two real buckets for the bar to be meaningful.
  if (Object.keys(composition).length < 2) return null;

  // Normalise to 100% (Tether's published numbers usually sum to 100.00 with
  // rounding; minor adjustment here covers a couple of tenths).
  const sum = Object.values(composition).reduce((a, b) => a + (b ?? 0), 0);
  if (sum <= 0) return null;
  if (Math.abs(sum - 100) > 0.5) {
    for (const k of Object.keys(composition)) {
      composition[k as ReserveAssetCategory] =
        Number(((composition[k as ReserveAssetCategory] ?? 0) / sum * 100).toFixed(2));
    }
  }
  return composition;
}

export async function fetchUsdtReserves(): Promise<ReserveSnapshot | null> {
  try {
    const res = await fetch(TETHER_TRANSPARENCY_URL, {
      headers: {
        Accept: 'text/html',
        'User-Agent': 'Stablecoin Intelligence/1.0 (https://example.com)',
      },
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) {
      console.warn(`[reserves/tether] HTTP ${res.status}; using fallback`);
      return USDT_FALLBACK;
    }
    const html = await res.text();
    const composition = parseTetherHtml(html);
    if (!composition) {
      console.warn('[reserves/tether] could not parse composition; using fallback');
      return USDT_FALLBACK;
    }

    return {
      composition,
      totalUsd: null,
      asOf: new Date().toISOString(),
      fetchedAt: new Date().toISOString(),
      confidence: 'attested_quarterly',
      attestor: 'BDO Italia',
      sourceUrl: TETHER_TRANSPARENCY_URL,
      custodians: USDT_FALLBACK.custodians,
      summary: USDT_FALLBACK.summary,
    };
  } catch (err) {
    console.warn('[reserves/tether] fetch failed:', (err as Error).message);
    return USDT_FALLBACK;
  }
}
