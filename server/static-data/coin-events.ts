/**
 * Curated regulatory and milestone events for major stablecoins.
 * Served as fallback when the coinEvents DB table is empty.
 * Add new events via the admin panel or direct DB insert.
 */

export type CoinEvent = {
  ticker: string;
  eventDate: string;  // "YYYY-MM-DD"
  eventType: 'launch' | 'license' | 'audit' | 'incident' | 'regulatory_action' | 'milestone' | 'partnership';
  severity: 'critical' | 'high' | 'normal';
  title: string;
  description?: string;
  sourceUrl?: string;
};

export const STATIC_COIN_EVENTS: CoinEvent[] = [
  // ── USDT ──────────────────────────────────────────────────────────────────
  {
    ticker: 'USDT', eventDate: '2014-10-06', eventType: 'launch', severity: 'high',
    title: 'Tether launches on Bitcoin Omni Layer',
    description: 'Tether (originally "Realcoin") goes live as the first major fiat-pegged stablecoin.',
  },
  {
    ticker: 'USDT', eventDate: '2019-03-14', eventType: 'regulatory_action', severity: 'critical',
    title: 'NYAG begins investigation into Bitfinex and Tether',
    description: 'New York Attorney General opens investigation, alleging Tether covered Bitfinex losses.',
  },
  {
    ticker: 'USDT', eventDate: '2021-02-23', eventType: 'regulatory_action', severity: 'critical',
    title: 'NYAG settlement — $18.5M fine, Tether banned from NY',
    description: 'Tether and Bitfinex settle with NYAG for $18.5M. Tether admits to overstating reserves.',
  },
  {
    ticker: 'USDT', eventDate: '2021-10-15', eventType: 'regulatory_action', severity: 'high',
    title: 'CFTC $41M civil settlement',
    description: 'CFTC fines Tether $41M for misleading statements about USDT being fully backed by USD at all times.',
  },
  {
    ticker: 'USDT', eventDate: '2022-05-12', eventType: 'incident', severity: 'critical',
    title: 'USDT briefly depegs during Terra/LUNA collapse',
    description: 'USDT touched $0.9985 as the Terra ecosystem collapsed, triggering $7B in redemptions in 48h.',
  },
  {
    ticker: 'USDT', eventDate: '2023-05-01', eventType: 'milestone', severity: 'normal',
    title: 'USDT surpasses $80B market cap',
    description: 'Tether crosses $80B in circulating supply, accounting for over 60% of stablecoin market.',
  },
  {
    ticker: 'USDT', eventDate: '2024-05-01', eventType: 'regulatory_action', severity: 'high',
    title: 'El Salvador grants Tether operating license',
    description: 'Tether receives a digital asset service provider license in El Salvador.',
  },

  // ── USDC ──────────────────────────────────────────────────────────────────
  {
    ticker: 'USDC', eventDate: '2018-09-26', eventType: 'launch', severity: 'high',
    title: 'USDC launches via Centre Consortium',
    description: 'Circle and Coinbase launch USDC through their Centre Consortium, initially on Ethereum.',
  },
  {
    ticker: 'USDC', eventDate: '2021-08-02', eventType: 'milestone', severity: 'normal',
    title: 'USDC surpasses $25B market cap',
    description: 'USDC overtakes BUSD to become the second-largest stablecoin.',
  },
  {
    ticker: 'USDC', eventDate: '2022-03-02', eventType: 'license', severity: 'high',
    title: 'Circle receives MAS Major Payment Institution licence (Singapore)',
    description: 'Monetary Authority of Singapore grants Circle a Major Payment Institution licence.',
  },
  {
    ticker: 'USDC', eventDate: '2023-03-11', eventType: 'incident', severity: 'critical',
    title: 'USDC depegs to $0.877 after SVB collapse',
    description: 'Circle disclosed $3.3B in USDC reserves held at Silicon Valley Bank. USDC briefly hit $0.877.',
  },
  {
    ticker: 'USDC', eventDate: '2023-03-13', eventType: 'milestone', severity: 'high',
    title: 'USDC re-pegs as Circle confirms SVB exposure covered',
    description: 'U.S. government guarantees SVB deposits; Circle confirms full backing. USDC returns to $1.',
  },
  {
    ticker: 'USDC', eventDate: '2023-08-21', eventType: 'milestone', severity: 'normal',
    title: 'Centre Consortium dissolved — Circle becomes sole issuer',
    description: 'Circle acquires full ownership of the USDC standard. Coinbase retains revenue-share but no governance role.',
  },
  {
    ticker: 'USDC', eventDate: '2024-06-30', eventType: 'license', severity: 'high',
    title: 'USDC becomes first MiCA-compliant stablecoin (EU)',
    description: 'Circle granted EMT license under MiCA, making USDC the first stablecoin fully compliant with EU regulations.',
  },

  // ── DAI ───────────────────────────────────────────────────────────────────
  {
    ticker: 'DAI', eventDate: '2017-12-18', eventType: 'launch', severity: 'high',
    title: 'DAI v1 launches (single-collateral SAI)',
    description: 'MakerDAO launches SAI (later renamed DAI), the first decentralised crypto-collateralised stablecoin.',
  },
  {
    ticker: 'DAI', eventDate: '2019-11-18', eventType: 'milestone', severity: 'high',
    title: 'Multi-collateral DAI launches',
    description: 'MakerDAO upgrades to multi-collateral DAI (MCD), enabling ETH, BAT, and other tokens as collateral.',
  },
  {
    ticker: 'DAI', eventDate: '2020-03-12', eventType: 'incident', severity: 'critical',
    title: '"Black Thursday" — DAI briefly trades at $1.12',
    description: 'ETH price crash triggers $4M in under-collateralised liquidations. DAI premiums hit 12% due to demand shock.',
  },
  {
    ticker: 'DAI', eventDate: '2020-08-05', eventType: 'milestone', severity: 'high',
    title: 'USDC added as DAI collateral',
    description: 'MakerDAO governance votes to allow USDC as collateral, improving peg stability but introducing centralisation.',
  },
  {
    ticker: 'DAI', eventDate: '2022-08-11', eventType: 'regulatory_action', severity: 'critical',
    title: 'Tornado Cash sanctions — MakerDAO debates freezing USDC collateral',
    description: 'OFAC sanctions Tornado Cash. MakerDAO considers removing USDC collateral to reduce regulatory exposure.',
  },
  {
    ticker: 'DAI', eventDate: '2023-08-22', eventType: 'milestone', severity: 'high',
    title: 'MakerDAO Endgame: DAI to be renamed USDS',
    description: 'MakerDAO publishes Endgame roadmap. DAI will transition to USDS; MKR to SKY. Sparklend launched.',
  },

  // ── BUSD ──────────────────────────────────────────────────────────────────
  {
    ticker: 'BUSD', eventDate: '2019-09-06', eventType: 'launch', severity: 'normal',
    title: 'BUSD launches — NY DFS approved',
    description: 'Paxos and Binance launch BUSD with New York Department of Financial Services approval.',
  },
  {
    ticker: 'BUSD', eventDate: '2023-02-13', eventType: 'regulatory_action', severity: 'critical',
    title: 'NYDFS orders Paxos to stop minting BUSD',
    description: 'New York DFS orders Paxos to halt new BUSD issuance. SEC also sent Wells notice to Paxos.',
  },
  {
    ticker: 'BUSD', eventDate: '2023-09-01', eventType: 'milestone', severity: 'high',
    title: 'BUSD wind-down confirmed — Paxos to redeem through 2024',
    description: 'Paxos confirms BUSD will be fully redeemable through February 2024 as supply winds down.',
  },

  // ── FRAX ──────────────────────────────────────────────────────────────────
  {
    ticker: 'FRAX', eventDate: '2020-12-01', eventType: 'launch', severity: 'normal',
    title: 'FRAX v1 launches — partial algorithmic design',
    description: 'Frax Finance launches FRAX as the first partially algorithmic, partially collateralised stablecoin.',
  },
  {
    ticker: 'FRAX', eventDate: '2022-04-15', eventType: 'milestone', severity: 'normal',
    title: 'Frax v2 — Fraxlend and Fraxswap deployed',
    description: 'Frax Finance expands ecosystem with Fraxlend (money market) and Fraxswap (AMM), diversifying revenue.',
  },
  {
    ticker: 'FRAX', eventDate: '2023-06-16', eventType: 'milestone', severity: 'high',
    title: 'FRAX moves to full collateralisation (v3)',
    description: 'Frax v3 achieves 100% collateral ratio, eliminating algorithmic component. sFRAX integrates T-bill yield.',
  },

  // ── PYUSD ─────────────────────────────────────────────────────────────────
  {
    ticker: 'PYUSD', eventDate: '2023-08-07', eventType: 'launch', severity: 'high',
    title: 'PayPal USD (PYUSD) launches on Ethereum',
    description: 'PayPal launches PYUSD, issued by Paxos, making it the first major consumer fintech stablecoin.',
  },
  {
    ticker: 'PYUSD', eventDate: '2024-05-29', eventType: 'milestone', severity: 'normal',
    title: 'PYUSD expands to Solana',
    description: 'PayPal USD becomes available on Solana, targeting faster and cheaper payments use cases.',
  },

  // ── USDS (formerly DAI) ────────────────────────────────────────────────────
  {
    ticker: 'USDS', eventDate: '2024-09-18', eventType: 'launch', severity: 'high',
    title: 'USDS launches — MakerDAO rebrands to Sky',
    description: 'MakerDAO officially rebrands to Sky Protocol. DAI becomes USDS. MKR becomes SKY token.',
  },
];
