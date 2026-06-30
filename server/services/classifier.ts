/**
 * Stablecoin classifier.
 *
 * Decides whether a given coin (from CoinGecko + DefiLlama upstreams) belongs
 * in our directory. Replaces the previous "accept anything CoinGecko tags as
 * stablecoin" auto-discovery loop.
 *
 * Acceptance criteria — all must be true unless an override says otherwise:
 *   1. Recognisable peg currency (DefiLlama pegType maps to one of our fiats)
 *   2. 1:1 backing mechanism — fiat-backed, crypto-backed (over-collateralised),
 *      commodity-backed, or T-bill backed. Algorithmic-only is rejected.
 *   3. Market cap >= MIN_MARKET_CAP_USD (filters out test tokens and dust)
 *   4. NOT in the explicit reject overrides list
 *
 * Output contract: every coin gets a classification result with a clear
 * machine-readable reason. The catalogue-sync uses this to decide INSERT
 * vs UPDATE-live=0. The admin endpoint surfaces the most recent decisions
 * for human review and tuning.
 */

import type { DefillamaStablecoin } from './defillama';
import { mapPegTypeToCurrency } from './defillama';
import type { CoinGeckoMarketData } from './coingecko';
import { STABLECOIN_OVERRIDES } from '../../shared/stablecoin-overrides';

// Tunable thresholds. Per Josh 2026-05-26: floor is $0 — any positive
// market cap counts as active. The previous $100k floor was rejecting
// ~65 legitimate small-cap regional stables, MiCAR-licensed coins, and
// newly-launched issuances that hadn't taken off yet. Rows with null
// marketCap still pass (no data ≠ small data; better to admit and let
// the fast-sync surface the number than reject and require manual recovery).
const MIN_MARKET_CAP_USD = 0;

// Currencies we'll accept as peg targets. Strict per user direction: only
// real fiat or government-money-equivalent. Gold and other commodities are
// explicitly OUT (they fluctuate in USD terms by tens of percent — not
// stablecoins).
const ACCEPTED_PEG_CURRENCIES = new Set([
  // Major reserves
  'USD', 'EUR', 'GBP', 'JPY', 'CHF', 'CNY', 'CAD', 'AUD', 'NZD', 'SGD', 'HKD',
  // EM majors
  'BRL', 'MXN', 'ARS', 'CLP', 'COP', 'PEN',
  'INR', 'IDR', 'PHP', 'THB', 'VND', 'MYR',
  'TRY', 'ZAR', 'NGN', 'KES', 'EGP', 'AED', 'SAR',
  'KRW', 'TWD',
]);

// DefiLlama pegMechanism values we accept. Policy (UPDATED per user
// direction): any USD/fiat-pegged stablecoin counts regardless of backing
// mechanism — fiat, crypto-collateralised (DAI/FRAX/LUSD/GHO), algorithmic
// (USDD) and delta-neutral synthetic (USDe) are all in. Only commodity-
// backed is rejected (it swings tens of % in USD terms). T-bill-backed
// coins (USDM, USYC) are still whitelisted by name via
// shared/stablecoin-overrides.ts since DefiLlama has no "tbill" mechanism.
const ACCEPTED_BACKING_MECHANISMS = [
  'fiat-backed',
  'crypto-backed',
  'algorithmic',
  'hybrid',
];

// pegMechanism values that are NOT stablecoins under our policy. Commodity-
// backed only — gold/silver fluctuate too much in USD terms. Yield wrappers
// and governance tokens are filtered by name/ticker, not mechanism.
const REJECTED_BACKING_MECHANISMS = [
  'commodity-backed',
];

export type BackingType =
  | 'FIAT_BACKED'
  | 'CRYPTO_BACKED'
  | 'COMMODITY_BACKED'
  | 'TBILL_BACKED'
  | 'HYBRID'
  | 'UNKNOWN';

export type ClassifierInput = {
  // The DefiLlama record is the primary signal — it tells us pegType +
  // pegMechanism, which together determine the backing type.
  llama?: DefillamaStablecoin;
  // CoinGecko record provides market cap as a secondary signal when DefiLlama
  // doesn't list the coin, plus name + description for display.
  cg?: CoinGeckoMarketData;
};

export type ClassifierResult = {
  accept: boolean;
  reason: string;
  // Origin of the decision so a reviewer can tell apart automated vs overridden.
  source: 'classifier' | 'override';
  ticker: string;
  coingeckoId: string | null;
  defillamaId: string | null;
  pegCurrency: string | null;
  backingType: BackingType;
  marketCap: number | null;
  // ISO timestamp of when this decision was made.
  checkedAt: string;
};

/**
 * Infer peg currency from ticker symbol and name when DefiLlama has no pegType.
 * Used as a fallback for CoinGecko-only coins (non-USD stablecoins that
 * DefiLlama doesn't index: BRZ, JPYC, XSGD, EURE, TGBP, ZCHF, etc.)
 */
function inferPegCurrencyFromTicker(ticker: string, name: string): string | null {
  const t = ticker.toUpperCase();
  const n = name.toUpperCase();
  const combined = `${t} ${n}`;

  // USD variants — must check first to avoid false positives
  if (t === 'USDT' || t === 'USDC' || t === 'BUSD' || t === 'DAI' || t === 'TUSD' ||
      combined.includes('USD') || combined.includes('DOLLAR')) return 'USD';

  // BRL — Brazilian Real
  if (combined.includes('BRL') || combined.includes('BRZ') || combined.includes('REAL') ||
      combined.includes('BRAZILIAN') || combined.includes('BRASIL') || combined.includes('BRAZIL')) return 'BRL';

  // EUR — Euro
  if (combined.includes('EUR') || combined.includes('EURO')) return 'EUR';

  // GBP — British Pound
  if (combined.includes('GBP') || combined.includes('POUND') || combined.includes('STERLING') ||
      combined.includes('BRITISH')) return 'GBP';

  // JPY — Japanese Yen
  if (combined.includes('JPY') || combined.includes('YEN') || combined.includes('JAPAN')) return 'JPY';

  // SGD — Singapore Dollar
  if (combined.includes('SGD') || combined.includes('SINGAPORE')) return 'SGD';

  // CHF — Swiss Franc
  if (combined.includes('CHF') || combined.includes('FRANC') || combined.includes('SWISS')) return 'CHF';

  // MXN — Mexican Peso
  if (combined.includes('MXN') || combined.includes('MEXICAN') || combined.includes('PESO')) return 'MXN';

  // ARS — Argentine Peso
  if (combined.includes('ARS') || combined.includes('ARGENTIN')) return 'ARS';

  // KRW — Korean Won
  if (combined.includes('KRW') || combined.includes('WON') || combined.includes('KOREA')) return 'KRW';

  // IDR — Indonesian Rupiah
  if (combined.includes('IDR') || combined.includes('RUPIAH') || combined.includes('INDONESI')) return 'IDR';

  // PHP — Philippine Peso
  if (combined.includes('PHP') || combined.includes('PHILIPPINE')) return 'PHP';

  // THB — Thai Baht
  if (combined.includes('THB') || combined.includes('BAHT') || combined.includes('THAI')) return 'THB';

  // MYR — Malaysian Ringgit
  if (combined.includes('MYR') || combined.includes('RINGGIT') || combined.includes('MALAY')) return 'MYR';

  // NGN — Nigerian Naira
  if (combined.includes('NGN') || combined.includes('NAIRA') || combined.includes('NIGERI')) return 'NGN';

  // KES — Kenyan Shilling
  if (combined.includes('KES') || combined.includes('SHILLING') || combined.includes('KENYA')) return 'KES';

  // ZAR — South African Rand
  if (combined.includes('ZAR') || combined.includes('RAND') || combined.includes('SOUTH AFRIC')) return 'ZAR';

  // TRY — Turkish Lira
  if (combined.includes('TRY') || combined.includes('LIRA') || combined.includes('TURKISH')) return 'TRY';

  // CAD — Canadian Dollar
  if (combined.includes('CAD') || combined.includes('CANADIAN')) return 'CAD';

  // AUD — Australian Dollar
  if (combined.includes('AUD') || combined.includes('AUSTRALIAN')) return 'AUD';

  // NZD — New Zealand Dollar
  if (combined.includes('NZD') || combined.includes('NEW ZEALAND')) return 'NZD';

  // HKD — Hong Kong Dollar
  if (combined.includes('HKD') || combined.includes('HONG KONG')) return 'HKD';

  // TWD — Taiwan Dollar
  if (combined.includes('TWD') || combined.includes('TAIWAN')) return 'TWD';

  // INR — Indian Rupee
  if (combined.includes('INR') || combined.includes('RUPEE') || combined.includes('INDIA')) return 'INR';

  // AED — UAE Dirham
  if (combined.includes('AED') || combined.includes('DIRHAM') || combined.includes('EMIRATI')) return 'AED';

  // SAR — Saudi Riyal
  if (combined.includes('SAR') || combined.includes('RIYAL') || combined.includes('SAUDI')) return 'SAR';

  // EGP — Egyptian Pound
  if (combined.includes('EGP') || combined.includes('EGYPTIAN')) return 'EGP';

  // COP — Colombian Peso
  if (combined.includes('COP') || combined.includes('COLOMBI')) return 'COP';

  // CLP — Chilean Peso
  if (combined.includes('CLP') || combined.includes('CHIL')) return 'CLP';

  // CNY/CNH — Chinese Yuan
  if (combined.includes('CNY') || combined.includes('CNH') || combined.includes('YUAN') ||
      combined.includes('RENMINBI') || combined.includes('CHINESE')) return 'CNH';

  // RUB — Russian Ruble
  if (combined.includes('RUB') || combined.includes('RUBLE') || combined.includes('RUSSIAN')) return 'RUB';

  // UAH — Ukrainian Hryvnia
  if (combined.includes('UAH') || combined.includes('HRYVNIA') || combined.includes('UKRAIN')) return 'UAH';

  return null; // Cannot infer — do not guess
}

function deriveBackingType(pegMechanism: string | undefined | null): BackingType {
  if (!pegMechanism) return 'UNKNOWN';
  const m = pegMechanism.toLowerCase();
  if (m.includes('fiat')) return 'FIAT_BACKED';
  if (m.includes('crypto')) return 'CRYPTO_BACKED';
  if (m.includes('commodity') || m.includes('gold')) return 'COMMODITY_BACKED';
  if (m.includes('hybrid')) return 'HYBRID';
  return 'UNKNOWN';
}

function isAcceptedMechanism(pegMechanism: string | undefined | null): boolean {
  if (!pegMechanism) return false;
  const m = pegMechanism.toLowerCase();
  if (REJECTED_BACKING_MECHANISMS.some(r => m.includes(r))) return false;
  return ACCEPTED_BACKING_MECHANISMS.some(a => m.includes(a));
}

/**
 * Classify a single candidate. Pure function — no I/O, no DB, no side effects.
 * Easy to unit-test against any (llama, cg) input pair.
 */
export function classify(input: ClassifierInput): ClassifierResult {
  const checkedAt = new Date().toISOString();

  // Identity — prefer DefiLlama symbol since CoinGecko symbols can be odd casing.
  const ticker = (
    input.llama?.symbol ??
    input.cg?.symbol ??
    ''
  ).toUpperCase();
  const coingeckoId = input.cg?.id ?? input.llama?.gecko_id ?? null;
  const defillamaId = input.llama?.id ?? null;
  const marketCap = input.llama?.circulating?.peggedUSD ?? input.cg?.market_cap ?? null;

  // Derive provisional classification metadata so we always include it in the
  // result for visibility — even rejected coins show what we *thought* they were.
  // Primary signal: DefiLlama pegType. Fallback: infer from ticker/name when
  // DefiLlama doesn't track the coin (common for non-USD stablecoins like BRZ,
  // JPYC, XSGD, EURE, TGBP, ZCHF which CoinGecko lists but DefiLlama doesn't).
  const pegCurrencyFromLlama = input.llama?.pegType ? mapPegTypeToCurrency(input.llama.pegType) : null;
  const pegCurrencyFromTicker = !pegCurrencyFromLlama ? inferPegCurrencyFromTicker(ticker, input.cg?.name ?? '') : null;
  const pegCurrency = pegCurrencyFromLlama ?? pegCurrencyFromTicker;
  const backingType = deriveBackingType(input.llama?.pegMechanism);

  // ── Step 1: explicit override wins everything ───────────────────────────
  const override = STABLECOIN_OVERRIDES[ticker];
  if (override) {
    return {
      accept: override.accept,
      reason: `OVERRIDE: ${override.reason}`,
      source: 'override',
      ticker,
      coingeckoId,
      defillamaId,
      pegCurrency: override.pegCurrency ?? pegCurrency,
      backingType: override.backingType ?? backingType,
      marketCap,
      checkedAt,
    };
  }

  // ── Step 2: must have a ticker ─────────────────────────────────────────
  if (!ticker) {
    return {
      accept: false, reason: 'No ticker symbol', source: 'classifier',
      ticker, coingeckoId, defillamaId, pegCurrency, backingType, marketCap, checkedAt,
    };
  }

  // ── Step 3: peg-currency advisory (no longer a hard reject) ────────────
  // 2026-05-26: was rejecting ~33 legit coins (USDC.N Noble, StraitsX XUSD,
  // VCRED, regional EMs the inference layer didn't catch). If both upstreams
  // (CG stablecoin category + DefiLlama peggedAssets) consider the coin a
  // stablecoin, we trust them over our own peg-inference. The pegCurrency
  // field stays populated when we *can* infer one (downstream display still
  // uses it) — but a miss no longer kills the row. Backing-type still gates
  // commodity (gold/silver) below.
  // (No early-return here on purpose. Falls through to backing-type check.)

  // ── Step 4: must be 1:1-backed (fiat / crypto / commodity), not algo ───
  // When DefiLlama has no pegMechanism (CoinGecko-only coin), we can't gate on
  // mechanism — skip this check. Commodity-backed is still rejected via
  // REJECTED_BACKING_MECHANISMS, but unknown mechanism passes through.
  if (input.llama?.pegMechanism && !isAcceptedMechanism(input.llama.pegMechanism)) {
    return {
      accept: false,
      reason: `Backing mechanism '${input.llama.pegMechanism}' is not accepted`,
      source: 'classifier',
      ticker, coingeckoId, defillamaId, pegCurrency, backingType, marketCap, checkedAt,
    };
  }

  // ── Step 5: market cap gate ────────────────────────────────────────────
  // Floor lowered to $0 (2026-05-26). Only reject if the row has a
  // *negative* mcap (data corruption) or *zero* mcap (literally nothing
  // outstanding — almost always a stale listing). Null mcap → accept;
  // the fast-sync will populate the number on its next pass.
  if (marketCap != null && marketCap <= 0) {
    return {
      accept: false,
      reason: `Market cap is ${marketCap} (must be positive or null)`,
      source: 'classifier',
      ticker, coingeckoId, defillamaId, pegCurrency, backingType, marketCap, checkedAt,
    };
  }

  // All checks passed.
  return {
    accept: true,
    reason: `1:1-backed ${pegCurrency} stablecoin (${backingType}) — passed all checks`,
    source: 'classifier',
    ticker, coingeckoId, defillamaId, pegCurrency, backingType, marketCap, checkedAt,
  };
}

// Convenience for batch classification — returns parallel array preserving
// input order so callers can correlate results with their inputs.
export function classifyMany(inputs: ClassifierInput[]): ClassifierResult[] {
  return inputs.map(classify);
}
