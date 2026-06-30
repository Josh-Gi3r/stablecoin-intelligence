/**
 * Chainlink Proof-of-Reserve reader.
 *
 * Chainlink publishes on-chain feeds for several stablecoins where an
 * off-chain attestor (Armanino, Network Firm) pushes signed attestations
 * into an `AggregatorV3Interface` contract. Anyone can read the latest
 * answer for free via an Ethereum RPC call — no API key, no scraping.
 *
 * Used for TUSD. The contract returns the *total* circulating supply
 * backing in USD; we report it as 100% cash because the underlying
 * structure (T-bills + cash held at custodians) isn't broken out in
 * the on-chain feed. Composition detail can be layered on later via the
 * attestor's published reports.
 */

import type { ReserveSnapshot } from '../../../shared/reserves';
import { toIsoSafe } from '../safe-date';

// Public, keyless Ethereum RPC. publicnode is run by Allnodes and has high
// rate limits for low-volume reads like this (we call it once per coin per
// daily sync). Cloudflare-eth would work too.
const RPC_URL = process.env.ETHEREUM_RPC_URL ?? 'https://ethereum-rpc.publicnode.com';

// TUSD Proof-of-Reserve aggregator on Ethereum mainnet. Override via env if
// the address ever migrates (Chainlink has rotated PoR feeds in the past).
const TUSD_POR_ADDRESS = process.env.TUSD_POR_AGGREGATOR ?? '0x37bb19bdde76acb7c1eb30c3eeb6b5dc9b62226d';

// 4-byte selectors for AggregatorV3Interface methods.
//   latestRoundData() -> (uint80, int256, uint256, uint256, uint80)
//   decimals()        -> uint8
const SELECTOR_LATEST = '0xfeaf968c';
const SELECTOR_DECIMALS = '0x313ce567';

type JsonRpcResponse = {
  jsonrpc: '2.0';
  id: number;
  result?: string;
  error?: { code: number; message: string };
};

async function ethCall(to: string, data: string): Promise<string | null> {
  try {
    const res = await fetch(RPC_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'eth_call',
        params: [{ to, data }, 'latest'],
      }),
      signal: AbortSignal.timeout(8_000),
    });
    if (!res.ok) {
      console.warn(`[reserves/chainlink-por] RPC HTTP ${res.status}`);
      return null;
    }
    const json = (await res.json()) as JsonRpcResponse;
    if (json.error) {
      console.warn('[reserves/chainlink-por] RPC error:', json.error.message);
      return null;
    }
    return json.result ?? null;
  } catch (err) {
    console.warn('[reserves/chainlink-por] RPC fetch failed:', (err as Error).message);
    return null;
  }
}

// Decode the int256 answer (slot 1 of the latestRoundData tuple) and the
// updatedAt timestamp (slot 3). Each slot is 32 bytes / 64 hex chars,
// preceded by the 0x. We're dealing with positive supply amounts so a plain
// BigInt cast is safe — no two's-complement handling needed for our case.
function decodeLatestRoundData(hex: string): { answer: bigint; updatedAt: number } | null {
  if (!hex || !hex.startsWith('0x') || hex.length < 2 + 5 * 64) return null;
  const slot = (i: number) => '0x' + hex.slice(2 + i * 64, 2 + (i + 1) * 64);
  try {
    return {
      answer: BigInt(slot(1)),
      updatedAt: Number(BigInt(slot(3))),
    };
  } catch {
    return null;
  }
}

function decodeUint8(hex: string): number | null {
  if (!hex || !hex.startsWith('0x')) return null;
  try {
    return Number(BigInt(hex));
  } catch {
    return null;
  }
}

export async function fetchChainlinkPor(args: {
  ticker: string;
  aggregatorAddress: string;
  sourceUrl: string;
  attestor: string | null;
  summary?: string;
}): Promise<ReserveSnapshot | null> {
  const { aggregatorAddress } = args;
  if (!aggregatorAddress) return null;

  const [latestHex, decimalsHex] = await Promise.all([
    ethCall(aggregatorAddress, SELECTOR_LATEST),
    ethCall(aggregatorAddress, SELECTOR_DECIMALS),
  ]);
  if (!latestHex || !decimalsHex) return null;

  const round = decodeLatestRoundData(latestHex);
  const decimals = decodeUint8(decimalsHex);
  if (!round || decimals == null) return null;
  if (round.updatedAt <= 0) return null;

  // Chainlink feeds become stale when the attestor stops pushing. Treat
  // anything older than 30 days as no signal.
  const ageDays = (Date.now() / 1000 - round.updatedAt) / 86400;
  if (ageDays > 30) {
    console.warn(`[reserves/chainlink-por] ${args.ticker} feed is ${ageDays.toFixed(0)}d stale; discarding`);
    return null;
  }

  const totalUsd = Number(round.answer) / 10 ** decimals;
  if (!Number.isFinite(totalUsd) || totalUsd <= 0) return null;

  return {
    composition: { cash: 100 }, // No breakdown in the on-chain feed
    totalUsd: Math.round(totalUsd),
    asOf: toIsoSafe(round.updatedAt * 1000),
    fetchedAt: new Date().toISOString(),
    confidence: 'on_chain',
    attestor: args.attestor,
    sourceUrl: args.sourceUrl,
    summary: args.summary ?? 'Total reserve value verified on-chain via Chainlink Proof of Reserve.',
  };
}

export async function fetchTusdReserves(): Promise<ReserveSnapshot | null> {
  return fetchChainlinkPor({
    ticker: 'TUSD',
    aggregatorAddress: TUSD_POR_ADDRESS,
    sourceUrl: 'https://data.chain.link/feeds/ethereum/mainnet/tusd-por',
    attestor: 'The Network Firm (Chainlink PoR)',
    summary:
      'TUSD reserve total is read live from a Chainlink Proof-of-Reserve oracle. ' +
      'The attestor (The Network Firm) publishes signed updates of TUSD\'s off-chain bank holdings.',
  });
}
