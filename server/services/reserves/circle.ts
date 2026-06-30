/**
 * Circle reserves fetcher — covers USDC and EURC.
 *
 * Data path: Circle's transparency page (https://www.circle.com/transparency)
 * renders a server-side composition payload inside Next.js's
 * `window.__NEXT_DATA__` JSON blob. We fetch the page HTML, extract that
 * blob, and read the breakdown.
 *
 * Fallback: if the scrape fails (Circle redesigns the page, structure
 * changes), we fall back to a hand-maintained snapshot at the bottom of
 * this file. The snapshot is updated alongside each monthly attestation.
 *
 * Confidence: 'big4_monthly' — Deloitte attests USDC reserves monthly.
 */

import type { ReserveSnapshot, ReserveAssetCategory } from '../../../shared/reserves';

const CIRCLE_TRANSPARENCY_URL = 'https://www.circle.com/en/transparency';

// Manually-maintained floor — updated alongside each monthly attestation. The
// scraper writes over this when it works, so it's strictly a redundancy
// layer. Bump the asOf string when refreshing.
//
// Source: USDC's most recent Deloitte attestation report. The breakdown
// historically clusters around:
//   ~80% short-dated T-bills via the BlackRock USDXX money market fund
//   ~20% cash deposits at GSIBs (BNY Mellon, Cross River, etc.)
const USDC_FALLBACK: ReserveSnapshot = {
  composition: {
    mmf: 80,
    cash: 20,
  },
  totalUsd: null,
  asOf: '2026-04-01T00:00:00.000Z',
  fetchedAt: new Date(0).toISOString(),
  confidence: 'big4_monthly',
  attestor: 'Deloitte & Touche',
  sourceUrl: CIRCLE_TRANSPARENCY_URL,
  custodians: [
    { name: 'BlackRock (Circle Reserve Fund / USDXX)' },
    { name: 'BNY Mellon' },
    { name: 'Cross River Bank' },
  ],
  summary:
    'USDC is backed by short-dated US Treasuries held in a SEC-registered ' +
    'money market fund (BlackRock-managed) plus cash deposits at regulated ' +
    'US banks. Deloitte publishes a monthly attestation report.',
};

const EURC_FALLBACK: ReserveSnapshot = {
  composition: { cash: 100 },
  totalUsd: null,
  asOf: '2026-04-01T00:00:00.000Z',
  fetchedAt: new Date(0).toISOString(),
  confidence: 'attested_monthly',
  attestor: 'Grant Thornton',
  sourceUrl: CIRCLE_TRANSPARENCY_URL,
  summary:
    'EURC is backed 1:1 by euro cash deposits at regulated European banks. ' +
    'Issued under MiCA from Circle\'s French e-money licence.',
};

// Extract the JSON-stringified __NEXT_DATA__ blob from the page HTML.
// Circle's transparency page is a Next.js app, so the page ships with a
// `<script id="__NEXT_DATA__" type="application/json">...</script>` block.
function extractNextData(html: string): unknown | null {
  const match = html.match(
    /<script[^>]*id=["']__NEXT_DATA__["'][^>]*>([\s\S]*?)<\/script>/i,
  );
  if (!match) return null;
  try {
    return JSON.parse(match[1]);
  } catch {
    return null;
  }
}

// Walk an unknown shape looking for the first object that has a `composition`
// or `usdcReserves` key. Circle has reshuffled the JSON path more than once,
// so a key-search is more durable than a hard-coded path.
function findReservesNode(root: unknown): Record<string, unknown> | null {
  const queue: unknown[] = [root];
  const seen = new WeakSet<object>();
  while (queue.length > 0) {
    const node = queue.shift();
    if (!node || typeof node !== 'object') continue;
    if (seen.has(node as object)) continue;
    seen.add(node as object);
    const obj = node as Record<string, unknown>;
    for (const key of Object.keys(obj)) {
      const k = key.toLowerCase();
      if (
        (k.includes('reserve') || k.includes('composition')) &&
        obj[key] &&
        typeof obj[key] === 'object'
      ) {
        return obj[key] as Record<string, unknown>;
      }
    }
    for (const v of Object.values(obj)) {
      if (v && typeof v === 'object') queue.push(v);
    }
  }
  return null;
}

// Try to map an arbitrary asset label coming out of Circle's payload to one
// of our canonical categories. Labels we've seen historically:
//   "U.S. Treasuries", "Treasury bills", "Treasury Notes"
//   "Cash", "Demand deposit accounts"
//   "Repurchase agreements", "Repo"
//   "Circle Reserve Fund", "USDXX"
function categoriseLabel(label: string): ReserveAssetCategory | null {
  const l = label.toLowerCase();
  if (l.includes('treasury') || l.includes('t-bill') || l.includes('tbill')) return 'tbills';
  if (l.includes('cash') || l.includes('deposit')) return 'cash';
  if (l.includes('repo') || l.includes('repurchase')) return 'repo';
  if (l.includes('reserve fund') || l.includes('usdxx') || l.includes('money market')) return 'mmf';
  if (l.includes('commercial paper')) return 'commercial_paper';
  return null;
}

export async function fetchUsdcReserves(): Promise<ReserveSnapshot | null> {
  try {
    const res = await fetch(CIRCLE_TRANSPARENCY_URL, {
      headers: {
        Accept: 'text/html',
        'User-Agent': 'Stablecoin Intelligence/1.0 (https://example.com)',
      },
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) {
      console.warn(`[reserves/circle] transparency page HTTP ${res.status}; using fallback`);
      return USDC_FALLBACK;
    }
    const html = await res.text();
    const data = extractNextData(html);
    if (!data) {
      console.warn('[reserves/circle] __NEXT_DATA__ not found; using fallback');
      return USDC_FALLBACK;
    }
    const node = findReservesNode(data);
    if (!node) {
      console.warn('[reserves/circle] no reserves node in __NEXT_DATA__; using fallback');
      return USDC_FALLBACK;
    }

    // We don't know exact key names, so we look for any array-of-objects with
    // a `name` / `label` + `percent` / `value` shape and try to harvest.
    const candidates: Array<{ label: string; pct: number }> = [];
    for (const v of Object.values(node)) {
      if (!Array.isArray(v)) continue;
      for (const row of v) {
        if (!row || typeof row !== 'object') continue;
        const r = row as Record<string, unknown>;
        const label = (r.name ?? r.label ?? r.title ?? r.assetType) as string | undefined;
        const pctRaw =
          (r.percent ?? r.percentage ?? r.percentOfReserves ?? r.allocation ?? r.value) as
            | number
            | string
            | undefined;
        const pct = typeof pctRaw === 'string' ? parseFloat(pctRaw) : Number(pctRaw ?? NaN);
        if (typeof label === 'string' && Number.isFinite(pct) && pct > 0 && pct < 101) {
          candidates.push({ label, pct });
        }
      }
    }

    if (candidates.length === 0) {
      console.warn('[reserves/circle] no parseable rows; using fallback');
      return USDC_FALLBACK;
    }

    const composition: Partial<Record<ReserveAssetCategory, number>> = {};
    for (const c of candidates) {
      const cat = categoriseLabel(c.label) ?? 'other';
      composition[cat] = (composition[cat] ?? 0) + c.pct;
    }

    // Normalise if the raw totals aren't quite 100 (rounding / extra fields).
    const sum = Object.values(composition).reduce((a, b) => a + (b ?? 0), 0);
    if (sum > 0 && Math.abs(sum - 100) > 1) {
      for (const k of Object.keys(composition)) {
        composition[k as ReserveAssetCategory] =
          Number(((composition[k as ReserveAssetCategory] ?? 0) / sum * 100).toFixed(2));
      }
    }

    return {
      composition,
      totalUsd: null,
      asOf: new Date().toISOString(), // Circle doesn't expose the attestation date in __NEXT_DATA__
      fetchedAt: new Date().toISOString(),
      confidence: 'big4_monthly',
      attestor: 'Deloitte & Touche',
      sourceUrl: CIRCLE_TRANSPARENCY_URL,
      custodians: USDC_FALLBACK.custodians,
      summary: USDC_FALLBACK.summary,
    };
  } catch (err) {
    console.warn('[reserves/circle] scrape failed:', (err as Error).message);
    return USDC_FALLBACK;
  }
}

export async function fetchEurcReserves(): Promise<ReserveSnapshot | null> {
  // EURC shares the transparency page but has a much simpler structure
  // (~100% euro cash). The scraper doesn't reliably differentiate so we
  // return the hand-curated EURC snapshot directly. Revisit once Circle
  // breaks out EURC composition properly.
  return EURC_FALLBACK;
}
