/**
 * Manual classification overrides.
 *
 * Policy (per user direction, UPDATED): Stablecoin Intelligence tracks any USD/fiat-pegged
 * stablecoin. The backing mechanism no longer gates inclusion — only
 * commodities and non-stable derivatives are out:
 *
 *   - Fiat / T-bill backed (USDC, USDT, PYUSD, USDM): in
 *   - Crypto-collateralised (DAI, FRAX, LUSD, GHO, crvUSD, USDS): in
 *   - Algorithmic (USDD): in
 *   - Delta-neutral synthetic (USDe): in
 *   - Commodity-backed (PAXG, XAUT, gold/silver): OUT — swings tens of % in
 *     USD terms, not a stablecoin
 *   - Rebasing (AMPL, UST-style dead pegs): OUT — not stable in token count
 *   - Wrapped staking yields (sUSDe, sDAI, sFRAX, sUSDS): OUT — yield
 *     derivatives of the underlying, not the stablecoin itself
 *   - Governance tokens mis-tagged as stables (MKR, FXS, ENA): OUT
 *
 * The classifier accepts fiat / crypto / algorithmic / synthetic by
 * mechanism and rejects only commodity. This file handles the edge cases:
 *
 *   1. T-bill / treasury-backed coins — DefiLlama tags them "fiat-backed"
 *      sometimes and "crypto-backed" sometimes. Force-accept by name.
 *
 *   2. Coins that are wrappers, governance tokens, gold or rebasing —
 *      force-reject by name regardless of how DefiLlama tags them.
 */

export type ClassificationOverride = {
  // Force the classifier's accept/reject decision.
  accept: boolean;
  // Required when overriding accept=true: tells downstream what category to
  // bucket the coin under. Required when accept=false: explains why.
  reason: string;
  // Optional — only used when accept=true. Overrides the classifier's
  // detected backing type / peg currency. Useful for T-bill / RWA tokens
  // where DefiLlama's pegMechanism is misleading.
  backingType?: 'FIAT_BACKED' | 'TBILL_BACKED';
  pegCurrency?: string;
};

export const STABLECOIN_OVERRIDES: Record<string, ClassificationOverride> = {
  // ── Force-accept: T-bill / treasury-backed (effectively fiat for our purposes)

  USDM: {
    accept: true,
    backingType: 'TBILL_BACKED',
    pegCurrency: 'USD',
    reason: 'Mountain Protocol USDM — short-duration US T-bill backed (Bermuda Monetary Authority regulated)',
  },
  USYC: {
    accept: true,
    backingType: 'TBILL_BACKED',
    pegCurrency: 'USD',
    reason: 'Hashnote short-duration T-bill yield coin',
  },
  USTBL: {
    accept: true,
    backingType: 'TBILL_BACKED',
    pegCurrency: 'USD',
    reason: 'Spiko US T-Bills Money Market Fund — RWA T-bill exposure',
  },
  PYUSD: {
    accept: true,
    backingType: 'FIAT_BACKED',
    pegCurrency: 'USD',
    reason: 'Paxos-issued PayPal USD, fully USD-backed (KPMG monthly attestation)',
  },
  FDUSD: {
    accept: true,
    backingType: 'FIAT_BACKED',
    pegCurrency: 'USD',
    reason: 'First Digital USD, fiat-backed (Prescient Assurance attestation)',
  },

  // ── Accept: crypto-collateralised (USD-pegged stablecoins) ───────────────
  // Policy update (per user direction): USD-pegged crypto-collateralised
  // coins ARE stablecoins for our purposes. Only commodity-backed stays out.

  DAI:    { accept: true, reason: 'Crypto-collateralised USD stablecoin (Maker/Sky)' },
  FRAX:   { accept: true, reason: 'Crypto-collateralised + algorithmic USD stablecoin (Frax)' },
  FRXUSD: { accept: true, reason: 'Frax v2 USD stablecoin' },
  LUSD:   { accept: true, reason: 'ETH-collateralised USD stablecoin (Liquity)' },
  GHO:    { accept: true, reason: 'Aave crypto-collateralised USD stablecoin' },
  CRVUSD: { accept: true, reason: 'Curve LLAMMA crypto-collateralised USD stablecoin' },
  USDS:   { accept: true, reason: 'Sky USD stablecoin (DAI successor)' },
  MIM:    { accept: true, reason: 'Abracadabra crypto-collateralised USD stablecoin' },
  MAI:    { accept: true, reason: 'QiDao MAI crypto-collateralised USD stablecoin' },
  ALUSD:  { accept: true, reason: 'Alchemix USD stablecoin' },
  USDD:   { accept: true, reason: 'Tron USDD — algorithmic USD stablecoin' },
  USDX:   { accept: true, reason: 'Kava USDX — crypto-collateralised CDP USD stablecoin' },

  // ── Accept: delta-neutral synthetic (USD-pegged, redeemable) ────────────
  // USDe is in (user direction). Its STAKED yield wrapper sUSDe is NOT —
  // see the staking-wrapper section below.

  USDE:  { accept: true, reason: 'Ethena USDe — delta-neutral synthetic USD stablecoin' },

  // ── Force-reject: staking wrappers (yield-bearing, not the underlying) ──

  SUSDE:   { accept: false, reason: 'Staked Ethena USDe — yield wrapper (USDe itself is in)' },
  SDAI:    { accept: false, reason: 'Staking wrapper of DAI (DAI itself is in; the wrapper is not)' },
  SUSDS:   { accept: false, reason: 'Staking wrapper of USDS (USDS itself is in; the wrapper is not)' },
  SFRAX:   { accept: false, reason: 'Staking wrapper of FRAX (FRAX itself is in; the wrapper is not)' },
  // SUSD: Synthetix sUSD — admitted 2026-05-26 per Josh ("as long as there is
  // something, it's active"). Still synthetic / occasionally off-peg but
  // actively traded and tracked by both upstreams.
  SUSD:    { accept: true, reason: 'Synthetix sUSD — synthetic USD, actively traded' },
  RSUSDE:  { accept: false, reason: 'Restaked sUSDe — derivative of derivative' },

  // ── Force-reject: governance tokens mis-tagged as stablecoins ───────────

  MKR:   { accept: false, reason: 'MakerDAO governance token' },
  FXS:   { accept: false, reason: 'Frax Shares governance token' },
  SKY:   { accept: false, reason: 'Sky governance token (formerly MKR)' },
  ENA:   { accept: false, reason: 'Ethena governance token' },

  // ── Force-reject: rebasing / non-stable in token count ──────────────────

  AMPL:   { accept: false, reason: 'Rebasing token — supply changes, not value pegging' },
  USDFI:  { accept: false, reason: 'Rebasing yield token' },
  // OUSD: Origin Dollar — admitted 2026-05-26 per Josh. Rebasing yes, but
  // actively traded and treated as a stablecoin by both upstreams.
  OUSD:   { accept: true, reason: 'Origin Dollar — actively traded USD stablecoin' },

  // ── Force-reject: commodity-backed (gold/silver — not stables) ──────────

  PAXG:     { accept: false, reason: 'Paxos Gold — commodity-backed (gold), not a fiat stablecoin' },
  XAUT:     { accept: false, reason: 'Tether Gold — commodity-backed, not a fiat stablecoin' },
  KAU:      { accept: false, reason: 'Kinesis Gold — commodity-backed, not a fiat stablecoin' },
  KAG:      { accept: false, reason: 'Kinesis Silver — commodity-backed, not a fiat stablecoin' },
  QGOLD:    { accept: false, reason: 'QGold — commodity-backed (gold)' },
  DRL:      { accept: false, reason: 'Dora gold-backed token, not a fiat stablecoin' },
  AURUS:    { accept: false, reason: 'AurusGOLD — commodity-backed (gold)' },
  AURUSG:   { accept: false, reason: 'AurusGOLD — commodity-backed (gold)' },
  XAUS:     { accept: false, reason: 'VeraOne gold-backed — not a fiat stablecoin' },
  TXAU:     { accept: false, reason: 'tXAU — commodity-backed (gold)' },
  CGT:      { accept: false, reason: 'Cache Gold — commodity-backed' },
  GLOM:     { accept: false, reason: 'Gold-backed token — not a fiat stablecoin' },
  GLD:      { accept: false, reason: 'Gold-backed token — not a fiat stablecoin' },

  // ── Force-reject: algorithmic / unbacked / depegged forever ─────────────

  TOMB:   { accept: false, reason: 'Tomb Finance algorithmic peg to FTM, not 1:1 fiat-redeemable' },
  ASEED:  { accept: false, reason: 'Algorithmic seed token, not 1:1 fiat-backed' },
  USTC:   { accept: false, reason: 'Terra USTC — permanently depegged after the May 2022 collapse' },
  USDN:   { accept: false, reason: 'Neutrino USD — permanently depegged after Mirror/Anchor collapse' },

  // ── Force-reject: liquid staking tokens (ETH derivatives, not stables) ──

  STETH:  { accept: false, reason: 'Lido staked ETH — pegged to ETH, not 1:1 USD-redeemable' },
  WSTETH: { accept: false, reason: 'Wrapped staked ETH — yield-bearing ETH derivative' },
  RETH:   { accept: false, reason: 'Rocket Pool staked ETH — appreciating against ETH' },
  CBETH:  { accept: false, reason: 'Coinbase staked ETH — yield-bearing ETH derivative' },

  // ── Force-reject: Jarvis Network synthetic FX tokens ────────────────────
  // These are protocol-synthesised derivatives with no direct 1:1 fiat
  // redemption. They are NOT stablecoins — they are synthetic FX exposure
  // instruments issued by Jarvis Network (Jarvis LTD, Cayman Islands).

  JBRL:  { accept: false, reason: 'Jarvis Network synthetic BRL — no direct 1:1 fiat redemption' },
  JEUR:  { accept: false, reason: 'Jarvis Network synthetic EUR — no direct 1:1 fiat redemption' },
  JCHF:  { accept: false, reason: 'Jarvis Network synthetic CHF — no direct 1:1 fiat redemption' },
  JGBP:  { accept: false, reason: 'Jarvis Network synthetic GBP — no direct 1:1 fiat redemption' },
  JSGD:  { accept: false, reason: 'Jarvis Network synthetic SGD — no direct 1:1 fiat redemption' },
  JJPY:  { accept: false, reason: 'Jarvis Network synthetic JPY — no direct 1:1 fiat redemption' },
  JCAD:  { accept: false, reason: 'Jarvis Network synthetic CAD — no direct 1:1 fiat redemption' },
  JKRW:  { accept: false, reason: 'Jarvis Network synthetic KRW — no direct 1:1 fiat redemption' },
  JNZD:  { accept: false, reason: 'Jarvis Network synthetic NZD — no direct 1:1 fiat redemption' },
  JAUD:  { accept: false, reason: 'Jarvis Network synthetic AUD — no direct 1:1 fiat redemption' },
  JPHP:  { accept: false, reason: 'Jarvis Network synthetic PHP — no direct 1:1 fiat redemption' },
  JNGN:  { accept: false, reason: 'Jarvis Network synthetic NGN — no direct 1:1 fiat redemption' },
  JCNY:  { accept: false, reason: 'Jarvis Network synthetic CNY — no direct 1:1 fiat redemption' },
  JTRY:  { accept: false, reason: 'Jarvis Network synthetic TRY — no direct 1:1 fiat redemption' },
  JZAR:  { accept: false, reason: 'Jarvis Network synthetic ZAR — no direct 1:1 fiat redemption' },
  JMXN:  { accept: false, reason: 'Jarvis Network synthetic MXN — no direct 1:1 fiat redemption' },
  JARS:  { accept: false, reason: 'Jarvis Network synthetic ARS — no direct 1:1 fiat redemption' },
  JXOF:  { accept: false, reason: 'Jarvis Network synthetic XOF — no direct 1:1 fiat redemption' },
  JCLP:  { accept: false, reason: 'Jarvis Network synthetic CLP — no direct 1:1 fiat redemption' },
  JCOP:  { accept: false, reason: 'Jarvis Network synthetic COP — no direct 1:1 fiat redemption' },
  JPEN:  { accept: false, reason: 'Jarvis Network synthetic PEN — no direct 1:1 fiat redemption' },
  JMAD:  { accept: false, reason: 'Jarvis Network synthetic MAD — no direct 1:1 fiat redemption' },
  JKZT:  { accept: false, reason: 'Jarvis Network synthetic KZT — no direct 1:1 fiat redemption' },
  JGHS:  { accept: false, reason: 'Jarvis Network synthetic GHS — no direct 1:1 fiat redemption' },

  // ── Force-reject: LP tokens / lending receipt tokens (not stablecoins) ─────

  SCURVE:   { accept: false, reason: 'LP-sCurve — Curve LP token, not a stablecoin' },
  SGYD:     { accept: false, reason: 'sGYD — yield-bearing staking wrapper of GYD, not the underlying stablecoin' },
  VBUSD:    { accept: false, reason: 'Venus BUSD — lending protocol receipt/cToken, not a stablecoin' },
  // STUSD: Midas stUSD — admitted 2026-05-26 per Josh. Yield-wrapper of
  // T-bill but actively used and tracked.
  STUSD:    { accept: true, reason: 'Midas stUSD — T-bill-backed yield-bearing stable' },
  RUSDC:    { accept: false, reason: 'Relend Network USDC — wrapped receipt token, not a stablecoin' },

  // ── Force-reject: dead / permanently depegged algorithmic projects ──────────

  KRT:      { accept: false, reason: 'TerraKRW — Terra ecosystem, permanently depegged after May 2022 collapse' },
  USNBT:    { accept: false, reason: 'NuBits — permanently depegged, dead project' },
  VOLT:     { accept: false, reason: 'VOLT Protocol — algorithmic inflation-resistant token, not a stablecoin, dead project' },
  ONEICHI:  { accept: false, reason: 'oneICHI — algorithmic, depegged, dead project' },
  USDFL:    { accept: false, reason: 'USDFreeLiquidity — algorithmic, dead 2020 project, no activity' },
  USDEX:    { accept: false, reason: 'USDEX — dead 2020 project, zero market data, no verifiable activity' },
  USDAP:    { accept: false, reason: 'Bond Appetite USD — dead 2020 project, zero market data' },
  U8D:      { accept: false, reason: 'Universal Dollar — dead 2021 project, zero market data' },
  STATIK:   { accept: false, reason: 'Statik — algorithmic, dead project, zero market data' },
  RUBCASH:  { accept: false, reason: 'RUBCASH — dead 2020 project, zero market data' },

  // ── Force-reject: yield-bearing rebasing products (not 1:1 stablecoins) ────

  'OVERNIGHT/DAI+': { accept: false, reason: 'Overnight DAI+ — yield-bearing rebasing product, not a 1:1 stablecoin' },

  // ── Force-reject: governance / utility tokens mis-tagged as stablecoins ─────

  STND:     { accept: false, reason: 'Standard (STND) — governance/utility token, not a stablecoin' },

  // ── Force-reject: unverifiable private coins with zero on-chain presence ────
  // No CoinGecko ID, no market data, no verifiable issuer or contract.

  // HKDR — was previously rejected for "no CoinGecko ID". Re-evaluated 2026-05-22:
  // HKDR (HKD Stablecoin by RD Technologies, also called e-HKD-style) is licensed
  // by HKMA under the stablecoin sandbox. Real issuer, real chain deployment.
  // Acceptance handled via manual-seed pipeline (no CG ID by design).
  // HKDR:     { accept: false, reason: 'HKDR — ...' },
  KLARNAUSD: { accept: false, reason: 'KlarnaUSD — no CoinGecko ID, no market data; Klarna has no public stablecoin' },
  KRWIN:    { accept: false, reason: 'KRWIN — no CoinGecko ID, no market data, private unverifiable project' },
  MONT:     { accept: false, reason: 'MONT Mongol DeFi — no CoinGecko ID, no market data, unverifiable' },
  MEXT:     { accept: false, reason: 'Twin Finance MEXt — no CoinGecko ID, no market data' },
  PERT:     { accept: false, reason: 'Twin Finance PERt — no CoinGecko ID, no market data' },
  NGNC:     { accept: false, reason: 'NGNC LINK Technology — no CoinGecko ID, no market data, unverifiable' },
  ZARSC:    { accept: false, reason: 'ZAR Supercoin — no CoinGecko ID, no market data, unverifiable' },
  ZARU:     { accept: false, reason: 'ZARU — no CoinGecko ID, no market data, unverifiable' },
  TINR:     { accept: false, reason: 'TrueINR — no CoinGecko ID, no market data, unverifiable' },
  MYRT:     { accept: false, reason: 'MYRT (RMToken, MYR pair) — no explorer-confirmed Ethereum contract yet' },
  // PHPC — was previously rejected for "no CoinGecko ID". Re-evaluated 2026-05-22:
  // PHPC by Coins.ph is BSP-approved (PEZA / BSP Sandbox), licensed PHP stablecoin
  // launched 2024 with real on-chain deployment. Acceptance handled via
  // manual-seed pipeline (CG simply hasn't indexed it).
  // PHPC:     { accept: false, reason: 'PHPC ...' },
  PHPX:     { accept: false, reason: 'PHPX Union Bank — no CoinGecko ID, no market data, unverifiable' },
  THBS:     { accept: false, reason: 'THBS Q Wallet — no CoinGecko ID, no market data, unverifiable' },
  THBK:     { accept: false, reason: 'THBK Bitkub — no CoinGecko ID, no market data, unverifiable' },
  TNSGD:    { accept: false, reason: 'TNSGD Trillion Network — no CoinGecko ID, no market data, unverifiable' },
  JMYR:     { accept: false, reason: 'JMYR/RMJDT (Regent of Johor) — issued on Zetrix, a non-EVM L1; no public EVM contract to list' },
  XOFM:     { accept: false, reason: 'XOFm Mento — no CoinGecko ID, no market data, unverifiable' },
  UAHT:     { accept: false, reason: 'UAHT — no CoinGecko ID, no market data, unverifiable' },
  NZDD:     { accept: false, reason: 'NZDD — no CoinGecko ID, no market data, unverifiable' },
  QC:       { accept: false, reason: 'Qcash — no CoinGecko ID, no market data, likely dead' },
  RUBT:     { accept: false, reason: 'Tetris Money RUBT — no market data, unknown project' },
  LCNY:     { accept: false, reason: 'Alternity CNY — crypto-backed, dead project, no market data' },
  PHPT:     { accept: false, reason: 'PHPT — BSC20 backed by USDT/USDC, not a real fiat stablecoin, no market data' },
  RMBCASH:  { accept: false, reason: 'RMBCASH — EOS/Vaulta chain, dead project, no market data' },
  USDCASH:  { accept: false, reason: 'USDCASH — described as not an actual stablecoin, no market data' },

  // ── Force-reject: BitShares derivatives (bitCNY, bitEUR, bitGold) ────────────
  // BitShares smart coins — no market data, dead ecosystem, not 1:1 redeemable

  BITCNY:   { accept: false, reason: 'bitCNY — BitShares smart coin, no market data, dead ecosystem' },
  BITEUR:   { accept: false, reason: 'bitEUR — BitShares smart coin, no market data, dead ecosystem' },
  BITGOLD:  { accept: false, reason: 'bitGold — BitShares smart coin, commodity-backed, dead ecosystem' },

  // ── Force-reject: f(x) Protocol floating stablecoin (not 1:1 pegged) ─────────

  FETH:     { accept: false, reason: 'Fractional ETH — floating stablecoin pegged to ETH, not a fiat stablecoin' },

  // ── Force-reject: Twin Finance LatAm local-currency tokens ───────────────
  // No CoinGecko ID, no market data, unverifiable on-chain presence

  ARGT:     { accept: false, reason: 'Twin Finance ARGt — no CoinGecko ID, no market data, unverifiable' },
  ARST:     { accept: false, reason: 'ARST Finance — no CoinGecko ID, no market data, unverifiable' },
  ARZ:      { accept: false, reason: 'ARZ Transfero — no CoinGecko ID, no market data, unverifiable' },
  BOLT:     { accept: false, reason: 'Twin Finance BOLt — no CoinGecko ID, no market data, unverifiable' },
  BRAT:     { accept: false, reason: 'Twin Finance BRAt — no CoinGecko ID, no market data, unverifiable' },
  BRAZA:    { accept: false, reason: 'Braza BRL — no CoinGecko ID, no market data, unverifiable' },
  BRLT:     { accept: false, reason: 'BRLT Trace Finance — no CoinGecko ID, no market data, unverifiable' },
  CETES:    { accept: false, reason: 'Etherfuse CETES — no CoinGecko ID, no market data, unverifiable' },
  CHLT:     { accept: false, reason: 'Twin Finance CHLt — no CoinGecko ID, no market data, unverifiable' },
  COLT:     { accept: false, reason: 'Twin Finance COLt — no CoinGecko ID, no market data, unverifiable' },
  GHSM:     { accept: false, reason: 'GHSm Mento — synthetic Celo stablecoin, no CoinGecko ID, no market data' },
  POTENTIAL: { accept: false, reason: 'POTENTIAL/THBK Bitkub — duplicate/alias entry, no market data' },

  // ── Force-reject: dead algorithmic / depegged projects (no upstream data) ──────
  // These have no CoinGecko ID, no DefiLlama ID, no market data, and are
  // either permanently depegged, dead projects, or non-stablecoin tokens.

  AETHUSDT: { accept: false, reason: 'Aave Ethereum USDT — Aave lending receipt token, not a stablecoin' },
  BGBP:     { accept: false, reason: 'Binance GBP Stable Coin — Binance internal BEP2 token, delisted, no market data' },
  BIDR:     { accept: false, reason: 'BIDR Binance IDR — Binance internal BEP2 token, delisted, no market data' },
  BKRW:     { accept: false, reason: 'Binance KRW — Binance internal BEP2 token, delisted, no market data' },
  BLC:      { accept: false, reason: 'Balance Coin — no market data, no verifiable stablecoin project' },
  BRCP:     { accept: false, reason: 'BRCP TOKEN — no market data, no verifiable stablecoin project' },
  BSD:      { accept: false, reason: 'Basis Dollar — algorithmic, permanently depegged, dead project' },
  BVND:     { accept: false, reason: 'Binance VND — Binance internal BEP2 token, delisted, no market data' },
  COFFIN:   { accept: false, reason: 'Coffin Finance — algorithmic, dead project, no market data' },
  CONST:    { accept: false, reason: 'Constant — no market data, dead project' },
  COUSD:    { accept: false, reason: 'Coffin Dollar — algorithmic, dead project, no market data' },
  CUSDT:    { accept: false, reason: 'Compound USDT — Compound lending receipt/cToken, not a stablecoin' },
  DRAM:     { accept: false, reason: 'DRAM — no market data, no verifiable stablecoin project' },
  DSD:      { accept: false, reason: 'Dynamic Set Dollar — algorithmic, permanently depegged, dead project' },
  EBASE:    { accept: false, reason: 'EURBASE — no market data, dead project' },
  EDLC:     { accept: false, reason: 'Edelcoin — commodity-backed, not a fiat stablecoin' },
  EOSDT:    { accept: false, reason: 'EOSDT — EOS-backed, dead ecosystem, no market data' },
  ESD:      { accept: false, reason: 'Empty Set Dollar — algorithmic, permanently depegged, dead project' },
  EUROS:    { accept: false, reason: 'SpiceEURO — no market data, unverifiable project' },
  FLOAT:    { accept: false, reason: 'Float Protocol Float — algorithmic floating stablecoin, not 1:1 pegged, dead' },
  FLUSD:    { accept: false, reason: 'Fluity USD — no market data, dead project' },
  FUSDT:    { accept: false, reason: 'Frapped USDT — wrapped USDT receipt token, not a stablecoin' },
  H2O:      { accept: false, reason: 'H2O — no market data, dead project' },
  ITL:      { accept: false, reason: 'Italian Lira — no market data, novelty token, not a real stablecoin' },
  IUSDS:    { accept: false, reason: 'Inflation Adjusted USDS — rebasing yield product, not a 1:1 stablecoin' },
  KBC:      { accept: false, reason: 'Karatgold Coin — commodity-backed (gold), not a fiat stablecoin' },
  LORENZO:  { accept: false, reason: 'Lorenzo staked USD1+ — yield-bearing staking wrapper, not a stablecoin' },
  MDO:      { accept: false, reason: 'Midas Dollar — algorithmic, dead project, no market data' },
  XAUR:     { accept: false, reason: 'Xaurum — gold-backed commodity token, not a fiat stablecoin' },
  XCHF:     { accept: false, reason: 'CryptoFranc — no market data, dead project (Bitcoin Suisse wound down)' },
  XEUR:     { accept: false, reason: 'xEURO — no market data, dead project' },

  // ── Force-reject: commodity tokens and unverifiable orphans ─────────────────

  '1GOLD':  { accept: false, reason: '1irstGold — gold-backed commodity token, not a fiat stablecoin' },
  JPYR:     { accept: false, reason: 'JPYR — no CoinGecko ID, no market data, unverifiable issuer' },
  MDS:      { accept: false, reason: 'MIDAS Solana — no market data, unverifiable stablecoin project' },
  EURO3:    { accept: false, reason: 'EURO3 — over-collateralised crypto-backed, no market data, unverifiable' },

  // ── Pure mis-tags: governance, L1 native, gaming, meme tokens ─────────────────
  // These are not stablecoins under any reading and should never have been
  // in the directory. Surfaced 2026-05-22 review of the 505-ticker list.

  AAVE:        { accept: false, reason: 'Aave governance token, not a stablecoin' },
  MOONRIVER:   { accept: false, reason: 'Moonriver L1 native token (MOVR), not a stablecoin' },
  WEMIX:       { accept: false, reason: 'WEMIX gaming chain native token, not a stablecoin' },
  'WEMIX$':    { accept: false, reason: 'WEMIX$ gaming utility token, not a stablecoin' },
  HYPEREVM:    { accept: false, reason: 'HyperEVM is the chain, not a token' },
  MEZO:        { accept: false, reason: 'Mezo Bitcoin L2 governance token, not a stablecoin (their stable is MUSD)' },
  WEN:         { accept: false, reason: 'Solana meme token, not a stablecoin' },
  XAI:         { accept: false, reason: 'Xai gaming network native token (Offchain Labs), not a stablecoin' },
  XY:          { accept: false, reason: 'XY Finance bridge token, not a stablecoin' },
  ARC:         { accept: false, reason: 'ARC token, not a stablecoin' },
  MUSTANG:     { accept: false, reason: 'Mustang memecoin, not a stablecoin' },
  PINA:        { accept: false, reason: 'PINA token, not a stablecoin' },
  BUD:         { accept: false, reason: 'BUD token, not a stablecoin' },
  MONEY:       { accept: false, reason: 'MONEY token, not a stablecoin' },
  BTCUSD:      { accept: false, reason: 'BTCUSD is a perp/index pair name, not a token' },
  BNBUSD:      { accept: false, reason: 'BNBUSD is a perp/index pair name, not a token' },
  'WBTC.E':    { accept: false, reason: 'Wrapped Bitcoin (Citrea-bridged) — Bitcoin variant, not a stablecoin' },
  'HYMB.D':    { accept: false, reason: 'YieldMax HYMB.D — ETF-style daily yield ticker, not a stablecoin' },
  'BOXX.D':    { accept: false, reason: 'BOXX.D — ETF-style daily yield ticker, not a stablecoin' },
  BREAD:       { accept: false, reason: 'BREAD coop token, not a stablecoin' },
  HOME:        { accept: false, reason: 'HOME token, not a stablecoin' },
  TEST:        { accept: false, reason: 'Test token — placeholder, never a real stablecoin' },
  D:           { accept: false, reason: 'Single-letter ticker — bad data, not a real stablecoin' },
  // U: United Stables — admitted 2026-05-26 per Josh. Single-letter ticker
  // is unusual but it IS a real ~$1B project tracked by both upstreams.
  U:           { accept: true, reason: 'United Stables — single-letter ticker, real USD stablecoin' },
  RETIRED:     { accept: false, reason: 'Bug: regulatoryStatus="Retired" leaked into ticker column. Hard exclude.' },

  // ── Wrapper / lending receipt / yield-derivative leaks ─────────────────────
  // These slipped past the VARIANT_NAME_RE filter because their names don't
  // match `bridged|wrapped|on \w` patterns. They are protocol receipt tokens
  // (Venus vTokens, Aave aTokens, Compound cTokens, Curve LP tokens) and not
  // 1:1 redeemable stablecoins. Surfaced 2026-05-22 review.

  SCRVUSD:        { accept: false, reason: 'Staked crvUSD — yield wrapper, not the underlying stablecoin' },
  SUSDA:          { accept: false, reason: 'Staked USDA — yield wrapper, not the underlying stablecoin' },
  SSUPERUSD:      { accept: false, reason: 'Staked SuperUSD — yield wrapper' },
  OUSDT:          { accept: false, reason: 'Origin USDT wrapper — not the underlying' },
  CKUSDT:         { accept: false, reason: 'Kava USDT wrapper — not the underlying' },
  VUSDT:          { accept: false, reason: 'Venus USDT — lending receipt token (vToken), not a stablecoin' },
  VUSDC:          { accept: false, reason: 'Venus USDC — lending receipt token (vToken), not a stablecoin' },
  VDAI:           { accept: false, reason: 'Venus DAI — lending receipt token (vToken), not a stablecoin' },
  KDAI:           { accept: false, reason: 'Kava DAI wrapper — not the underlying' },
  HUSDC:          { accept: false, reason: 'Heco USDC wrapper — not the underlying' },
  LUSDC:          { accept: false, reason: 'L-USDC bridge wrapper — not the underlying USDC' },
  AIDAUSDC:       { accept: false, reason: 'Aave Idle DAI/USDC LP receipt, not a stablecoin' },
  ASONUSDC:       { accept: false, reason: 'Aave Sonic USDC — lending receipt (aToken), not a stablecoin' },
  'RUSDC-HYPER':  { accept: false, reason: 'Hyperliquid wrapped USDC — receipt, not the underlying' },
  WANUSDT:        { accept: false, reason: 'Wanchain wrapped USDT — bridged receipt, not the underlying' },
  ALLUSDT:        { accept: false, reason: 'Osmosis allUSDT — multi-deployment wrapper, merge into USDT' },
  AUSDT:          { accept: false, reason: 'Aave USDT — lending receipt (aToken), not a stablecoin' },
  EUSDT:          { accept: false, reason: 'Bridged USDT — not the underlying' },
  WUSD:           { accept: false, reason: 'Wrapped USD generic — not a stablecoin' },
  CRVFRAX:        { accept: false, reason: 'Curve FRAX LP token, not a stablecoin' },
  FXSAVE:         { accept: false, reason: 'Frax savings vault — yield derivative, not the underlying FRAX' },
  MRE7YIELD:      { accept: false, reason: 'MetaRetail E7 Yield — yield wrapper, not a stablecoin' },
  YNUSD:          { accept: false, reason: 'Yearn USD wrapper — yield derivative' },
  YNUSDX:         { accept: false, reason: 'Yearn USDx wrapper — yield derivative' },
  YHLP:           { accept: false, reason: 'Yield HLP — yield derivative' },
  YVALOS:         { accept: false, reason: 'Yearn Aloros vault — yield derivative' },
};
