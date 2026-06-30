/**
 * Curated issuer display names.
 *
 * CoinGecko / the seed leave `issuer` blank for many well-known coins
 * (Tether, PYUSD, BUIDL…), so the directory shows "—" for issuers we
 * obviously know. This is the authoritative fallback: it is applied AFTER
 * any non-empty upstream value and AFTER coalescing across a canonical
 * group, so it only fills genuine blanks — it never clobbers good upstream
 * data (e.g. Circle's full legal entity name on USDC stays as-is).
 *
 * Keyed by UPPERCASE ticker symbol (the canonical merge key).
 */
export const ISSUER_OVERRIDES: Record<string, string> = {
  USDT: 'Tether Limited',
  USDT0: 'Tether / LayerZero',
  EURT: 'Tether Limited',
  USDC: 'Circle',
  EURC: 'Circle',
  USYC: 'Hashnote (Circle)',
  PYUSD: 'Paxos Trust Company',
  USDP: 'Paxos Trust Company',
  BUSD: 'Paxos Trust Company',
  USDG: 'Paxos (Global Dollar Network)',
  BUIDL: 'BlackRock (Securitize)',
  USDY: 'Ondo Finance',
  USDF: 'Falcon Finance',
  RLUSD: 'Ripple',
  FDUSD: 'First Digital',
  TUSD: 'Techteryx',
  USDB: 'Blast',
  USDM: 'Mountain Protocol',
  USTBL: 'Spiko',
  USD1: 'World Liberty Financial',
  BFUSD: 'Binance',
  DAI: 'MakerDAO (Sky)',
  USDS: 'Sky',
  FRAX: 'Frax Finance',
  FRXUSD: 'Frax Finance',
  LUSD: 'Liquity',
  GHO: 'Aave',
  CRVUSD: 'Curve',
  USDD: 'TRON DAO Reserve',
  USDE: 'Ethena Labs',
};

/**
 * Resolve the issuer for a canonical asset. `upstream` should already be the
 * coalesced first-non-null issuer across the asset's deployment group. The
 * curated map only fills blanks.
 */
export function resolveIssuer(
  ticker: string,
  upstream?: string | null,
): string | null {
  const u = (upstream ?? '').trim();
  if (u) return u;
  const t = (ticker ?? '').trim().toUpperCase();
  return ISSUER_OVERRIDES[t] ?? null;
}
