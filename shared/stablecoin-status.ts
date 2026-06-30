/**
 * Stablecoin status taxonomy.
 *
 * Replaces the binary "dormant vs not" hide gate with an explicit set of
 * labels so the directory can show EVERY coin and let the user judge.
 *
 * Pure function: derived from existing signals (mcap, volume, age, ticker,
 * issuer, name). No DB access, no I/O. Stays in /shared so the read layer
 * and any future client-side recompute can use the same logic.
 *
 * Precedence (first match wins, from most specific to least):
 *   1. deprecated  — manual override list (issuer wound down / chain dropped)
 *   2. rwa-otc     — institutional / RWA issuers that legitimately have no
 *                    DEX volume (BUIDL, OUSG, JTRSY, EUTBL, M, etc.)
 *   3. new-launch  — first seen <14 days ago, no judgement yet
 *   4. dormant     — current isDormant() rule: mcap ≥ $1M, vol < $10K, 30d+
 *   5. low-volume  — mcap real but vol < $10K (newer than 30d, not dormant yet)
 *   6. low-cap     — mcap < $100K (under classifier floor, kept for visibility)
 *   7. active      — default
 *
 * The status replaces the boolean `dormant` flag on the API response. UI
 * uses it for badges, filter chips, and the default sort key.
 */

import { isDormant, DORMANCY_VOLUME_FLOOR_USD } from './stablecoin-dormancy';

export type StablecoinStatus =
  | 'active'
  | 'low-volume'
  | 'dormant'
  | 'low-cap'
  | 'new-launch'
  | 'rwa-otc'
  | 'institutional'
  | 'deprecated';

// Regulated stablecoins that exist (live or imminent) but have NO public
// on-chain market data — either the contract isn't publicly disclosed
// (ANZ A$DC, DDSC), the token is walled-garden / platform-restricted
// (Dakota DKUSD), or it's launched institutionally ahead of public listing
// (Fiserv FIUSD). CoinGecko/DeFiLlama structurally can't list these (no
// public address / no secondary market), so Stablecoin Intelligence tracks them as curated
// editorial coverage — the metadata (issuer, regulator, jurisdiction) IS
// the value, not a price. They carry NO price/mcap (never fabricate one).
//
// Distinct from rwa-otc: RWA coins (OUSG, BUIDL) have a public address +
// real mcap, just no DEX volume. Institutional coins have neither a public
// address nor market data — only verified existence + regulatory standing.
//
// Keyed by uppercase ticker.
export const INSTITUTIONAL_TICKERS: ReadonlySet<string> = new Set([
  'DDSC',   // Dirham Digital Stable Coin — IHC + Sirius + FAB, CBUAE-approved, ADI Chain
  'DKUSD',  // Dakota USD — Bridge open-issuance, walled-garden (no public token)
  'FIUSD',  // Fiserv USD — Paxos/Fiserv, NYDFS trust, Solana (mainnet pending public listing)
  'A$DC',   // Australian Digital Currency — ANZ Bank, Ethereum (contract never publicly disclosed)
  'TNEUR',  // Trillion Network EUR — MAS-aligned, Ethereum (mainnet deployed, address not yet published)
]);

// Coins where zero DEX/CEX volume is expected because the asset trades
// off-chain or only via authorised participants. Tagged so a sane user
// reads "OTC-only" not "broken". Keyed by uppercase ticker.
//
// Curation rule: include if (a) issued by a regulated TradFi / RWA platform
// AND (b) the visible 24h volume is consistently below the dormancy floor
// because primary market is direct issuance/redemption, not secondary
// trading. Do NOT add a coin just because it has low volume this week.
export const RWA_OTC_TICKERS: ReadonlySet<string> = new Set([
  'BUIDL',     // BlackRock USD Institutional Digital Liquidity Fund
  'OUSG',      // Ondo Short-Term US Govt Treasuries
  'JTRSY',     // Janus Henderson Anemoy Treasury
  'EUTBL',     // Spiko EU T-Bills MMF
  'USTBL',     // Spiko US T-Bills MMF
  'TBILL',     // OpenEden TBILL
  'M',         // M by M0 (institutional)
  'RWAUSDI',   // Riverpoint RWA USD Institutional
  'GTUSDCP',   // Gauntlet USDC PRIME V2
  'YOUSD',     // Yield Optimizer USD
  'FOBXX',     // Franklin Templeton on-chain treasury
  'BENJI',     // Franklin Templeton (alt ticker)
  'USDY',      // Ondo US Dollar Yield
  'WTGXX',     // WisdomTree Govt Money Mkt
  'STBT',      // Matrixport Short-Term Treasury
  'SBTB',      // Superstate Short Duration US Govt Securities
  'USTB',      // Superstate Short Duration US Govt Securities (alt)
  'USDF',      // Fluid USD
  'FLEXUSD',   // FlexUSD
  'MOVEUSD',   // MoveUSD
  'VUSDT',     // Venus USDT (wrapped lending position, not free-floating)
]);

// Hard-deprecation list. Use when an issuer has officially wound down or
// a chain deployment has been permanently retired. Tagged before any
// other rule so the badge stays visible even if mcap/vol numbers look
// fine for a few weeks during the wind-down.
export const DEPRECATED_TICKERS: ReadonlySet<string> = new Set([
  // ── Mainstream wind-downs ──────────────────────────────────────────────
  'BUSD',      // Paxos stopped minting Feb 2024; balances winding down
  'UST',       // Terra collapse, May 2022
  'USTC',      // Terra Classic remnants
  'NUSD',      // Synthetix sUSD precursor — deprecated by sUSD
  'USDH',      // Hubble Protocol USDH — discontinued
  'TRIBE',     // not a stable, but tagged in some lists; explicit kill

  // ── Failed / collapsed algorithmic stables (2020-2022 era) ─────────────
  'BAC',       // Basis Cash — depegged late 2020
  'CASH',      // Cashio (Solana) — exploited March 2022
  'IRON',      // IRON Finance — June 2021 bank run
  'MAI',       // QiDao MAI — chronic depeg across all chains
  'MIMATIC',   // alias of MAI
  'FEI',       // Fei Protocol — TribeDAO dissolved 2022
  'FLEXUSD',   // CoinFlex flexUSD — exchange collapsed 2022
  'USN',       // Near USN — depegged and halted
  'NXUSD',     // NUXA Finance — abandoned
  'MIC',       // Mithril Cash — dead 2021
  'BAOUSD',    // Bao Finance — abandoned
  'MEAD',      // Mead Protocol (Solana algo) — dead
  'BDO',       // bDollar (BSC) — dead 2021
  'ROME',      // Rome Finance — dead
  'VST',       // Vesta Finance — wound down 2024
  'DUSD',      // DefiChain DUSD — hard depegged, never recovered

  // ── Legacy / chain-dead native stables ─────────────────────────────────
  'JUSD',      // JUST USD (Tron) — issuer marks "Retired"
  'USDJ',      // Same token, alternate ticker
  'BITUSD',    // BitShares USD — chain abandoned
  'SBD',       // Steem Backed Dollars — chain abandoned
  'SAI',       // Single-collateral DAI — replaced by multi-collateral DAI in 2019
  'HUSD',      // Huobi USD — depegged 2022, basically dead

  // ── Bridged variants of deprecated parents ─────────────────────────────
  'EBUSD',     // bridged BUSD — parent deprecated
  'BBUSD',     // bridged BUSD variant
  'HBUSDT',    // Heco wrapped BUSDT variant

  // ── Defunct issuers — coin still on-chain but no live redemption ────────
  'NGNT',      // Both Cowrie (Stellar) + Token Mint (ERC-20) versions defunct;
               // CBN ban 2021 killed Cowrie, Buycoins Pro shutdown Jan 2024
               // killed Token Mint. Successor is cNGN (already covered).
  'NZDS',      // Techemynt NZDS — not licensed, last audit 2021, not actively
               // traded. Defensive: not in seed today, badge it if CG sync pulls it.
  'EEUR',      // ARYZE eEUR — ~453 days since last trade, zero circulating supply.
]);

// New launch window — first seen this many days ago counts as "fresh"
// and gets the badge instead of being judged as low-volume / dormant.
export const NEW_LAUNCH_DAYS = 14;

// "New launch" is meant for genuinely new coins, not coins we just
// discovered late. A coin with substantial market cap can't really be
// new from the network's perspective even if our row is — so cap the
// badge at this mcap floor.
export const NEW_LAUNCH_MAX_MCAP_USD = 50_000_000;

// Classifier mcap floor (mirrors classifier.ts MIN_MARKET_CAP_USD).
// Anything below is tagged `low-cap` instead of being rejected at insert.
export const LOW_CAP_MCAP_USD = 100_000;

const DAY_MS = 24 * 60 * 60 * 1000;

export interface StatusInput {
  ticker: string;
  marketCap: number | null | undefined;
  volume24h: number | null | undefined;
  lastVolumeAt: Date | string | null | undefined;
  createdAt: Date | string | null | undefined;
  now?: number;
}

export function deriveStatus(input: StatusInput): StablecoinStatus {
  const tickerUpper = (input.ticker || '').toUpperCase().trim();
  const mcap = Number(input.marketCap) || 0;
  const vol = Number(input.volume24h) || 0;
  const now = input.now ?? Date.now();

  if (DEPRECATED_TICKERS.has(tickerUpper)) return 'deprecated';
  if (INSTITUTIONAL_TICKERS.has(tickerUpper)) return 'institutional';
  if (RWA_OTC_TICKERS.has(tickerUpper)) return 'rwa-otc';

  // New-launch grace window — first 14 days, no judgement on volume.
  // Skip if mcap is already large (we just discovered the coin late;
  // the network has known about it for a while).
  if (input.createdAt && mcap < NEW_LAUNCH_MAX_MCAP_USD) {
    const created = new Date(input.createdAt).getTime();
    if (Number.isFinite(created) && now - created < NEW_LAUNCH_DAYS * DAY_MS) {
      return 'new-launch';
    }
  }

  if (
    isDormant({
      marketCap: input.marketCap,
      volume24h: input.volume24h,
      lastVolumeAt: input.lastVolumeAt,
      createdAt: input.createdAt,
      now,
    })
  ) {
    return 'dormant';
  }

  if (mcap < LOW_CAP_MCAP_USD) return 'low-cap';
  if (vol < DORMANCY_VOLUME_FLOOR_USD) return 'low-volume';
  return 'active';
}

// Sort priority — lower number = shown first. Drives the default ordering
// when the UI doesn't override with an explicit sort. Ties broken by mcap
// desc upstream.
export const STATUS_SORT_RANK: Record<StablecoinStatus, number> = {
  active:         0,
  'rwa-otc':      1,
  institutional:  2,
  'new-launch':   3,
  'low-volume':   4,
  dormant:        5,
  'low-cap':      6,
  deprecated:     7,
};
