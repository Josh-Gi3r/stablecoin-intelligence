/**
 * Per-stablecoin SAFETY SCORE — the honest "is this stablecoin safe?" signal.
 *
 * Pure function (no DB / I/O), like stablecoin-status.ts, so the server can
 * compute + cache it and the client can render the breakdown from the same
 * source of truth. Replaces the old hardcoded "Merton model" grades.
 *
 * DESIGN PRINCIPLES (this is a trust feature — it must never feel fabricated):
 *  - Only score what the data actually supports. If a signal is missing we say
 *    so and lower CONFIDENCE rather than inventing a number.
 *  - Missing reserve attestation must NOT zero an otherwise-fine coin (only ~13
 *    issuers publish machine-readable reserves today). When reserves are absent
 *    we drop that pillar's weight, redistribute to the verifiable pillars, and
 *    cap confidence — honest, not punitive.
 *  - Coins with no public market (deprecated / institutional walled-garden) are
 *    UNRATED, never given a misleading letter.
 *  - Every sub-score carries a one-line plain-English `note` so the UI can show
 *    the WHY, and `methodologySummary()` is shown verbatim as a disclaimer.
 *
 * Four pillars → 0–100 overall → letter grade:
 *   reserves    — transparency + quality of backing (when published)
 *   backing     — backing model + regulatory/audit standing
 *   stability   — peg tightness + secondary-market liquidity
 *   maturity    — age, multi-chain footprint, size (Lindy / survivorship)
 */

import type { ReserveSnapshot, ReserveAssetCategory, ReserveConfidence } from './reserves';
import { deriveStatus, type StablecoinStatus, type StatusInput } from './stablecoin-status';

export type SafetyGrade = 'A' | 'B' | 'C' | 'D' | 'UNRATED';
export type SafetyConfidence = 'high' | 'medium' | 'low' | 'none';

export interface SafetySubScore {
  /** 0–100, or null when the pillar can't be scored at all. */
  score: number | null;
  confidence: SafetyConfidence;
  /** One-line plain-English reason shown in the UI. */
  note: string;
}

export interface SafetyScore {
  /** 0–100 weighted overall, or null when UNRATED. */
  overall: number | null;
  grade: SafetyGrade;
  confidence: SafetyConfidence;
  reserves: SafetySubScore;
  backing: SafetySubScore;
  stability: SafetySubScore;
  maturity: SafetySubScore;
  /** Machine flags for badges/filters: e.g. "no-reserves", "depeg", "dormant". */
  flags: string[];
  /** ISO date the underlying reserve attestation was published, if any. */
  reservesAsOf: string | null;
  /** The pillar weights actually used (they shift when reserves are absent). */
  weights: { reserves: number; backing: number; stability: number; maturity: number };
}

/** Everything the score needs, decoupled from the DB row so it stays testable. */
export interface SafetyInput {
  ticker: string;
  /** Precomputed status, or omit and we derive it from the fields below. */
  status?: StablecoinStatus;
  marketCap?: number | null;
  volume24h?: number | null;
  /** Absolute % deviation from the coin's peg target (e.g. 0.12 = 0.12%). */
  pegDeviationPct?: number | null;
  backingType?: string | null;
  /** Number of chains the asset is deployed on (footprint). */
  chainCount?: number | null;
  createdAt?: Date | string | null;
  lastVolumeAt?: Date | string | null;
  /** Soft signals that boost the backing pillar when present. */
  licenseType?: string | null;
  licenseStatus?: string | null;
  auditor?: string | null;
  regulatoryStatus?: string | null;
  /** Parsed reserve snapshot, when we track it for this issuer. */
  reserves?: ReserveSnapshot | null;
  now?: number;
}

// ── Pillar weights ──────────────────────────────────────────────────────────
// With a published reserve attestation we can lean on it; without one we
// redistribute its weight to the pillars we CAN verify and cap confidence.
export const WEIGHTS_WITH_RESERVES = { reserves: 0.35, backing: 0.30, stability: 0.25, maturity: 0.10 };
export const WEIGHTS_NO_RESERVES = { reserves: 0, backing: 0.45, stability: 0.40, maturity: 0.15 };

// Reserve transparency tier → 0–100 (mirrors the reserves-leaderboard ranking).
const TIER_SCORE: Record<ReserveConfidence, number> = {
  on_chain: 100,
  big4_monthly: 92,
  big4_quarterly: 82,
  attested_monthly: 72,
  attested_quarterly: 62,
  self_reported: 42,
  unknown: 20,
};

// Quality weight per reserve asset category (how "money-good" it is). Cash &
// T-bills are pristine; circular stablecoin backing and naked crypto carry risk.
const CATEGORY_QUALITY: Record<ReserveAssetCategory, number> = {
  cash: 1.0,
  tbills: 1.0,
  repo: 0.95,
  mmf: 0.95,
  gold: 0.9,
  bitcoin: 0.7,
  rwa: 0.8,
  commercial_paper: 0.7,
  secured_loans: 0.6,
  crypto_collateral: 0.55,
  stablecoin_collateral: 0.45,
  other: 0.4,
};

function clamp(n: number, lo = 0, hi = 100): number {
  return Math.max(lo, Math.min(hi, n));
}

function ageDays(createdAt: SafetyInput['createdAt'], now: number): number | null {
  if (!createdAt) return null;
  const t = new Date(createdAt).getTime();
  if (!Number.isFinite(t)) return null;
  return (now - t) / (24 * 60 * 60 * 1000);
}

// ── Pillar: reserves ─────────────────────────────────────────────────────────
function scoreReserves(r: ReserveSnapshot | null | undefined): SafetySubScore {
  if (!r) {
    return { score: null, confidence: 'none', note: 'No machine-readable reserve attestation tracked yet.' };
  }
  const tier = TIER_SCORE[r.confidence] ?? TIER_SCORE.unknown;
  // Composition quality: weighted by the published mix; if no composition, lean
  // on the tier alone at a small discount (we trust the attestor, not the mix).
  const cats = Object.entries(r.composition) as [ReserveAssetCategory, number][];
  const totalPct = cats.reduce((s, [, p]) => s + (Number(p) || 0), 0);
  let compositionScore: number;
  if (totalPct > 0) {
    const weighted = cats.reduce((s, [cat, p]) => s + (Number(p) || 0) * (CATEGORY_QUALITY[cat] ?? 0.4), 0);
    compositionScore = clamp((weighted / totalPct) * 100);
  } else {
    compositionScore = tier * 0.9;
  }
  const score = clamp(tier * 0.6 + compositionScore * 0.4);
  // Confidence tracks attestation cadence/strength.
  const confidence: SafetyConfidence =
    r.confidence === 'on_chain' || r.confidence === 'big4_monthly' ? 'high'
    : r.confidence === 'big4_quarterly' || r.confidence === 'attested_monthly' ? 'medium'
    : r.confidence === 'unknown' ? 'low' : 'medium';
  const label = r.attestor ? `${r.confidence.replace(/_/g, ' ')} · ${r.attestor}` : r.confidence.replace(/_/g, ' ');
  return { score, confidence, note: `Reserves ${label}.` };
}

// ── Pillar: backing model + regulatory standing ──────────────────────────────
function scoreBacking(input: SafetyInput): SafetySubScore {
  const bt = (input.backingType || '').toLowerCase();
  let base: number;
  let model: string;
  if (/fiat/.test(bt)) { base = 78; model = 'Fiat-backed'; }
  else if (/(t-?bill|treasur|rwa|money market)/.test(bt)) { base = 80; model = 'T-bill / RWA-backed'; }
  else if (/(crypto|over.?collateral)/.test(bt)) { base = 68; model = 'Crypto-collateralised'; }
  else if (/hybrid/.test(bt)) { base = 66; model = 'Hybrid-backed'; }
  else if (/algo/.test(bt)) { base = 28; model = 'Algorithmic'; }
  else { base = 50; model = 'Backing model unconfirmed'; }

  // Soft boosts for verifiable regulatory / audit standing.
  let boost = 0;
  const lic = `${input.licenseType || ''} ${input.licenseStatus || ''} ${input.regulatoryStatus || ''}`.toLowerCase();
  if (/(license|licensed|nydfs|emi|mas|mica|trust|regulat)/.test(lic)) boost += 10;
  if (input.auditor) boost += 6;

  const score = clamp(base + boost);
  const extras = [boost >= 10 ? 'regulated' : null, input.auditor ? 'audited' : null].filter(Boolean).join(' · ');
  return {
    score,
    confidence: boost > 0 ? 'medium' : 'low',
    note: extras ? `${model} (${extras}).` : `${model}.`,
  };
}

// ── Pillar: peg stability + liquidity ────────────────────────────────────────
function scoreStability(input: SafetyInput, status: StablecoinStatus): SafetySubScore {
  // Peg: 0% → 100, 0.5% → ~80, 1% → ~60, 2% → ~30, ≥2.6% → 0. `null` means we
  // couldn't verify the peg cheaply (e.g. a non-USD peg) — lean on liquidity and
  // SAY so, rather than awarding a free "holding peg".
  const hasPeg = input.pegDeviationPct != null && Number.isFinite(Number(input.pegDeviationPct));
  const dev = hasPeg ? Math.abs(Number(input.pegDeviationPct)) : 0;
  const pegScore = hasPeg ? clamp(100 - dev * 38) : null; // ~38 pts per 1% off-peg
  // Liquidity: vol/mcap ratio. Dormant/illiquid coins are explicitly broken.
  const mcap = Number(input.marketCap) || 0;
  const vol = Number(input.volume24h) || 0;
  let liqScore: number;
  if (status === 'dormant') liqScore = 5;
  else if (mcap <= 0) liqScore = 30;
  else {
    const ratio = vol / mcap;
    liqScore = ratio >= 0.2 ? 100 : ratio >= 0.1 ? 85 : ratio >= 0.05 ? 68 : ratio >= 0.01 ? 48 : ratio > 0 ? 30 : 15;
  }
  const score = pegScore == null ? clamp(liqScore) : clamp(pegScore * 0.6 + liqScore * 0.4);
  const pegTxt = !hasPeg ? 'peg not scored' : dev >= 0.01 ? `${dev.toFixed(2)}% off peg` : 'holding peg';
  const liqTxt = status === 'dormant' ? 'dormant trading' : liqScore >= 68 ? 'deep liquidity' : liqScore >= 48 ? 'adequate liquidity' : 'thin liquidity';
  return { score, confidence: hasPeg ? 'high' : 'medium', note: `${pegTxt}, ${liqTxt}.` };
}

// ── Pillar: maturity / Lindy ─────────────────────────────────────────────────
function scoreMaturity(input: SafetyInput, now: number, status: StablecoinStatus): SafetySubScore {
  // NOTE: createdAt is when Stablecoin Intelligence first INDEXED the coin, not its on-chain
  // genesis — so age understates long-established coins. Lean on size + chain
  // footprint (reliable maturity proxies); use age only lightly and to keep the
  // genuinely-new launches honest. Don't assert a misleading day-count in the note.
  const days = ageDays(input.createdAt, now);
  const chains = Number(input.chainCount) || 0;
  const mcap = Number(input.marketCap) || 0;

  let ageScore = days == null ? 60 : days >= 365 ? 100 : days >= 180 ? 80 : days >= 90 ? 65 : 50;
  if (status === 'new-launch') ageScore = Math.min(ageScore, 35);
  const chainScore = chains >= 5 ? 100 : chains >= 3 ? 82 : chains >= 2 ? 66 : chains >= 1 ? 50 : 35;
  const sizeScore = mcap >= 1e10 ? 100 : mcap >= 1e9 ? 92 : mcap >= 1e8 ? 78 : mcap >= 1e7 ? 60 : mcap >= 1e6 ? 44 : 28;

  const score = clamp(sizeScore * 0.45 + chainScore * 0.35 + ageScore * 0.2);
  const sizeText = mcap >= 1e9 ? `$${(mcap / 1e9).toFixed(0)}B cap` : mcap >= 1e6 ? `$${(mcap / 1e6).toFixed(0)}M cap` : 'small cap';
  const newish = status === 'new-launch' ? 'new launch · ' : '';
  return { score, confidence: 'medium', note: `${newish}${chains || '—'} chains · ${sizeText}.` };
}

function gradeFor(overall: number): SafetyGrade {
  if (overall >= 80) return 'A';
  if (overall >= 60) return 'B';
  if (overall >= 40) return 'C';
  return 'D';
}

const CONF_RANK: Record<SafetyConfidence, number> = { high: 3, medium: 2, low: 1, none: 0 };
const CONF_BY_RANK: SafetyConfidence[] = ['none', 'low', 'medium', 'high'];

/**
 * Compute the safety score for one stablecoin. Returns an UNRATED result for
 * coins with no public secondary market (deprecated / institutional), where a
 * letter grade would be misleading.
 */
export function computeSafetyScore(input: SafetyInput): SafetyScore {
  const now = input.now ?? Date.now();
  const status: StablecoinStatus =
    input.status ??
    deriveStatus({
      ticker: input.ticker,
      marketCap: input.marketCap,
      volume24h: input.volume24h,
      lastVolumeAt: input.lastVolumeAt,
      createdAt: input.createdAt,
      now,
    } as StatusInput);

  const reserves = scoreReserves(input.reserves);
  const backing = scoreBacking(input);
  const stability = scoreStability(input, status);
  const maturity = scoreMaturity(input, now, status);

  const hasReserves = reserves.score != null;
  const weights = hasReserves ? WEIGHTS_WITH_RESERVES : WEIGHTS_NO_RESERVES;

  const flags: string[] = [];
  if (!hasReserves) flags.push('no-reserves');
  if ((Math.abs(Number(input.pegDeviationPct) || 0)) >= 1) flags.push('depeg');
  if (status === 'dormant') flags.push('dormant');
  if (status === 'new-launch') flags.push('new-launch');
  if (/algo/.test((input.backingType || '').toLowerCase())) flags.push('algorithmic');

  // UNRATED: no public market to judge.
  if (status === 'deprecated' || status === 'institutional') {
    flags.push(status);
    return {
      overall: null,
      grade: 'UNRATED',
      confidence: 'none',
      reserves, backing, stability, maturity, flags,
      reservesAsOf: input.reserves?.asOf ?? null,
      weights,
    };
  }

  let overall = clamp(
    (hasReserves ? (reserves.score as number) * weights.reserves : 0) +
    (backing.score as number) * weights.backing +
    (stability.score as number) * weights.stability +
    (maturity.score as number) * weights.maturity,
  );

  // Size cap — scale is itself a safety signal. A coin that hasn't reached real
  // market cap has no liquidity to absorb a run and no track record, so it can't
  // earn the top scores no matter how clean its backing looks on paper. We cap
  // the OVERALL (not just the letter) so the number and the grade stay consistent.
  // Tuned against live data where dead ~$0 coins with no attestation scored A —
  // an "A — safest" badge on an illiquid micro-cap destroys source credibility.
  // A (≥80) therefore requires ≥$50M; the established A coins (USDT/USDC/DAI) and
  // every coin already scoring below the cap are unaffected.
  const mcapForCap = Number(input.marketCap) || 0;
  if (mcapForCap < 1_000_000) overall = Math.min(overall, 58);
  else if (mcapForCap < 10_000_000) overall = Math.min(overall, 72);
  else if (mcapForCap < 50_000_000) overall = Math.min(overall, 79);

  // Overall confidence = the data we leaned on most. Without a reserve
  // attestation we cap at "medium" — we can't fully vouch for backing.
  let confRank = Math.min(
    CONF_RANK[backing.confidence],
    CONF_RANK[stability.confidence],
  );
  if (hasReserves) confRank = Math.min(CONF_RANK[reserves.confidence], CONF_RANK.high);
  else confRank = Math.min(confRank, CONF_RANK.medium);
  const confidence = CONF_BY_RANK[clamp(confRank, 0, 3)];

  return {
    overall: Math.round(overall),
    grade: gradeFor(overall),
    confidence,
    reserves, backing, stability, maturity, flags,
    reservesAsOf: input.reserves?.asOf ?? null,
    weights,
  };
}

/** Shown verbatim as the methodology/disclaimer on the UI. */
export function methodologySummary(): string {
  return (
    'Stablecoin Intelligence Safety Score weighs four pillars — reserve transparency, backing model & ' +
    'regulatory standing, peg stability & liquidity, and market maturity — into a 0–100 ' +
    'score and an A–D grade. It is a data-transparency signal, NOT financial advice or a ' +
    'guarantee against de-peg, regulatory change, or issuer failure. Coins without a public ' +
    'market are shown as UNRATED. Always do your own research.'
  );
}

export const SAFETY_GRADE_META: Record<SafetyGrade, { label: string; tone: string }> = {
  A: { label: 'Strong', tone: 'emerald' },
  B: { label: 'Sound', tone: 'green' },
  C: { label: 'Watch', tone: 'amber' },
  D: { label: 'High risk', tone: 'red' },
  UNRATED: { label: 'Unrated', tone: 'gray' },
};
