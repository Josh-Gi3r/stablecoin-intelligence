/**
 * Audit: find all live stablecoins that are "ghosts" —
 * no market cap, no volume, no contract address, or all three.
 * Outputs a CSV-style report for review.
 */
import { getDb } from '../db';
import { publicStablecoins } from '../../drizzle/schema';
import { eq, sql } from 'drizzle-orm';

async function main() {
  const db = getDb()!;

  const rows = await db
    .select({
      id: publicStablecoins.id,
      ticker: publicStablecoins.ticker,
      name: publicStablecoins.name,
      issuer: publicStablecoins.issuer,
      backingType: publicStablecoins.backingType,
      marketCap: publicStablecoins.marketCap,
      volume24h: publicStablecoins.volume24h,
      price: publicStablecoins.price,
      blockchains: publicStablecoins.blockchains,
      contractAddresses: publicStablecoins.contractAddresses,
      coingeckoId: publicStablecoins.coingeckoId,
      defillamaId: publicStablecoins.defillamaId,
      description: publicStablecoins.description,
    })
    .from(publicStablecoins)
    .where(eq(publicStablecoins.live, 1));

  const noMcap: typeof rows = [];
  const noVolume: typeof rows = [];
  const noContract: typeof rows = [];
  const allThree: typeof rows = [];
  const noMcapAndNoVolume: typeof rows = [];

  for (const row of rows) {
    const mcap = parseFloat(String(row.marketCap ?? '0')) || 0;
    const vol = parseFloat(String(row.volume24h ?? '0')) || 0;
    const price = parseFloat(String(row.price ?? '0')) || 0;

    let chains: string[] = [];
    try {
      if (typeof row.blockchains === 'string') {
        chains = JSON.parse(row.blockchains);
      } else if (Array.isArray(row.blockchains)) {
        chains = row.blockchains as string[];
      }
    } catch {}

    // Also check contractAddresses JSON
    let contracts: string[] = [];
    try {
      if (typeof row.contractAddresses === 'string' && row.contractAddresses.trim().startsWith('[')) {
        contracts = JSON.parse(row.contractAddresses);
      } else if (typeof row.contractAddresses === 'string' && row.contractAddresses.length > 10) {
        contracts = [row.contractAddresses]; // single address string
      }
    } catch {}
    const hasContract = chains.length > 0 || contracts.length > 0;
    const hasMcap = mcap > 0;
    const hasVol = vol > 0;
    const hasPrice = price > 0;

    if (!hasMcap) noMcap.push(row);
    if (!hasVol) noVolume.push(row);
    if (!hasContract) noContract.push(row);
    if (!hasMcap && !hasVol && !hasContract) allThree.push(row);
    if (!hasMcap && !hasVol) noMcapAndNoVolume.push(row);
  }

  console.log(`\n=== GHOST COIN AUDIT ===`);
  console.log(`Total live: ${rows.length}`);
  console.log(`No market cap: ${noMcap.length}`);
  console.log(`No 24h volume: ${noVolume.length}`);
  console.log(`No contract/chain: ${noContract.length}`);
  console.log(`No mcap + no volume: ${noMcapAndNoVolume.length}`);
  console.log(`All three missing: ${allThree.length}`);

  console.log(`\n=== ALL THREE MISSING (mcap=0, vol=0, no chain) ===`);
  console.log(`ticker | name | issuer | backing | cgId | about_snippet`);
  for (const r of allThree.sort((a, b) => (a.ticker ?? '').localeCompare(b.ticker ?? ''))) {
    const about = (r.description ?? '').slice(0, 80).replace(/\n/g, ' ');
    console.log(`${r.ticker} | ${r.name} | ${r.issuer ?? '-'} | ${r.backingType ?? '-'} | cg:${r.coingeckoId ?? '-'} | ${about}`);
  }

  console.log(`\n=== NO MCAP + NO VOLUME (but may have chain) ===`);
  const noMcapVolWithChain = noMcapAndNoVolume.filter(r => {
    let chains: string[] = [];
    try {
      if (typeof r.blockchains === 'string') chains = JSON.parse(r.blockchains);
      else if (Array.isArray(r.blockchains)) chains = r.blockchains as string[];
    } catch {}
    return chains.length > 0;
  });
  console.log(`(has chain but still no mcap/vol): ${noMcapVolWithChain.length}`);
  for (const r of noMcapVolWithChain.sort((a, b) => (a.ticker ?? '').localeCompare(b.ticker ?? ''))) {
    let chains: string[] = [];
    try {
      if (typeof r.blockchains === 'string') chains = JSON.parse(r.blockchains);
      else if (Array.isArray(r.blockchains)) chains = r.blockchains as string[];
    } catch {}
    const about = (r.description ?? '').slice(0, 80).replace(/\n/g, ' ');
    console.log(`${r.ticker} | ${r.name} | ${r.issuer ?? '-'} | chains:${chains.join(',')} | cg:${r.coingeckoId ?? '-'} | ${about}`);
  }

  process.exit(0);
}

main().catch(e => { console.error(e); process.exit(1); });
