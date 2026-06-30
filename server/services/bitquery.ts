/**
 * Bitquery GraphQL client. Used for the directory's "Top 10 Holders"
 * concentration column.
 *
 * Auth + endpoint: Bitquery's modern Streaming endpoint at
 * https://streaming.bitquery.io/graphql, OAuth Bearer token via
 * BITQUERY_API_KEY. Free tier allows ~10k queries / month; we limit to the
 * top ~50 coins by mcap and cache 24h to stay well under quota.
 *
 * Schema: Bitquery V2 uses the EVM root with `BalanceUpdates` aggregation
 * for token holder queries. The V1 `transfers` query was unreliable
 * (transfer sums >100% of supply) which is why the previous implementation
 * shipped disabled.
 */

const BITQUERY_ENDPOINT = 'https://streaming.bitquery.io/graphql';

export type TopHoldersInfo = {
  ticker: string;
  contract: string;
  network: string;
  top10Pct: number;          // 0-100, concentration ratio
  totalSupply: number;
};

export type TopCorridorInfo = {
  ticker: string;
  contract: string;
  network: string;
  destinationChain: string;
  volume7d: number;
};

function isEnabled(): boolean {
  return Boolean(process.env.BITQUERY_API_KEY);
}

// The top-holders query lives behind a separate env flag so a broken query
// can't accidentally fan out to all 50 top coins on every snapshot refresh.
// Flip BITQUERY_TOP_HOLDERS_ENABLED=true on the deploy after you've verified
// the schema returns expected shape for at least one ticker against your key.
function topHoldersEnabled(): boolean {
  return isEnabled() && process.env.BITQUERY_TOP_HOLDERS_ENABLED === 'true';
}

async function bitquery<T>(query: string, variables: Record<string, unknown>): Promise<T | null> {
  if (!isEnabled()) return null;
  try {
    const res = await fetch(BITQUERY_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${process.env.BITQUERY_API_KEY!}`,
      },
      body: JSON.stringify({ query, variables }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) {
      console.warn(`[bitquery] HTTP ${res.status} for query`);
      return null;
    }
    const json = await res.json();
    if (json.errors) {
      console.warn('[bitquery] GraphQL errors', JSON.stringify(json.errors).slice(0, 500));
      return null;
    }
    return json.data as T;
  } catch (err) {
    console.warn('[bitquery] request failed:', (err as Error).message);
    return null;
  }
}

// Bitquery V2 BalanceUpdates schema. Returns the top 10 addresses by net
// balance for the given ERC-20 / BEP-20 / token contract. The aggregation
// sums BalanceUpdate.Amount which can be negative (transfers out), so the
// resulting balance is the live holdings, not gross transfer volume.
//
// Supports the four major chains Bitquery covers: ethereum, bsc, matic.
// Tron uses a different root (TRX) and a different aggregation path; we
// skip Tron for now (returns null) and add it as a follow-up if useful.
const TOP_HOLDERS_QUERY = `
  query TopHolders($contract: String!) {
    EVM(dataset: archive, network: __NETWORK__) {
      BalanceUpdates(
        where: { Currency: { SmartContract: { is: $contract } } }
        orderBy: { descendingByField: "balance" }
        limit: { count: 10 }
      ) {
        Address: BalanceUpdate { Address }
        balance: sum(of: BalanceUpdate_Amount)
      }
    }
  }
`;

function buildTopHoldersQuery(network: 'ethereum' | 'bsc' | 'matic'): string {
  // Bitquery V2 EVM enum names. `eth` for Ethereum, `bsc` for BSC,
  // `matic` for Polygon. Verify against their docs as schemas evolve.
  const enumName = network === 'ethereum' ? 'eth' : network;
  return TOP_HOLDERS_QUERY.replace('__NETWORK__', enumName);
}

/**
 * Returns top 10 holders concentration for a single token contract.
 * Concentration = sum(top10 balances) / circulating supply * 100.
 *
 * Returns null when:
 *   - BITQUERY_API_KEY is unset
 *   - BITQUERY_TOP_HOLDERS_ENABLED is not 'true' (safety gate)
 *   - Bitquery returned errors or an unexpected shape
 *   - Network is not yet supported (Tron — TODO)
 */
export async function fetchTopHolders(args: {
  ticker: string;
  network: 'ethereum' | 'bsc' | 'matic' | 'tron';
  contract: string;
  totalSupply: number;
}): Promise<TopHoldersInfo | null> {
  if (!topHoldersEnabled() || !args.contract || args.totalSupply <= 0) return null;
  if (args.network === 'tron') return null; // Tron schema differs; TODO

  type Row = { Address: { Address: string }; balance: number };
  type Resp = { EVM: { BalanceUpdates: Row[] } };

  const data = await bitquery<Resp>(buildTopHoldersQuery(args.network), {
    contract: args.contract.toLowerCase(),
  });
  if (!data?.EVM?.BalanceUpdates) return null;

  const balances = data.EVM.BalanceUpdates
    .map((r) => Number(r.balance))
    .filter((n) => Number.isFinite(n) && n > 0);
  if (balances.length === 0) return null;

  const top10Sum = balances.reduce((a, b) => a + b, 0);
  const top10Pct = (top10Sum / args.totalSupply) * 100;
  // Sanity guard — if the result is wildly off (>110% or <0.001%) the query
  // returned something we can't trust, so don't surface a number.
  if (top10Pct > 110 || top10Pct < 0.001) {
    console.warn(`[bitquery] suspicious top10Pct for ${args.ticker}: ${top10Pct.toFixed(2)}% — discarding`);
    return null;
  }

  return {
    ticker: args.ticker,
    contract: args.contract,
    network: args.network,
    top10Pct: Math.min(100, top10Pct),
    totalSupply: args.totalSupply,
  };
}

/**
 * Returns top destination chain by transfer volume in the last 7 days.
 * Disabled until we wire a verified query — real corridor detection needs
 * paired wallet-region inference that Bitquery alone can't do. Kept here so
 * the router signature stays stable; will return null until rewired.
 */
export async function fetchTopCorridor(args: {
  ticker: string;
  network: 'ethereum' | 'bsc' | 'matic' | 'tron';
  contract: string;
}): Promise<TopCorridorInfo | null> {
  if (!isEnabled() || !args.contract) return null;
  return null;
}

export function bitqueryEnabled(): boolean {
  return isEnabled();
}
