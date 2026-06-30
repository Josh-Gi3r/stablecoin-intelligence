import { useState, useMemo, useCallback, useEffect, useRef, useId, lazy, Suspense } from 'react';
import { StablecoinLogo } from '@/components/StablecoinLogo';
import { type SafetyGrade } from '@shared/safety-score';
import { Link } from 'wouter';
import {
  updateSEO,
  addStructuredData,
  getOrganizationSchema,
  getBreadcrumbSchema,
  getFAQSchema,
  getCollectionPageSchema,
  getStablecoinDatasetSchema,
} from '@/lib/seo';
import Header from '@/components/Header';
import { StablecoinTicker } from '@/components/StablecoinTicker';
import { SubmitStablecoinModal } from '@/components/SubmitStablecoinModal';
import { useMobilePullToRefresh } from '@/hooks/useMobilePullToRefresh';
import { useWatchlist } from '@/lib/watchlist';
import { StablecoinCardGrid } from '@/components/stablecoin/StablecoinCardGrid';
import { StablecoinViewToggle, type StablecoinViewMode } from '@/components/stablecoin/StablecoinViewToggle';
import { StablecoinMiniChartsGrid } from '@/components/stablecoin/StablecoinMiniChartsGrid';
import { StablecoinActiveFilters } from '@/components/stablecoin/StablecoinActiveFilters';
import { StablecoinContextMenu, type ContextMenuTarget } from '@/components/stablecoin/StablecoinContextMenu';
import { SponsoredTableRow, SponsoredCard } from '@/components/stablecoin/SponsoredRow';
import { CompareFloatingCTA } from '@/components/stablecoin/CompareFloatingCTA';
import { useLongPress } from '@/hooks/useLongPress';
import {
  decodeFilters,
  syncFiltersToUrl,
  type StablecoinFilterState,
} from '@/lib/stablecoin-filters';
import { trpc } from '@/lib/trpc';
import { MobileStablecoinsPage } from './MobileStablecoins';
import { keepPreviousData } from '@tanstack/react-query';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from '@/components/ui/pagination';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Star,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  Info,
  Globe,
  ChevronDown,
  Search,
  X,
  RefreshCw,
  SlidersHorizontal,
  Check,
  Plus,
} from 'lucide-react';

// ─── Formatting helpers ────────────────────────────────────────────────────────

function formatLargeNumber(n: number | null | undefined): string {
  if (n == null || isNaN(n)) return '-';
  if (Math.abs(n) >= 1e12) return `$${(n / 1e12).toFixed(2)}T`;
  if (Math.abs(n) >= 1e9)  return `$${(n / 1e9).toFixed(2)}B`;
  if (Math.abs(n) >= 1e6)  return `$${(n / 1e6).toFixed(2)}M`;
  if (Math.abs(n) >= 1e3)  return `$${(n / 1e3).toFixed(2)}K`;
  return `$${n.toFixed(2)}`;
}

function formatPrice(n: number | null | undefined): string {
  if (n == null || isNaN(n)) return '-';
  if (n === 0) return '$0.0000';
  if (Math.abs(n) < 0.0001) return `$${n.toExponential(4)}`;
  if (Math.abs(n) < 1) return `$${n.toFixed(4)}`;
  return `$${n.toFixed(2)}`;
}

function formatPercentChange(n: number | null | undefined): string {
  if (n == null || isNaN(n)) return '-';
  return `${n >= 0 ? '+' : ''}${n.toFixed(2)}%`;
}

// ─── Currency / continent helpers ─────────────────────────────────────────────

function cleanPegCurrency(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const s = raw.trim();
  if (/^pegged/i.test(s)) return s.slice(6).toUpperCase() || null;
  return s.toUpperCase() || null;
}

function deriveCurrencyFromTicker(ticker: string): string {
  const t = (ticker || '').toUpperCase();
  if (['USDT','USDC','DAI','BUSD','TUSD','USDP','GUSD','USDD','FRAX','LUSD',
       'SUSD','MIM','DOLA','PYUSD','FDUSD','USDS','CUSD','USD1','AUSD','BUIDL',
       'CASH','FIUSD','JPMD','MEGAUSD','MOVEUSD','MUSD','PUSD','USD0','USDG',
       'USDH','USDPT','USDTB','USX','XUSD','RLUSD','USDAI','TNUSD'].includes(t)) return 'USD';
  if (['XSGD','TNSGD'].includes(t)) return 'SGD';
  if (['XIDR','IDRX','IDRT','BIDR'].includes(t)) return 'IDR';
  if (t === 'MYRC') return 'MYR';
  if (['AUDD','AUDF'].includes(t)) return 'AUD';
  if (['EURC','VEUR','EURT','TNEUR','EURS','AGEUR','CEUR'].includes(t)) return 'EUR';
  if (['PHPC','PHPX'].includes(t)) return 'PHP';
  if (['JPYC','GYEN'].includes(t)) return 'JPY';
  if (['CADC','QCAD'].includes(t)) return 'CAD';
  if (['VCHF','CCHF'].includes(t)) return 'CHF';
  if (['VGBP','TGBP','GBPA','GBPT'].includes(t)) return 'GBP';
  if (t === 'TRYB') return 'TRY';
  if (t === 'CNGN') return 'NGN';
  if (['NZDD','NZDS'].includes(t)) return 'NZD';
  if (['ZARP','ZARU'].includes(t)) return 'ZAR';
  if (['MXNT','MXNB'].includes(t)) return 'MXN';
  if (t === 'CNHT') return 'CNY';
  if (['BRZ','BRLA','CREAL'].includes(t)) return 'BRL';
  if (t === 'ARZ') return 'ARS';
  if (t === 'HKDR') return 'HKD';
  if (['TINR','ARC'].includes(t)) return 'INR';
  if (['THBK','THBT'].includes(t)) return 'THB';
  if (['KRWO','KRWIN','KRW1'].includes(t)) return 'KRW';
  if (t === 'ZANDAED') return 'AED';
  if (t === 'A7A5') return 'RUB';
  return t.length >= 3 ? t.slice(0, 3) : t;
}

const CURRENCY_TO_CONTINENT: Record<string, string> = {
  USD: 'North America', CAD: 'North America',
  EUR: 'Europe',        GBP: 'Europe', CHF: 'Europe', TRY: 'Europe', RUB: 'Europe',
  JPY: 'Asia',          CNY: 'Asia',   SGD: 'Asia',   IDR: 'Asia',   MYR: 'Asia',
  PHP: 'Asia',          INR: 'Asia',   THB: 'Asia',   KRW: 'Asia',   HKD: 'Asia', AED: 'Asia',
  VND: 'Asia',          TWD: 'Asia',
  AUD: 'Oceania',       NZD: 'Oceania',
  MXN: 'LatAM',         BRL: 'LatAM',  ARS: 'LatAM',
  NGN: 'Africa',        ZAR: 'Africa',
};

// ─── Chain metadata ────────────────────────────────────────────────────────────

const CHAIN_METADATA: Record<string, { name: string; emoji: string }> = {
  'Ethereum':          { name: 'Ethereum',  emoji: '⟠'  },
  'Tron':              { name: 'Tron',      emoji: '⚡' },
  'BNB Chain':         { name: 'BNB',       emoji: '⬡'  },
  'Solana':            { name: 'Solana',    emoji: '◎'  },
  'Base':              { name: 'Base',      emoji: '🔵' },
  'Arbitrum':          { name: 'Arbitrum',  emoji: '🔷' },
  'Polygon':           { name: 'Polygon',   emoji: '⬡'  },
  'Avalanche':         { name: 'Avalanche', emoji: '🔺' },
  'Optimism':          { name: 'Optimism',  emoji: '🔴' },
  'Fantom':            { name: 'Fantom',    emoji: '👻' },
  'Algorand':          { name: 'Algorand',  emoji: '◇'  },
  'Stellar':           { name: 'Stellar',   emoji: '✦'  },
  'TON':               { name: 'TON',       emoji: '💎' },
  'NEAR':              { name: 'NEAR',      emoji: '⬢'  },
  'Celo':              { name: 'Celo',      emoji: '🟢' },
  'Gnosis':            { name: 'Gnosis',    emoji: '🦉' },
};

const TOP_CHAINS = ['Ethereum', 'Tron', 'Solana'];

const REGIONS = [
  { id: undefined,         label: 'All'           },
  { id: 'North America',   label: 'North America' },
  { id: 'Asia',            label: 'Asia'          },
  { id: 'Europe',          label: 'Europe'        },
  { id: 'LatAM',           label: 'LatAM'         },
  { id: 'Africa',          label: 'Africa'        },
  { id: 'Oceania',         label: 'Oceania'       },
];

type SortField = 'price' | 'marketCap' | 'volume24h' | 'priceChange24h' | 'safety';

// ─── Coin shape after mapping from DB ─────────────────────────────────────────

type CoinStatus =
  | 'active'
  | 'low-volume'
  | 'dormant'
  | 'low-cap'
  | 'new-launch'
  | 'rwa-otc'
  | 'institutional'
  | 'deprecated';

interface Coin {
  id: string;
  name: string;
  ticker: string;
  slug: string;
  imageUrl: string | null;
  price: number;
  marketCap: number;
  volume24h: number;
  priceChangePercentage24h: number;
  backingType: string | null;
  targetCurrency: string | null;
  continent: string | null;
  blockchain: string[];
  regulatoryStatus: string | null;
  issuer: string | null;
  country: string | null;
  status: CoinStatus;
}

function mapDbCoin(raw: any): Coin {
  let chains: string[] = [];
  try {
    // marketData returns blockchain as string[] directly; other procedures return blockchains as a string
    const raw_bc = Array.isArray(raw.blockchain) ? raw.blockchain : raw.blockchains;
    if (Array.isArray(raw_bc)) {
      chains = raw_bc.map(String).filter(Boolean);
    } else if (typeof raw_bc === 'string' && raw_bc.startsWith('[')) {
      // JSON array string
      const parsed = JSON.parse(raw_bc);
      if (Array.isArray(parsed)) chains = parsed.map(String).filter(Boolean);
    } else if (typeof raw_bc === 'string' && raw_bc.includes(',')) {
      // Comma-separated string (from marketData procedure)
      chains = raw_bc.split(',').map((s: string) => s.trim()).filter(Boolean);
    } else if (typeof raw_bc === 'string' && raw_bc.length > 0) {
      chains = [raw_bc.trim()];
    }
  } catch {}

  // Server returns the post-mapped field name `targetCurrency`, not `pegCurrency`.
  const currency =
    cleanPegCurrency(raw.targetCurrency ?? raw.pegCurrency) ||
    deriveCurrencyFromTicker(raw.ticker);
  const continent = raw.continent || CURRENCY_TO_CONTINENT[currency] || null;
  // Server field is `coinGeckoId` (camelCase G), not `coingeckoId`.
  const coinGeckoId = raw.coinGeckoId || raw.coingeckoId || raw.ticker.toLowerCase();

  let imageUrl = raw.imageUrl || null;
  if (!imageUrl && coinGeckoId) {
    imageUrl = `https://assets.coingecko.com/coins/images/small/${coinGeckoId}.png`;
  }

  return {
    id: raw.id,
    name: raw.name,
    ticker: raw.ticker,
    slug: coinGeckoId,
    imageUrl,
    price: parseFloat(raw.price ?? '0') || 0,
    marketCap: parseFloat(raw.marketCap ?? '0') || 0,
    volume24h: parseFloat(raw.volume24h ?? '0') || 0,
    // Server's marketData procedure already mapped change24h → priceChangePercentage24h
    // via mapCoinToLiveData. Reading raw.change24h here returned undefined and
    // collapsed every row to 0% — breaking the table, the right rail movers,
    // and any client-side sort by 24h change. Read the mapped name.
    priceChangePercentage24h:
      Number(raw.priceChangePercentage24h ?? raw.change24h ?? 0) || 0,
    backingType: raw.backingType || null,
    targetCurrency: currency,
    continent,
    blockchain: chains,
    regulatoryStatus: raw.regulatoryStatus || null,
    issuer: raw.issuer || null,
    country: raw.country || null,
    status: (raw.status as CoinStatus) || 'active',
  };
}

// ─── Status badge ─────────────────────────────────────────────────────────────
// Tight color/label mapping shared by the table cell and the filter chips so
// both stay in sync if we add a status. Mirrors shared/stablecoin-status.ts.
const STATUS_META: Record<CoinStatus, { label: string; bg: string; fg: string; tooltip: string }> = {
  active:       { label: 'ACTIVE',     bg: '#e7faf0', fg: '#0a7b3b', tooltip: 'Trading normally with real market cap and volume.' },
  'rwa-otc':    { label: 'RWA / OTC',  bg: '#e8eef9', fg: '#1d3f87', tooltip: 'Institutional / RWA issuer — primary market only, no DEX volume expected.' },
  institutional:{ label: 'INSTITUTIONAL', bg: '#ede9fe', fg: '#5b21b6', tooltip: 'Regulated stablecoin tracked for completeness — no public on-chain market data (contract undisclosed, walled-garden, or pre-public-listing). Issuer + regulator shown; no price/mcap.' },
  'new-launch': { label: 'NEW',        bg: '#fff4dc', fg: '#a36100', tooltip: 'First seen in the last 14 days. Not enough history to judge yet.' },
  'low-volume': { label: 'LOW VOL',    bg: '#fff0e0', fg: '#a04400', tooltip: '24h volume under $10K. Watch closely — may be heading dormant.' },
  dormant:      { label: 'DORMANT',    bg: '#f1f1f1', fg: '#666666', tooltip: 'Has market cap but no real volume for 30+ days. Likely abandoned.' },
  'low-cap':    { label: 'LOW CAP',    bg: '#fdecec', fg: '#8a1d1d', tooltip: 'Market cap under $100K. Could be early, could be dust.' },
  deprecated:   { label: 'DEPRECATED', bg: '#3a1010', fg: '#ffd6d6', tooltip: 'Issuer wound down or this chain deployment is retired.' },
};

function StatusBadge({ status }: { status: CoinStatus }) {
  const m = STATUS_META[status];
  return (
    <span
      title={m.tooltip}
      className="inline-block font-mono text-[8px] font-bold tracking-widest px-1.5 py-0.5 uppercase select-none"
      style={{ backgroundColor: m.bg, color: m.fg }}
    >
      {m.label}
    </span>
  );
}

// ─── Table row (factored out to keep render tree readable) ───────────────────

// ─── Peg Health score from price deviation ────────────────────────────────────
function calcPegHealth(price: number, targetCurrency: string | null): number {
  // For non-USD pegged coins we can't easily compute deviation without a reference
  // price, so we return a neutral score. For USD-pegged coins, deviation from $1.00.
  if (!targetCurrency || targetCurrency === 'USD') {
    const dev = Math.abs(price - 1.0);
    // 0 bps = 100, 100 bps = 0
    const score = Math.max(0, Math.round(100 - dev * 10_000));
    return Math.min(100, score);
  }
  // For non-USD coins, use a simple heuristic: if price is within 2% of a round number, healthy
  return 75; // neutral for non-USD until we have reference prices
}

function PegHealthBar({ score }: { score: number }) {
  const color = score >= 85 ? '#00D26A' : score >= 60 ? '#f59e0b' : '#ef4444';
  return (
    <div className="flex items-center gap-2">
      <span className={`font-mono text-xs font-bold w-6 text-right`} style={{ color }}>{score}</span>
      <div className="w-16 h-1.5 bg-gray-200 overflow-hidden">
        <div className="h-full transition-all" style={{ width: `${score}%`, backgroundColor: color }} />
      </div>
    </div>
  );
}

function TableRow({
  coin,
  idx,
  checked,
  watched,
  licenseShort,
  getBackingLabel,
  formatPrice,
  formatLargeNumber,
  formatPercentChange,
  yieldInfo,
  sparkline7d,
  countryFlag,
  countryLabel,
  safetyGrade,
  onToggleCompare,
  onToggleWatchlist,
  onContextMenu,
}: {
  coin: Coin;
  idx: number;
  checked: boolean;
  watched: boolean;
  licenseShort: string;
  getBackingLabel: (bt: string | null) => string | null;
  formatPrice: (n: number | null | undefined) => string;
  formatLargeNumber: (n: number | null | undefined) => string;
  formatPercentChange: (n: number | null | undefined) => string;
  yieldInfo: { bestApy: number; medianApy?: number; topPool: { project: string; chain: string } | null; poolCount: number } | undefined;
  sparkline7d?: number[];
  countryFlag?: string;
  countryLabel?: string;
  safetyGrade?: SafetyGrade;
  onToggleCompare: () => void;
  onToggleWatchlist: () => void;
  onContextMenu: (x: number, y: number) => void;
}) {
  const longPress = useLongPress((e) => onContextMenu(e.clientX, e.clientY));
  const chains = coin.blockchain?.length ?? 0;
  const isLicensed = (() => {
    const s = (coin.regulatoryStatus || '').trim().toLowerCase();
    if (!s) return false;
    const unlicensedPatterns = ['none', 'not applicable', 'decentralized', 'no specific', 'no confirmed',
      'no license', 'no traditional', 'no central', 'no regulatory', 'no financial',
      'defi protocol', 'no issuer', 'not licensed', 'unregulated'];
    return !unlicensedPatterns.some(p => s.includes(p));
  })();
  const hasLicenseData = !!licenseShort;
  const pegHealth = calcPegHealth(coin.price, coin.targetCurrency);
  const backingLabel = getBackingLabel(coin.backingType);
  const backingStyle: Record<string, string> = {
    'Fiat':      'bg-gray-100 text-gray-700',
    'Crypto':    'bg-purple-50 text-purple-700',
    'Commodity': 'bg-amber-50 text-amber-700',
    'Algo':      'bg-orange-50 text-orange-700',
    'Hybrid':    'bg-gray-50 text-gray-600',
  };
  const primaryChain = coin.blockchain?.[0] || null;
  return (
    <tr
      className="border-b border-gray-100 hover:bg-gray-50 transition-colors group cursor-pointer"
      onContextMenu={(e) => { e.preventDefault(); onContextMenu(e.clientX, e.clientY); }}
      {...longPress}
    >
      {/* # */}
      <td className="px-2 py-1.5 w-8 align-middle">
        <div className="flex items-center gap-1">
          <input
            type="checkbox"
            checked={checked}
            onChange={onToggleCompare}
            className="h-3 w-3 accent-[#00D26A] cursor-pointer"
            aria-label={`Select ${coin.ticker} for comparison`}
          />
          <span className="font-mono text-[10px] text-gray-400">{idx}</span>
        </div>
      </td>
      {/* ASSET */}
      <td className="px-2 py-1.5 w-[160px] max-w-[160px]">
        <Link href={`/stablecoins/${coin.slug}`}>
          <div className="flex items-center gap-2">
            <StablecoinLogo
              imageUrl={coin.imageUrl}
              coingeckoId={coin.slug}
              name={coin.name}
              ticker={coin.ticker}
              size="sm"
              className="shrink-0"
            />
            <div className="min-w-0">
              <div className="font-mono font-bold text-[11px] truncate group-hover:text-[#00D26A] transition-colors flex items-center gap-1">
                {coin.ticker}
                {safetyGrade && safetyGrade !== 'UNRATED' && (
                  <span
                    title={`Safety grade ${safetyGrade}`}
                    className={`text-[8px] font-bold leading-none px-1 py-px border ${
                      safetyGrade === 'A' ? 'bg-[#00D26A] text-white border-[#00D26A]'
                      : safetyGrade === 'B' ? 'bg-[#5BB318] text-white border-[#5BB318]'
                      : safetyGrade === 'C' ? 'bg-[#F5A524] text-black border-[#F5A524]'
                      : 'bg-[#E5484D] text-white border-[#E5484D]'}`}
                  >{safetyGrade}</span>
                )}
                {coin.status && coin.status !== 'active' && <StatusBadge status={coin.status} />}
              </div>
              <div className="font-mono text-[9px] text-gray-400 truncate">{coin.name}</div>
            </div>
          </div>
        </Link>
      </td>

      {/* PEG */}
      <td className="px-2 py-1.5 w-12">
        <span className="font-mono text-[11px] font-bold text-gray-700">{coin.targetCurrency || '—'}</span>
      </td>
      {/* PRICE */}
      <td className="px-2 py-1.5 text-right w-20">
        <span className="font-mono text-[11px] font-medium">{formatPrice(coin.price)}</span>
      </td>
      {/* 1H */}
      <td className="px-2 py-1.5 text-right hidden xl:table-cell w-14">
        {(() => {
          const v = (coin as any).priceChangePercentage1h;
          if (v == null || v === 0) return <span className="font-mono text-[10px] text-gray-300">—</span>;
          return (
            <span className={`font-mono text-[10px] font-medium ${v > 0 ? 'text-[#00D26A]' : v < 0 ? 'text-red-500' : 'text-gray-400'}`}>
              {v > 0 ? '+' : ''}{v.toFixed(2)}%
            </span>
          );
        })()}
      </td>
      {/* 24H */}
      <td className="px-2 py-1.5 text-right w-14">
        <span className={`font-mono text-[10px] font-medium ${
          coin.priceChangePercentage24h > 0 ? 'text-[#00D26A]' :
          coin.priceChangePercentage24h < 0 ? 'text-red-500' : 'text-gray-400'
        }`}>
          {formatPercentChange(coin.priceChangePercentage24h)}
        </span>
      </td>
      {/* 7D */}
      <td className="px-2 py-1.5 text-right hidden lg:table-cell w-14">
        {(() => {
          const v = (coin as any).priceChangePercentage7d;
          if (v == null || v === 0) return <span className="font-mono text-[10px] text-gray-300">—</span>;
          return (
            <span className={`font-mono text-[10px] font-medium ${v > 0 ? 'text-[#00D26A]' : v < 0 ? 'text-red-500' : 'text-gray-400'}`}>
              {v > 0 ? '+' : ''}{v.toFixed(2)}%
            </span>
          );
        })()}
      </td>
      {/* MCAP */}
      <td className="px-2 py-1.5 text-right w-20">
        <span className="font-mono text-[11px]">{formatLargeNumber(coin.marketCap)}</span>
      </td>
      {/* VOL 24H */}
      <td className="px-2 py-1.5 text-right hidden md:table-cell w-20">
        <span className="font-mono text-[11px] text-gray-600">{formatLargeNumber(coin.volume24h)}</span>
      </td>
      {/* BACKING */}
      <td className="px-2 py-1.5 hidden md:table-cell w-20">
        {backingLabel ? (
          <span className={`font-mono text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 ${backingStyle[backingLabel] ?? 'bg-gray-100 text-gray-600'}`}>
            {backingLabel}
          </span>
        ) : <span className="text-gray-300 text-xs">—</span>}
      </td>
      {/* NETWORK */}
      <td className="px-2 py-1.5 hidden xl:table-cell w-20">
        <span className="font-mono text-[10px] text-gray-600 truncate">{primaryChain || '—'}</span>
      </td>
      {/* CHAINS */}
      <td className="px-2 py-1.5 text-center hidden xl:table-cell w-12">
        <span className="font-mono text-[10px] text-gray-600">{chains > 0 ? chains : '—'}</span>
      </td>
      {/* PEG HEALTH */}
      <td className="px-2 py-1.5 hidden xl:table-cell w-24">
        <PegHealthBar score={pegHealth} />
      </td>
      {/* STATUS */}
      <td className="px-2 py-1.5 hidden 2xl:table-cell w-20">
        {hasLicenseData ? (
          <span className={`inline-block font-mono text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 ${
            isLicensed
              ? 'bg-[#00D26A]/10 text-[#00D26A] border border-[#00D26A]/30'
              : 'bg-gray-100 text-gray-500 border border-gray-200'
          }`} title={coin.regulatoryStatus ?? ''}>
            {isLicensed ? 'Licensed' : 'Unlicensed'}
          </span>
        ) : (
          <span className="text-gray-300 text-xs">—</span>
        )}
      </td>
      {/* 7D CHART */}
      <td className="px-2 py-1.5 w-20">
        {(() => {
          const rawHistory: number[] = sparkline7d && sparkline7d.length > 1 ? sparkline7d : ((coin as any).priceHistory7d || []);
          if (rawHistory.length < 2) return <span className="font-mono text-xs text-gray-300">—</span>;
          // Downsample to 50 pts so the line stays crisp at 80px width
          const MAX_T = 50;
          const history = rawHistory.length > MAX_T
            ? Array.from({ length: MAX_T }, (_, i) => rawHistory[Math.round(i * (rawHistory.length - 1) / (MAX_T - 1))])
            : rawHistory;
          const min = Math.min(...history);
          const max = Math.max(...history);
          const range = max - min || 0.0001;
          const w = 80, h = 28, pad = 2;
          const coords = history.map((v, i) => ({
            x: (i / (history.length - 1)) * w,
            y: h - pad - ((v - min) / range) * (h - pad * 2),
          }));
          const d = coords.reduce((acc, pt, i) => {
            if (i === 0) return `M ${pt.x.toFixed(1)},${pt.y.toFixed(1)}`;
            const prev = coords[i - 1];
            const cpx = (prev.x + pt.x) / 2;
            return acc + ` C ${cpx.toFixed(1)},${prev.y.toFixed(1)} ${cpx.toFixed(1)},${pt.y.toFixed(1)} ${pt.x.toFixed(1)},${pt.y.toFixed(1)}`;
          }, '');
          const isUp = history[history.length - 1] >= history[0];
          return (
            <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} className="overflow-visible">
              <path d={d} fill="none" stroke={isUp ? '#00D26A' : '#ef4444'} strokeWidth="1" strokeLinejoin="round" strokeLinecap="round" />
            </svg>
          );
        })()}
      </td>
      {/* Watchlist */}
      <td className="px-2 py-1.5 w-8">
        <button onClick={onToggleWatchlist} className="p-1 hover:bg-gray-100 transition-colors" aria-label={watched ? `Remove ${coin.ticker} from watchlist` : `Add ${coin.ticker} to watchlist`}>
          <Star className={`h-3.5 w-3.5 ${watched ? 'fill-yellow-400 text-yellow-400' : 'text-gray-300 group-hover:text-gray-400'}`} />
        </button>
      </td>
    </tr>
  );
}

// ─── Main component ────────────────────────────────────────────────────────────

export default function Stablecoins() {
  // 2026-05-26: On phone viewports (<=640px) render the Direction C mobile
  // experience instead of the desktop table/cards layout. The mobile page
  // uses the same tRPC procedures (no backend changes) and presents the
  // catalogue in the native-app-style designed by the mobile handoff in
  // /Users/josh/Desktop/stablecoinintel mobile latest/. Desktop is unchanged.
  const [isMobile, setIsMobile] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.matchMedia('(max-width: 640px)').matches;
  });
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mql = window.matchMedia('(max-width: 640px)');
    const onChange = (e: MediaQueryListEvent) => setIsMobile(e.matches);
    mql.addEventListener('change', onChange);
    return () => mql.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    const url = 'https://example.com/stablecoins';
    const description = 'Track 570+ stablecoins with real-time prices, market cap, volume, and peg monitoring across all chains.';
    updateSEO({
      title: 'Stablecoin Tracker - Real-Time Prices & Market Data | Stablecoin Intelligence',
      description,
      keywords: 'stablecoin tracker, USDC price, USDT price, stablecoin list, crypto prices, peg monitoring',
      url,
      type: 'website',
    });
    addStructuredData([
      getCollectionPageSchema({
        name: 'Stablecoin Intelligence Platform',
        description,
        url,
      }),
      getFAQSchema([
        {
          question: 'What is the safest stablecoin?',
          answer: 'Safety depends on reserves, regulation, and transparency. USDC (Circle) and USDP (Paxos) hold 1:1 reserves in U.S. regulated banks with monthly attestations. USDT (Tether) is the largest by mcap but historically less regulated. Stablecoin Intelligence tracks reserve quality, attestation freshness, and licensing for every stablecoin.',
        },
        {
          question: 'How do stablecoins maintain their peg?',
          answer: 'Fiat-backed stablecoins (USDC, USDT) hold 1:1 reserves of dollars and short-duration Treasuries. Crypto-backed stablecoins (DAI, LUSD) hold over-collateralised crypto. Algorithmic stablecoins use protocol mechanisms — these are higher-risk after the UST/Luna collapse.',
        },
        {
          question: 'What is the difference between USDC and USDT?',
          answer: 'USDC is issued by Circle, a U.S. regulated company with monthly attestations from Deloitte. USDT is issued by Tether, headquartered in El Salvador, with less detailed reserve reporting. USDT has higher trading volume; USDC has historically been preferred by institutions for regulatory clarity.',
        },
        {
          question: 'Can stablecoins lose their peg?',
          answer: 'Yes. USDC briefly dropped to $0.87 during the March 2023 SVB crisis. UST collapsed to near zero in May 2022. Stablecoin Intelligence tracks live peg deviation in basis points for every stablecoin we cover, so users can monitor depeg risk in real time.',
        },
        {
          question: 'Where can I earn yield on stablecoins?',
          answer: 'On-chain DeFi protocols like Aave, Compound, and Morpho offer variable yield on USDC, USDT, and DAI deposits. Tokenised money market funds like BUIDL and USDY offer Treasury-bill yields through a regulated wrapper. Stablecoin Intelligence surfaces median APY across the major on-chain lending and money-market pools per stablecoin.',
        },
      ]),
      getBreadcrumbSchema([
        { name: 'Stablecoin Intelligence', url: 'https://example.com' },
        { name: 'Stablecoins', url },
      ]),
      getOrganizationSchema(),
      getStablecoinDatasetSchema(),
    ]);
  }, []);

  // Read URL params, decoded into the full filter state
  const initial = useMemo<StablecoinFilterState>(() =>
    decodeFilters(typeof window !== 'undefined' ? window.location.search : '')
  , []);

  const [regionFilter, setRegionFilter]         = useState<string | undefined>(initial.region);
  const [submitStablecoinOpen, setSubmitStablecoinOpen] = useState(false);
  const [currencyFilter, setCurrencyFilter]     = useState<string | undefined>(initial.currency);
  const [blockchainFilter, setBlockchainFilter] = useState<string | undefined>(initial.network);
  const [backingFilter, setBackingFilter]       = useState<string | undefined>(initial.backing);
  const [licensedFilter, setLicensedFilter]     = useState<string | undefined>(initial.license);
  const [yieldMin, setYieldMin]                 = useState<number | undefined>(initial.yieldMin);
  const [mcapMin, setMcapMin]                   = useState<number | undefined>(initial.mcapMin);
  const [pegDevMaxBps, setPegDevMaxBps]         = useState<number | undefined>(initial.pegDevMaxBps);
  const [watchlistOnly, setWatchlistOnly]       = useState<boolean>(!!initial.watchlistOnly);
  // Status filter (multi-select). Empty/undefined = show everything.
  // Default shows everything except "deprecated" — those are explicitly
  // dead and clutter the directory; users can opt back in via the chip.
  const DEFAULT_VISIBLE_STATUSES: CoinStatus[] = ['active', 'rwa-otc', 'institutional', 'new-launch', 'low-volume', 'dormant', 'low-cap'];
  const [statusFilter, setStatusFilter]         = useState<Set<CoinStatus>>(new Set(DEFAULT_VISIBLE_STATUSES));
  // Kept only because some legacy refs still exist; honoured by the
  // server as "include dormant in marketData" — we always pass true now
  // since the client filters by status.
  const [showDormant, setShowDormant]           = useState<boolean>(true);
  const [filterOpen, setFilterOpen]             = useState(false);
  const filterRef = useRef<HTMLDivElement>(null);
  // The filter popover is a custom {open && <div>} (not a Radix Popover), so
  // dismissal isn't free: close it on Escape or an outside click. Without this,
  // keyboard users couldn't close it at all and a stray click left it stuck open.
  useEffect(() => {
    if (!filterOpen) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setFilterOpen(false); };
    const onDown = (e: MouseEvent) => {
      if (filterRef.current && !filterRef.current.contains(e.target as Node)) setFilterOpen(false);
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onDown);
    return () => { document.removeEventListener('keydown', onKey); document.removeEventListener('mousedown', onDown); };
  }, [filterOpen]);
  const [sortField, setSortField]               = useState<SortField>((initial.sortField as SortField) ?? 'marketCap');
  const [sortOrder, setSortOrder]               = useState<'asc' | 'desc'>(initial.sortOrder ?? 'desc');
  const watchlistApi                            = useWatchlist();
  const watchlist                                = watchlistApi.items;
  // 2026-05-27: "cards" view retired entirely. Per Josh:
  //   "i wanan remove cards, but i dont wanna kill this url cause some
  //    poepl still link to it. but i want all to be tables right..
  //    we shouldnt even have cards. whether in desktop or monbiule right.."
  //
  // The mobile experience (phone devices) is the dedicated
  // MobileStablecoinsPage (PR #81), not a cards grid. Phones don't fall
  // through this resolver; we render <MobileStablecoinsPage/> upstream
  // before this state initialises (see the isMobile early return above).
  //
  // Existing URLs like ?v=cards stay reachable but silently fall through
  // to the table layout. Stale localStorage "cards" entries are migrated
  // to "table" on first read so users don't get stuck on the dead view.
  const [viewMode, setViewMode]                 = useState<StablecoinViewMode>(() => {
    if (typeof window === "undefined") return "table";
    const requested = initial.view ?? (localStorage.getItem("stablecoinintel:stablecoins-view") as StablecoinViewMode | null);
    if (requested === "minicharts") return "minicharts";
    // Anything else (including legacy "cards") → table
    return "table";
  });
  useEffect(() => {
    if (typeof window !== "undefined") {
      // Only persist surviving modes — never re-write "cards".
      const safe: StablecoinViewMode = viewMode === "minicharts" ? "minicharts" : "table";
      localStorage.setItem("stablecoinintel:stablecoins-view", safe);
    }
  }, [viewMode]);
  const [searchQuery, setSearchQuery]           = useState(initial.search ?? '');
  const [currentPage, setCurrentPage]           = useState(1);
  const [moreOpen, setMoreOpen]                 = useState(false);
  const [currencyOpen, setCurrencyOpen]         = useState(false);
  const itemsPerPage = 50;

  // Compare selection
  const [compareIds, setCompareIds] = useState<string[]>([]);

  // Context menu
  const [ctx, setCtx] = useState<{ target: ContextMenuTarget; x: number; y: number } | null>(null);

  // Sync filters → URL
  useEffect(() => {
    syncFiltersToUrl({
      region: regionFilter,
      currency: currencyFilter,
      network: blockchainFilter,
      backing: backingFilter,
      license: licensedFilter,
      yieldMin,
      mcapMin,
      pegDevMaxBps,
      sortField,
      sortOrder,
      view: viewMode,
      watchlistOnly: watchlistOnly || undefined,
      search: searchQuery || undefined,
    });
  }, [regionFilter, currencyFilter, blockchainFilter, backingFilter, licensedFilter, yieldMin, mcapMin, pegDevMaxBps, sortField, sortOrder, viewMode, watchlistOnly, searchQuery]);

  // Reset page when filters change
  useEffect(() => { setCurrentPage(1); }, [regionFilter, currencyFilter, blockchainFilter, backingFilter, licensedFilter, yieldMin, mcapMin, pegDevMaxBps, watchlistOnly, sortField, sortOrder, searchQuery]);

  // ── Data fetching ──────────────────────────────────────────────────────────
  // Fetch ALL stablecoins ONCE — no filter params sent to server.
  // All filtering is done client-side so changing region/chain is instant.

  // Yields by ticker (best APY across all DefiLlama stablecoin pools). Refreshes
  // every 30 min on the server; we just consume the cached snapshot.
  const { data: yieldsByTicker } = trpc.stablecoins.getYields.useQuery(undefined, {
    staleTime: 30 * 60 * 1000,
    refetchInterval: 30 * 60 * 1000,
  });

  // Safety grades per coin (from the /safety ranking) — shown as a chip in the
  // ASSET cell so the directory answers "is it safe?" at a glance.
  const { data: safetyRankData } = trpc.stablecoins.safetyRanked.useQuery(undefined, {
    staleTime: 60 * 60 * 1000,
  });
  const safetyGradeByTicker = useMemo(() => {
    const m = new Map<string, SafetyGrade>();
    for (const c of safetyRankData?.coins ?? []) m.set(c.ticker.toUpperCase(), c.grade);
    return m;
  }, [safetyRankData]);
  // Overall 0–100 score per ticker — drives the "Safety" sort option.
  const safetyScoreByTicker = useMemo(() => {
    const m = new Map<string, number>();
    for (const c of safetyRankData?.coins ?? []) if (c.overall != null) m.set(c.ticker.toUpperCase(), c.overall);
    return m;
  }, [safetyRankData]);

  const { data: marketData, isLoading, isFetching, dataUpdatedAt, refetch: refetchMarketData } = trpc.stablecoins.marketData.useQuery(
    {
      // No continent/blockchain/search sent — fetch everything, filter client-side
      sortBy: 'marketCap',
      sortOrder: 'desc',
      page: 1,
      limit: 1000,
      // Always pull every status from the server — client picks what to
      // show via `statusFilter`. The legacy includeDormant flag is kept
      // truthy to defeat the back-compat dormant-hide on the server.
      includeDormant: true,
    },
    {
      // Stablecoin prices barely move off $1 and the server only syncs market
      // data every 15 min, so re-pulling the full ~500KB catalogue every 2 min
      // was wasted bandwidth/CPU. Poll every 5 min; treat as fresh for 5 min.
      refetchInterval: 300_000,
      staleTime: 300_000,
      // keepPreviousData: keep showing last known data during background revalidation (prevents flicker)
      placeholderData: keepPreviousData,
    }
  );

  const { pull: ptrPull, refreshing: ptrRefreshing } = useMobilePullToRefresh({
    onRefresh: async () => {
      await refetchMarketData();
    },
  });

  // ── All coins (no filter applied yet) ─────────────────────────────────────

  const allCoins = useMemo<Coin[]>(() => {
    if (!marketData?.stablecoins) return [];
    return marketData.stablecoins.map(c => mapDbCoin(c));
  }, [marketData]);

  // Refresh SEO meta description with the live count once data lands. Initial
  // mount uses a static "570+" string so meta is set before data arrives.
  useEffect(() => {
    if (allCoins.length === 0) return;
    updateSEO({
      title: 'Stablecoin Tracker - Real-Time Prices & Market Data | Stablecoin Intelligence',
      description: `Track ${allCoins.length} stablecoins with real-time prices, market cap, volume, and peg monitoring across all chains.`,
      keywords: 'stablecoin tracker, USDC price, USDT price, stablecoin list, crypto prices, peg monitoring',
      url: 'https://example.com/stablecoins',
      type: 'website',
    });
  }, [allCoins.length]);

  // ── Client-side filtering (instant, no server round-trip) ─────────────────

  // Status filter runs first so every downstream count (regional, backing,
  // licensed, watchlist) reflects the user's status selection.
  const statusFilteredAll = useMemo(() => {
    if (statusFilter.size === 0) return allCoins; // empty set = show all
    return allCoins.filter(c => statusFilter.has(c.status));
  }, [allCoins, statusFilter]);

  const regionFiltered = useMemo(() => {
    if (!regionFilter) return statusFilteredAll;
    const filterValues = regionFilter === 'LatAM' ? ['LatAM', 'South America'] : [regionFilter];
    return statusFilteredAll.filter(c => c.continent && filterValues.includes(c.continent));
  }, [statusFilteredAll, regionFilter]);

  const currencyFiltered = useMemo(() => {
    if (!currencyFilter) return regionFiltered;
    return regionFiltered.filter(c => c.targetCurrency === currencyFilter);
  }, [regionFiltered, currencyFilter]);

  const chainFiltered = useMemo(() => {
    if (!blockchainFilter) return currencyFiltered;
    return currencyFiltered.filter(c =>
      c.blockchain.some(ch => ch.toLowerCase().includes(blockchainFilter.toLowerCase()))
    );
  }, [currencyFiltered, blockchainFilter]);

  const backingFiltered = useMemo(() => {
    if (!backingFilter) return chainFiltered;
    return chainFiltered.filter(c => c.backingType?.toLowerCase().includes(backingFilter.toLowerCase()));
  }, [chainFiltered, backingFilter]);

  const UNLICENSED_PATTERNS_FILTER = [
    'none', 'not applicable', 'decentralized', 'no specific', 'no confirmed',
    'no license', 'no traditional', 'no central', 'no regulatory', 'no financial',
    'defi protocol', 'no issuer', 'not licensed', 'unregulated'
  ];

  const licensedFiltered = useMemo(() => {
    if (!licensedFilter) return backingFiltered;
    return backingFiltered.filter(c => {
      const s = (c.regulatoryStatus || '').trim();
      const sLower = s.toLowerCase();
      const isEmpty = s.length === 0;
      const isSandbox = sLower.includes('sandbox') || sLower.includes('pilot');
      const isUnlicensed = isEmpty || UNLICENSED_PATTERNS_FILTER.some(p => sLower.includes(p));
      if (licensedFilter === 'licensed') return !isUnlicensed && !isSandbox;
      if (licensedFilter === 'unlicensed') return isUnlicensed;
      return true;
    });
  }, [backingFiltered, licensedFilter]);

  // Range-based filters layered on top of the categorical filters above.
  const rangeFiltered = useMemo(() => {
    let list = licensedFiltered;
    if (yieldMin !== undefined) {
      list = list.filter(c => {
        const y = (yieldsByTicker as Record<string, any> | undefined)?.[c.ticker?.toUpperCase()];
        const apy = y?.medianApy ?? y?.bestApy ?? 0;
        return apy >= yieldMin;
      });
    }
    if (mcapMin !== undefined) {
      list = list.filter(c => c.marketCap >= mcapMin);
    }
    if (pegDevMaxBps !== undefined) {
      list = list.filter(c => Math.abs(c.price - 1.0) * 10_000 <= pegDevMaxBps);
    }
    if (watchlistOnly) {
      list = list.filter(c => watchlistApi.has(c.id));
    }
    return list;
  }, [licensedFiltered, yieldMin, mcapMin, pegDevMaxBps, watchlistOnly, yieldsByTicker, watchlistApi]);

  // Search + sort
  const sorted = useMemo(() => {
    let list = [...rangeFiltered];
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      list = list.filter(c => c.name.toLowerCase().includes(q) || c.ticker.toLowerCase().includes(q));
    }
    list.sort((a, b) => {
      let diff = 0;
      if (sortField === 'price')          diff = a.price - b.price;
      else if (sortField === 'marketCap') diff = a.marketCap - b.marketCap;
      else if (sortField === 'volume24h') diff = a.volume24h - b.volume24h;
      else if (sortField === 'safety')    diff = (safetyScoreByTicker.get(a.ticker.toUpperCase()) ?? -1) - (safetyScoreByTicker.get(b.ticker.toUpperCase()) ?? -1);
      else                                diff = a.priceChangePercentage24h - b.priceChangePercentage24h;
      return sortOrder === 'asc' ? diff : -diff;
    });
    return list;
  }, [rangeFiltered, searchQuery, sortField, sortOrder, safetyScoreByTicker]);

  // ── Region divider: when a region filter is active, show regional matches first
  // then a divider row, then global matches (coins not in the region) sorted by mcap.
  // This mirrors the reference design's "End of [Region] results · also matching globally" pattern.
  const globalMatches = useMemo(() => {
    if (!regionFilter) return [];
    const filterValues = regionFilter === 'LatAM' ? ['LatAM', 'South America'] : [regionFilter];
    // Apply all non-region filters to the full coin set, then exclude the regional ones
    let list = allCoins.filter(c => !c.continent || !filterValues.includes(c.continent));
    if (currencyFilter) list = list.filter(c => c.targetCurrency === currencyFilter);
    if (blockchainFilter) list = list.filter(c => c.blockchain.some(ch => ch.toLowerCase().includes(blockchainFilter.toLowerCase())));
    if (backingFilter) list = list.filter(c => c.backingType?.toLowerCase().includes(backingFilter.toLowerCase()));
    if (licensedFilter) {
      list = list.filter(c => {
        const s = (c.regulatoryStatus || '').trim();
        const sLower = s.toLowerCase();
        const isEmpty = s.length === 0;
        const isSandbox = sLower.includes('sandbox') || sLower.includes('pilot');
        const isUnlicensed = isEmpty || UNLICENSED_PATTERNS_FILTER.some(p => sLower.includes(p));
        if (licensedFilter === 'licensed') return !isUnlicensed && !isSandbox;
        if (licensedFilter === 'unlicensed') return isUnlicensed;
        return true;
      });
    }
    if (watchlistOnly) list = list.filter(c => watchlistApi.has(c.id));
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      list = list.filter(c => c.name.toLowerCase().includes(q) || c.ticker.toLowerCase().includes(q));
    }
    list.sort((a, b) => b.marketCap - a.marketCap);
    return list.slice(0, 20); // top 20 global matches
  }, [regionFilter, allCoins, currencyFilter, blockchainFilter, backingFilter, licensedFilter, watchlistOnly, searchQuery, watchlistApi]);

  const totalPages = Math.ceil(sorted.length / itemsPerPage);
  const startIndex = (currentPage - 1) * itemsPerPage;
  const paginated  = useMemo(() => sorted.slice(startIndex, startIndex + itemsPerPage), [sorted, startIndex]);

  // Sparklines for the current page — fetched lazily per page to keep the initial payload small
  const pageTickersStable = useMemo(
    () => paginated.map(c => c.ticker).sort().join(','),
    [paginated]
  );
  const pageTickers = useMemo(
    () => paginated.map(c => c.ticker),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [pageTickersStable]
  );
  const { data: sparklineMap } = trpc.stablecoins.getSparklineBatch.useQuery(
    { tickers: pageTickers },
    { staleTime: 5 * 60 * 1000, enabled: pageTickers.length > 0 }
  );

  // ── Stats derived from filtered coins ─────────────────────────────────────

  // 2026-05-26: bucket every coin into either Fiat or Crypto, with label
  // normalisation. Previously only `fiat` and `crypto` substring matches
  // were counted; TBILL_BACKED, "Tokenized Treasury", Algorithmic, NULL
  // backing all dropped through and the Fiat+Crypto badges visibly
  // undercounted the TOTAL STABLECOINS tile by 70+ rows.
  //   T-bill / Treasury backed are USD-equivalent → Fiat bucket.
  //   Algorithmic / hybrid → Crypto bucket (anything not 1:1 fiat-redeemable).
  //   NULL / UNKNOWN → Fiat by convention (default catalogue assumption).
  // Commodity stays excluded by policy (always 0 — gold/silver are not stables).
  const backingCounts = useMemo(() => {
    let fiat = 0, crypto = 0;
    for (const c of backingFiltered) {
      const bt = (c.backingType || '').toLowerCase();
      if (!bt) { fiat++; continue; }
      if (bt.includes('crypto')) { crypto++; continue; }
      if (bt.includes('algorithmic') || bt.includes('algo')) { crypto++; continue; }
      if (bt.includes('hybrid')) { crypto++; continue; }
      // Everything else (fiat / tbill / treasury / unknown) → Fiat
      fiat++;
    }
    return { fiat, crypto };
  }, [backingFiltered]);

  const regulatoryCounts = useMemo(() => {
    let licensed = 0, sandbox = 0, unlicensed = 0;
    const UNLICENSED_PATTERNS = [
      'none', 'not applicable', 'decentralized', 'no specific', 'no confirmed',
      'no license', 'no traditional', 'no central', 'no regulatory', 'no financial',
      'defi protocol', 'no issuer', 'not licensed', 'unregulated'
    ];
    licensedFiltered.forEach(c => {
      const s = (c.regulatoryStatus || '').trim();
      if (s.length === 0) { unlicensed++; return; }
      const sLower = s.toLowerCase();
      if (sLower.includes('sandbox') || sLower.includes('pilot')) { sandbox++; return; }
      const isUnlicensed = UNLICENSED_PATTERNS.some(p => sLower.includes(p));
      if (isUnlicensed) unlicensed++;
      else licensed++;
    });
    return { licensed, sandbox, unlicensed };
  }, [licensedFiltered]);


  // ── Chain filter pills ─────────────────────────────────────────────────────

  const { top3Chains, moreChains } = useMemo(() => {
    const volumeByChain: Record<string, number> = {};
    for (const coin of allCoins) {
      const volume = coin.volume24h || 0;
      if (!volume || !coin.blockchain.length) continue;
      const known = coin.blockchain.filter(c => CHAIN_METADATA[c]);
      if (!known.length) continue;
      const share = volume / known.length;
      known.forEach(ch => { volumeByChain[ch] = (volumeByChain[ch] || 0) + share; });
    }
    const pinned = TOP_CHAINS.filter(c => CHAIN_METADATA[c]);
    const rest   = Object.keys(CHAIN_METADATA)
      .filter(c => !pinned.includes(c))
      .sort((a, b) => (volumeByChain[b] || 0) - (volumeByChain[a] || 0));
    return { top3Chains: pinned, moreChains: rest };
  }, [allCoins]);

  const isMoreSelected    = Boolean(blockchainFilter && moreChains.includes(blockchainFilter));
  const selectedMoreChain = isMoreSelected ? blockchainFilter : undefined;

  // ── Available currencies (derived from loaded coins, sorted by market cap) ──
  const availableCurrencies = useMemo(() => {
    const mcapByCurrency: Record<string, number> = {};
    const countByCurrency: Record<string, number> = {};
    for (const coin of allCoins) {
      const cur = coin.targetCurrency;
      if (!cur) continue;
      mcapByCurrency[cur] = (mcapByCurrency[cur] || 0) + (coin.marketCap || 0);
      countByCurrency[cur] = (countByCurrency[cur] || 0) + 1;
    }
    return Object.keys(mcapByCurrency)
      .sort((a, b) => (mcapByCurrency[b] || 0) - (mcapByCurrency[a] || 0))
      .map(cur => ({ currency: cur, count: countByCurrency[cur] || 0, mcap: mcapByCurrency[cur] || 0 }));
  }, [allCoins]);

  // ── Region counts (for pills) ──────────────────────────────────────────────
  const regionCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const coin of allCoins) {
      const c = coin.continent || 'Unknown';
      counts[c] = (counts[c] || 0) + 1;
    }
    return counts;
  }, [allCoins]);

  // ── Sorting ────────────────────────────────────────────────────────────────

  const handleSort = useCallback((field: SortField) => {
    if (sortField === field) setSortOrder(o => o === 'asc' ? 'desc' : 'asc');
    else { setSortField(field); setSortOrder('desc'); }
  }, [sortField]);

  const SortIcon = ({ field }: { field: SortField }) => {
    if (sortField !== field) return <ArrowUpDown className="h-4 w-4 opacity-40" />;
    return sortOrder === 'asc' ? <ArrowUp className="h-4 w-4" /> : <ArrowDown className="h-4 w-4" />;
  };

  // Conveys the live sort state of a column to assistive tech (the <th>s below
  // also get tabIndex + an Enter/Space handler so they're keyboard-operable —
  // before, onClick-only headers couldn't be sorted without a mouse).
  const ariaSortFor = (field: SortField): 'ascending' | 'descending' | 'none' =>
    sortField === field ? (sortOrder === 'asc' ? 'ascending' : 'descending') : 'none';

  const getBackingLabel = (bt: string | null) => {
    if (!bt) return null;
    const t = bt.toLowerCase();
    if (t.includes('fiat'))      return 'Fiat';
    if (t.includes('crypto'))    return 'Crypto';
    if (t.includes('commodity')) return 'Commodity';
    if (t.includes('algo'))      return 'Algo';
    if (t.includes('hybrid'))    return 'Hybrid';
    return null;
  };

  // ── Last updated display ───────────────────────────────────────────────────
    const lastUpdatedTime = dataUpdatedAt
    ? new Date(dataUpdatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    : null;

  // ── Country display from continent/country ────────────────────────────────
  function countryDisplay(coin: Coin): { flag: string; label: string } {
    const country = (coin.country || '').trim();
    const continent = (coin.continent || '').trim();

    // Known country → flag mappings
        const FLAGS: Record<string, string> = {
      'USA': '🇺🇸', 'United States': '🇺🇸', 'US': '🇺🇸',
      'BVI': '🇻🇬', 'British Virgin Islands': '🇻🇬',
      'HKG': '🇭🇰', 'Hong Kong': '🇭🇰', 'HK': '🇭🇰',
      'SGP': '🇸🇬', 'Singapore': '🇸🇬', 'SG': '🇸🇬',
      'UK': '🇬🇧', 'United Kingdom': '🇬🇧', 'GBR': '🇬🇧',
      'EU': '🇪🇺', 'EUR': '🇪🇺',
      'CHE': '🇨🇭', 'Switzerland': '🇨🇭',
      'CYM': '🇰🇾', 'Cayman Islands': '🇰🇾',
      'JPN': '🇯🇵', 'Japan': '🇯🇵',
      'AUS': '🇦🇺', 'Australia': '🇦🇺',
      'CAN': '🇨🇦', 'Canada': '🇨🇦',
      'UAE': '🇦🇪', 'United Arab Emirates': '🇦🇪',
      'Indonesia': '🇮🇩', 'IDN': '🇮🇩',
      'Philippines': '🇵🇭', 'PHL': '🇵🇭',
      'Brazil': '🇧🇷', 'BRA': '🇧🇷',
      'Mexico': '🇲🇽', 'MEX': '🇲🇽',
      'El Salvador': '🇸🇻', 'SLV': '🇸🇻',
    };
    // Continent abbreviations and flags
    const CONTINENT_FLAGS: Record<string, string> = {
      'North America': '🌎', 'South America': '🌎', 'LatAM': '🌎',
      'Europe': '🌍', 'Africa': '🌍',
      'Asia': '🌏', 'Oceania': '🌏',
      'Global': '🌐',
    };
    const CONTINENT_SHORT: Record<string, string> = {
      'North America': 'N. America', 'South America': 'S. America', 'LatAM': 'LatAM',
      'Europe': 'Europe', 'Africa': 'Africa', 'Asia': 'Asia', 'Oceania': 'Oceania', 'Global': 'Global',
    };
    const label = country || continent;
    const isDecentralised = ['decentralized', 'decentralised', 'defi', 'global', 'global/decentralized'].some(
      p => label.toLowerCase().includes(p)
    );
    if (isDecentralised) return { flag: '⊙', label: 'Decentralised' };
    if (country) {
      const flag = FLAGS[country] || '';
      const short = country.length <= 3 ? country.toUpperCase() : country;
      return { flag, label: short };
    }
    // Fall back to continent
    const flag = CONTINENT_FLAGS[continent] || '';
    const short = CONTINENT_SHORT[continent] || continent || '—';
    return { flag, label: short };
  }

  // ─── Render ────────────────────────────────────────────────────────────────

  // On phone viewports, switch entirely to the Direction C mobile page.
  // This early return MUST come after every hook above (rules of hooks).
  if (isMobile) {
    return <MobileStablecoinsPage/>;
  }

  return (
    <div
      className="min-h-screen bg-white"
      style={{ transform: ptrPull ? `translateY(${ptrPull}px)` : undefined, transition: ptrPull ? "none" : "transform 200ms" }}
    >
      <StablecoinTicker />
      <Header />
      <h1 className="sr-only">Stablecoin Tracker — live prices, market cap, 24h volume and peg data for 500+ stablecoins</h1>
      {(ptrPull > 0 || ptrRefreshing) && (
        <div className="sm:hidden fixed top-[53px] left-0 right-0 z-40 flex items-center justify-center pointer-events-none">
          <div className="bg-black text-white text-[11px] font-bold tracking-widest uppercase px-3 py-1.5 mt-1">
            {ptrRefreshing ? "Refreshing" : ptrPull >= 70 ? "Release to refresh" : "Pull to refresh"}
          </div>
        </div>
      )}

      {/* Lens row — reach every dissection from the directory hub. Carries the
          fixed-header offset; essential on mobile where the nav dropdown is absent. */}
      <div className="bg-[#fafafa] border-b border-black/10 pt-[53px]">
        <div className="container py-2 flex items-center gap-x-4 sm:gap-x-5 overflow-x-auto whitespace-nowrap text-[11px] font-bold uppercase tracking-wide">
          <span className="text-gray-400 shrink-0">Browse by</span>
          <Link href="/safety" className="text-gray-600 hover:text-[#00D26A] transition shrink-0">Safety</Link>
          <Link href="/chains" className="text-gray-600 hover:text-[#00D26A] transition shrink-0">Chain</Link>
          <Link href="/currencies" className="text-gray-600 hover:text-[#00D26A] transition shrink-0">Currency</Link>
          <Link href="/yield" className="text-gray-600 hover:text-[#00D26A] transition shrink-0">Yield</Link>
          <Link href="/backing" className="text-gray-600 hover:text-[#00D26A] transition shrink-0">Backing</Link>
          <span className="text-black/20 shrink-0">|</span>
          <Link href="/market" className="text-gray-600 hover:text-[#00D26A] transition shrink-0">Market Intelligence →</Link>
        </div>
      </div>

            {/* ── SECTION 5: Filter Bar ─────────────────────────────────────────── */}
      <div className="bg-[#f4f4f2] border-b border-black/10 sticky top-[53px] z-30">
        <div className="container py-2">
          <div className="flex items-center gap-2">
            {/* FILTER button */}
            {(() => {
              const statusFilterNarrowed =
                statusFilter.size > 0 && statusFilter.size < (Object.keys(STATUS_META).length);
              const activeCount =
                [blockchainFilter, currencyFilter, backingFilter, licensedFilter].filter(Boolean).length +
                (statusFilterNarrowed ? 1 : 0);
              return (
                <div className="relative" ref={filterRef}>
                  <button
                    onClick={() => setFilterOpen(o => !o)}
                    aria-expanded={filterOpen}
                    aria-haspopup="true"
                    className={`h-9 px-3 border border-black/30 font-mono text-[11px] font-bold uppercase flex items-center gap-1.5 transition-all ${
                      activeCount > 0 ? 'bg-[#00D26A] text-white border-[#00D26A]' : 'bg-white text-gray-700 hover:bg-gray-50'
                    }`}
                  >
                    <SlidersHorizontal size={13} />
                    FILTER
                    {activeCount > 0 && <span className="ml-0.5 bg-white/30 text-white text-[9px] px-1 font-bold">{activeCount}</span>}
                    <ChevronDown size={12} className={`transition-transform ${filterOpen ? 'rotate-180' : ''}`} />
                  </button>

                  {filterOpen && (
                    <div className="absolute top-full left-0 mt-1 bg-white border border-black/20 shadow-md z-50 w-[340px] p-3 space-y-3">
                      {/* Backing filter */}
                      <div>
                        <div className="font-mono text-[9px] uppercase tracking-widest text-gray-400 mb-1.5">Backing</div>
                        <div className="flex flex-wrap gap-1">
                          {['Fiat', 'Crypto', 'Commodity', 'Algo', 'Hybrid'].map(b => (
                            <button
                              key={b}
                              onClick={() => setBackingFilter(backingFilter === b.toLowerCase() ? undefined : b.toLowerCase())}
                              className={`font-mono text-[10px] px-2 py-0.5 border border-black/30 ${backingFilter === b.toLowerCase() ? 'bg-black text-white' : 'bg-white hover:bg-gray-50'}`}
                            >
                              {b}
                            </button>
                          ))}
                        </div>
                      </div>
                      {/* Status filter (badges) */}
                      <div>
                        <div className="font-mono text-[9px] uppercase tracking-widest text-gray-400 mb-1.5 flex items-center justify-between">
                          <span>Status</span>
                          <button
                            onClick={() => setStatusFilter(new Set(Object.keys(STATUS_META) as CoinStatus[]))}
                            className="font-mono text-[9px] text-gray-400 hover:text-black underline"
                          >
                            show all
                          </button>
                        </div>
                        <div className="flex flex-wrap gap-1">
                          {(Object.keys(STATUS_META) as CoinStatus[]).map(s => {
                            const on = statusFilter.has(s);
                            const m = STATUS_META[s];
                            return (
                              <button
                                key={s}
                                onClick={() => {
                                  const next = new Set(statusFilter);
                                  if (on) next.delete(s); else next.add(s);
                                  setStatusFilter(next);
                                }}
                                className={`font-mono text-[10px] px-2 py-0.5 border ${on ? 'border-black/60' : 'border-black/15 opacity-50'}`}
                                style={on ? { backgroundColor: m.bg, color: m.fg } : { backgroundColor: 'white', color: '#999' }}
                                title={m.tooltip}
                              >
                                {m.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                      {/* License filter */}
                      <div>
                        <div className="font-mono text-[9px] uppercase tracking-widest text-gray-400 mb-1.5">License</div>
                        <div className="flex gap-1">
                          {['licensed', 'unlicensed'].map(l => (
                            <button
                              key={l}
                              onClick={() => setLicensedFilter(licensedFilter === l ? undefined : l)}
                              className={`font-mono text-[10px] px-2 py-0.5 border border-black/30 capitalize ${licensedFilter === l ? 'bg-black text-white' : 'bg-white hover:bg-gray-50'}`}
                            >
                              {l}
                            </button>
                          ))}
                        </div>
                      </div>
                      {/* Currency filter */}
                      <div>
                        <div className="font-mono text-[9px] uppercase tracking-widest text-gray-400 mb-1.5">Peg Currency</div>
                        <div className="flex flex-wrap gap-1 max-h-20 overflow-y-auto">
                          {availableCurrencies.slice(0, 12).map(({ currency }) => (
                            <button
                              key={currency}
                              onClick={() => setCurrencyFilter(currencyFilter === currency ? undefined : currency)}
                              className={`font-mono text-[10px] px-2 py-0.5 border border-black/30 ${currencyFilter === currency ? 'bg-black text-white' : 'bg-white hover:bg-gray-50'}`}
                            >
                              {currency}
                            </button>
                          ))}
                        </div>
                      </div>
                      {/* Network filter */}
                      <div>
                        <div className="font-mono text-[9px] uppercase tracking-widest text-gray-400 mb-1.5">Network</div>
                        <div className="flex flex-wrap gap-1">
                          {[...top3Chains, ...moreChains.slice(0, 6)].map(chain => {
                            const meta = CHAIN_METADATA[chain];
                            if (!meta) return null;
                            return (
                              <button
                                key={chain}
                                onClick={() => setBlockchainFilter(blockchainFilter === chain ? undefined : chain)}
                                className={`font-mono text-[10px] px-2 py-0.5 border border-black/30 ${blockchainFilter === chain ? 'bg-black text-white' : 'bg-white hover:bg-gray-50'}`}
                              >
                                {meta.emoji} {meta.name}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                      {/* Clear all */}
                      {([blockchainFilter, currencyFilter, backingFilter, licensedFilter].some(Boolean) || statusFilterNarrowed) && (
                        <button
                          onClick={() => {
                            setBlockchainFilter(undefined);
                            setCurrencyFilter(undefined);
                            setBackingFilter(undefined);
                            setLicensedFilter(undefined);
                            setStatusFilter(new Set(DEFAULT_VISIBLE_STATUSES));
                          }}
                          className="font-mono text-[10px] text-red-500 hover:text-red-700 underline"
                        >
                          Clear all filters
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })()}

            {/* Search */}
            <div className="relative flex-1 min-w-[220px]">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
              <Input
                aria-label="Search stablecoins by name, ticker, or address"
                placeholder="Search by name, ticker, address..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-8 pr-8 h-9 border border-black/30 font-mono text-[11px] rounded-none bg-white"
              />
              {searchQuery && (
                <button type="button" aria-label="Clear search" onClick={() => setSearchQuery('')} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600">
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            {/* Count */}
            <div className="font-mono text-[10px] text-gray-500 hidden sm:block shrink-0">
              {sorted.length} of {allCoins.length}
            </div>

            {/* Sort dropdown */}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button className="h-9 px-3 border border-black/30 font-mono text-[11px] font-bold uppercase flex items-center gap-1.5 bg-white hover:bg-gray-50 shrink-0">
                  {sortField === 'marketCap' ? 'Market Cap' : sortField === 'price' ? 'Price' : sortField === 'volume24h' ? 'Volume' : sortField === 'safety' ? 'Safety' : '24H Change'}
                  {sortOrder === 'desc' ? ' ↓' : ' ↑'}
                  <ChevronDown size={12} />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="border border-black/20 rounded-none shadow-md">
                {(['marketCap', 'price', 'volume24h', 'priceChange24h', 'safety'] as SortField[]).map(f => (
                  <DropdownMenuItem
                    key={f}
                    onClick={() => { setSortField(f); setSortOrder('desc'); }}
                    className="font-mono text-[11px] uppercase tracking-wider cursor-pointer"
                  >
                    {f === 'marketCap' ? 'Market Cap ↓' : f === 'price' ? 'Price ↓' : f === 'volume24h' ? 'Volume ↓' : f === 'safety' ? 'Safety ↓' : '24H Change ↓'}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>

            {/* + Add your stablecoin CTA */}
            <button
              onClick={() => setSubmitStablecoinOpen(true)}
              className="h-9 px-3 border border-black bg-black text-white font-mono text-[10px] font-bold uppercase tracking-widest hover:bg-white hover:text-black transition shrink-0 flex items-center gap-1.5"
            >
              <Plus className="h-3.5 w-3.5" />
              Add yours
            </button>

            {/* Region pills */}
            <div className="hidden lg:flex gap-1 overflow-x-auto" style={{ scrollbarWidth: 'none' }}>
              {REGIONS.map(r => {
                const count = r.id === undefined ? allCoins.length : (regionCounts[r.id] ?? 0);
                return (
                  <button
                    key={r.label}
                    onClick={() => setRegionFilter(r.id)}
                    className={`px-2 py-1 font-mono text-[9px] font-bold uppercase tracking-wider border border-black/30 transition-all whitespace-nowrap ${
                      regionFilter === r.id ? 'bg-black text-white' : 'bg-white text-gray-600 hover:bg-gray-50'
                    }`}
                  >
                    {r.label}
                    {count > 0 && <span className={`ml-1 font-mono text-[8px] ${regionFilter === r.id ? 'opacity-70' : 'text-gray-400'}`}>· {count}</span>}
                  </button>
                );
              })}
            </div>


          </div>

          {/* Active filters strip */}
          <StablecoinActiveFilters
            state={{
              region: regionFilter,
              currency: currencyFilter,
              network: blockchainFilter,
              backing: backingFilter,
              license: licensedFilter,
              yieldMin,
              mcapMin,
              pegDevMaxBps,
            }}
            onClear={(key) => {
              if (key === 'region') setRegionFilter(undefined);
              else if (key === 'currency') setCurrencyFilter(undefined);
              else if (key === 'network') setBlockchainFilter(undefined);
              else if (key === 'backing') setBackingFilter(undefined);
              else if (key === 'license') setLicensedFilter(undefined);
              else if (key === 'yieldMin') setYieldMin(undefined);
              else if (key === 'mcapMin') setMcapMin(undefined);
              else if (key === 'pegDevMaxBps') setPegDevMaxBps(undefined);
            }}
            onClearAll={() => {
              setRegionFilter(undefined);
              setCurrencyFilter(undefined);
              setBlockchainFilter(undefined);
              setBackingFilter(undefined);
              setLicensedFilter(undefined);
              setYieldMin(undefined);
              setMcapMin(undefined);
              setPegDevMaxBps(undefined);
            }}
          />
        </div>
      </div>

      {/* ── SECTION 6: Main content area (table + right rail) ────────────── */}
      <main className="py-0">
        <div>

          {/* ── Table ─────────────────────────────────────────────────────── */}
          <div className="min-w-0">
            {viewMode === "minicharts" ? (
              <>
                <StablecoinMiniChartsGrid coins={paginated} />
                {paginated.length >= 6 && <SponsoredCard />}
              </>
            ) : viewMode === "cards" ? (
              <>
                <StablecoinCardGrid
                  coins={paginated}
                  yieldsByTicker={(yieldsByTicker ?? {}) as Record<string, any>}
                  watchlistHas={(id) => watchlistApi.has(id)}
                  onToggleWatchlist={(id) => watchlistApi.toggle(id)}
                />
                {paginated.length >= 6 && <SponsoredCard />}
              </>
            ) : (
              /* ── TABLE VIEW ─────────────────────────────────────────────── */
              <div className="bg-white">
                {/* Table toolbar */}
                <div className="flex items-center justify-between px-3 py-2 border-b border-black/15 bg-[#f4f4f2]">
                  <div className="font-mono text-[10px] font-bold uppercase tracking-widest text-gray-700 flex items-center gap-2">
                    MARKET TABLE
                    <span className="text-gray-400 font-normal">
                      Sort: {sortField === 'marketCap' ? 'Market Cap' : sortField === 'price' ? 'Price' : sortField === 'volume24h' ? 'Volume' : sortField === 'safety' ? 'Safety' : '24H Change'} {sortOrder === 'desc' ? '↓' : '↑'}
                    </span>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <button className="border border-black/25 px-2 py-0.5 bg-white hover:bg-gray-50 flex items-center gap-1">
                          {sortField === 'marketCap' ? 'Market Cap' : sortField === 'price' ? 'Price' : sortField === 'volume24h' ? 'Volume' : sortField === 'safety' ? 'Safety' : '24H Change'} {sortOrder === 'desc' ? '↓' : '↑'}
                          <ChevronDown size={10} />
                        </button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="start" className="border border-black/20 rounded-none shadow-md">
                        {(['marketCap', 'price', 'volume24h', 'priceChange24h', 'safety'] as SortField[]).map(f => (
                          <DropdownMenuItem key={f} onClick={() => { setSortField(f); setSortOrder('desc'); }} className="font-mono text-[11px] uppercase tracking-wider cursor-pointer">
                            {f === 'marketCap' ? 'Market Cap ↓' : f === 'price' ? 'Price ↓' : f === 'volume24h' ? 'Volume ↓' : f === 'safety' ? 'Safety ↓' : '24H Change ↓'}
                          </DropdownMenuItem>
                        ))}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const headers = ['#', 'Name', 'Ticker', 'Country', 'Peg', 'Price', '1H%', '24H%', '7D%', 'MCAP', 'Vol24H', 'Backing', 'Network', 'Chains', 'Peg Health', 'Status'];
                        const rows = sorted.map((c, i) => [
                          i + 1, c.name, c.ticker, c.country || c.continent || '', c.targetCurrency || '',
                          c.price, (c as any).priceChangePercentage1h || '', c.priceChangePercentage24h,
                          (c as any).priceChangePercentage7d || '', c.marketCap, c.volume24h,
                          c.backingType || '', c.blockchain?.[0] || '', c.blockchain?.length || 0,
                          calcPegHealth(c.price, c.targetCurrency), c.regulatoryStatus || ''
                        ]);
                        const csv = [headers, ...rows].map(r => r.join(',')).join('\n');
                        const blob = new Blob([csv], { type: 'text/csv' });
                        const url = URL.createObjectURL(blob);
                        const a = document.createElement('a');
                        a.href = url; a.download = 'stablecoinintel-stablecoins.csv'; a.click();
                        URL.revokeObjectURL(url);
                      }}
                      className="font-mono text-[10px] font-bold uppercase tracking-widest border border-black/25 px-2.5 py-1 bg-white hover:bg-[#00D26A] hover:text-white hover:border-[#00D26A] transition-all"
                    >
                      ↓ CSV
                    </button>
                    <button
                      type="button"
                      onClick={() => setWatchlistOnly(v => !v)}
                      className={`font-mono text-[10px] font-bold uppercase tracking-widest border border-black/25 px-2.5 py-1 transition-all ${
                        watchlistOnly ? 'bg-[#00D26A] text-white border-[#00D26A]' : 'bg-white hover:bg-gray-100'
                      }`}
                    >
                      ★ WATCHLIST
                    </button>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead className="bg-[#f4f4f2] border-b border-black/20 sticky top-0 z-10">
                      <tr className="font-mono text-[9px] uppercase tracking-widest text-gray-500">
                        <th className="px-2 py-2 w-8 text-left">#</th>
                        <th className="text-left px-2 py-2 font-bold text-gray-700 w-[160px] max-w-[160px]">ASSET</th>

                        <th className="text-left px-2 py-2 font-bold w-12">PEG</th>
                        <th
                          aria-sort={ariaSortFor('price')}
                          tabIndex={0}
                          onClick={() => handleSort('price')}
                          onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); handleSort('price'); } }}
                          className="text-right px-2 py-2 font-bold cursor-pointer hover:bg-gray-100 w-20 select-none focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-black/40">
                          <div className="flex items-center justify-end gap-1">PRICE <SortIcon field="price" /></div>
                        </th>
                        <th className="text-right px-2 py-2 font-bold hidden xl:table-cell w-14">1H</th>
                        <th
                          aria-sort={ariaSortFor('priceChange24h' as SortField)}
                          tabIndex={0}
                          onClick={() => handleSort('priceChange24h' as SortField)}
                          onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); handleSort('priceChange24h' as SortField); } }}
                          className="text-right px-2 py-2 font-bold cursor-pointer hover:bg-gray-100 w-14 select-none focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-black/40">
                          <div className="flex items-center justify-end gap-1">24H <SortIcon field={"priceChange24h" as SortField} /></div>
                        </th>
                        <th className="text-right px-2 py-2 font-bold hidden lg:table-cell w-14">7D</th>
                        <th
                          aria-sort={ariaSortFor('marketCap')}
                          tabIndex={0}
                          onClick={() => handleSort('marketCap')}
                          onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); handleSort('marketCap'); } }}
                          className="text-right px-2 py-2 font-bold cursor-pointer hover:bg-gray-100 w-20 select-none focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-black/40">
                          <div className="flex items-center justify-end gap-1">MCAP <SortIcon field="marketCap" /></div>
                        </th>
                        <th
                          aria-sort={ariaSortFor('volume24h')}
                          tabIndex={0}
                          onClick={() => handleSort('volume24h')}
                          onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); handleSort('volume24h'); } }}
                          className="text-right px-2 py-2 font-bold cursor-pointer hover:bg-gray-100 hidden md:table-cell w-20 select-none focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-black/40">
                          <div className="flex items-center justify-end gap-1">VOL 24H <SortIcon field="volume24h" /></div>
                        </th>
                        <th className="text-left px-2 py-2 font-bold hidden md:table-cell w-20">BACKING</th>
                        <th className="text-left px-2 py-2 font-bold hidden xl:table-cell w-20">NETWORK</th>
                        <th className="text-center px-2 py-2 font-bold hidden xl:table-cell w-12">CHAINS</th>
                        <th className="text-left px-2 py-2 font-bold hidden xl:table-cell w-24">PEG HEALTH</th>
                        <th className="text-left px-2 py-2 font-bold hidden 2xl:table-cell w-20">STATUS</th>
                        <th className="text-left px-2 py-2 font-bold w-20">7D CHART</th>
                        <th className="px-2 py-2 w-8"></th>
                      </tr>
                    </thead>
                    <tbody>
                      {isLoading ? (
                        Array.from({ length: 10 }).map((_, i) => (
                          <tr key={i} className="border-b border-gray-100">
                            {Array.from({ length: 12 }).map((_, j) => (
                              <td key={j} className="px-2 py-2">
                                <div className="h-3 bg-gray-100 animate-pulse rounded" />
                              </td>
                            ))}
                          </tr>
                        ))
                      ) : paginated.length === 0 && globalMatches.length === 0 ? (
                        <tr>
                          <td colSpan={13} className="px-4 py-16 text-center">
                            <p className="text-sm text-gray-500 mb-3">No stablecoins match your filters.</p>
                            <button
                              type="button"
                              onClick={() => setSearchQuery('')}
                              className="text-xs font-bold uppercase tracking-widest border-2 border-black bg-white hover:bg-[#00D26A] hover:text-white transition px-3 py-1.5"
                            >
                              Clear search
                            </button>
                          </td>
                        </tr>
                      ) : (
                        [
                          ...paginated.map((coin, idx) => {
                            const checked = compareIds.includes(coin.id);
                            const watched = watchlistApi.has(coin.id);
                            const license = (coin.regulatoryStatus || '').trim();
                            const licenseShort = license.length > 24 ? license.slice(0, 22) + '…' : license;
                            const { flag, label: countryLabel } = countryDisplay(coin);
                            return (
                              <TableRow
                                key={coin.id}
                                coin={coin}
                                idx={startIndex + idx + 1}
                                checked={checked}
                                watched={watched}
                                licenseShort={licenseShort}
                                getBackingLabel={getBackingLabel}
                                formatPrice={formatPrice}
                                formatLargeNumber={formatLargeNumber}
                                formatPercentChange={formatPercentChange}
                                yieldInfo={(yieldsByTicker as any)?.[coin.ticker?.toUpperCase()]}
                                sparkline7d={sparklineMap?.[coin.ticker?.toUpperCase()] ?? []}
                                countryFlag={flag}
                                countryLabel={countryLabel}
                                safetyGrade={safetyGradeByTicker.get(coin.ticker?.toUpperCase() ?? '')}
                                onToggleCompare={() => setCompareIds(ids =>
                                  ids.includes(coin.id) ? ids.filter(x => x !== coin.id) : ids.length >= 4 ? ids : [...ids, coin.id]
                                )}
                                onToggleWatchlist={() => watchlistApi.toggle(coin.id)}
                                onContextMenu={(x, y) => setCtx({
                                  target: { id: coin.id, ticker: coin.ticker, slug: coin.slug, website: null },
                                  x, y,
                                })}
                              />
                            );
                          }),
                          // Global matches divider (when region filter active)
                          ...(regionFilter && globalMatches.length > 0 ? [
                            <tr key="divider" className="bg-gray-50 border-y border-black/8">
                              <td colSpan={17} className="px-3 py-1.5 font-mono text-[9px] uppercase tracking-widest text-gray-400">
                                End of {regionFilter} results · also matching globally
                              </td>
                            </tr>,
                            ...globalMatches.map((coin, idx) => {
                              const checked = compareIds.includes(coin.id);
                              const watched = watchlistApi.has(coin.id);
                              const license = (coin.regulatoryStatus || '').trim();
                              const licenseShort = license.length > 24 ? license.slice(0, 22) + '…' : license;
                              const { flag, label: countryLabel } = countryDisplay(coin);
                              return (
                                <TableRow
                                  key={`global-${coin.id}`}
                                  coin={coin}
                                  idx={paginated.length + idx + 1}
                                  checked={checked}
                                  watched={watched}
                                  licenseShort={licenseShort}
                                  getBackingLabel={getBackingLabel}
                                  formatPrice={formatPrice}
                                  formatLargeNumber={formatLargeNumber}
                                  formatPercentChange={formatPercentChange}
                                  yieldInfo={(yieldsByTicker as any)?.[coin.ticker?.toUpperCase()]}
                                  sparkline7d={sparklineMap?.[coin.ticker?.toUpperCase()] ?? []}
                                  countryFlag={flag}
                                  countryLabel={countryLabel}
                                  safetyGrade={safetyGradeByTicker.get(coin.ticker?.toUpperCase() ?? '')}
                                  onToggleCompare={() => setCompareIds(ids =>
                                    ids.includes(coin.id) ? ids.filter(x => x !== coin.id) : ids.length >= 4 ? ids : [...ids, coin.id]
                                  )}
                                  onToggleWatchlist={() => watchlistApi.toggle(coin.id)}
                                  onContextMenu={(x, y) => setCtx({
                                    target: { id: coin.id, ticker: coin.ticker, slug: coin.slug, website: null },
                                    x, y,
                                  })}
                                />
                              );
                            }),
                          ] : []),
                        ]
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* Pagination */}
            {totalPages > 1 && (
              <div className="mt-3">
                <Pagination>
                  <PaginationContent>
                    <PaginationItem>
                      <PaginationPrevious
                        onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                        className={currentPage === 1 ? 'pointer-events-none opacity-50' : 'cursor-pointer'}
                      />
                    </PaginationItem>
                    {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                      let pageNum: number;
                      if (totalPages <= 5) pageNum = i + 1;
                      else if (currentPage <= 3) pageNum = i + 1;
                      else if (currentPage >= totalPages - 2) pageNum = totalPages - 4 + i;
                      else pageNum = currentPage - 2 + i;
                      return (
                        <PaginationItem key={pageNum}>
                          <PaginationLink onClick={() => setCurrentPage(pageNum)} isActive={currentPage === pageNum} className="cursor-pointer">
                            {pageNum}
                          </PaginationLink>
                        </PaginationItem>
                      );
                    })}
                    {totalPages > 5 && currentPage < totalPages - 2 && (
                      <PaginationItem><PaginationEllipsis /></PaginationItem>
                    )}
                    <PaginationItem>
                      <PaginationNext
                        onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                        className={currentPage === totalPages ? 'pointer-events-none opacity-50' : 'cursor-pointer'}
                      />
                    </PaginationItem>
                  </PaginationContent>
                </Pagination>
              </div>
            )}
          </div>

        </div>
      </main>

      {/* Floating compare CTA */}
      <CompareFloatingCTA
        selected={compareIds
          .map(id => sorted.find(c => c.id === id))
          .filter(Boolean)
          .map(c => ({ ticker: (c as Coin).ticker, slug: (c as Coin).slug }))}
        onRemove={(ticker) =>
          setCompareIds(ids => ids.filter(id => {
            const c = sorted.find(x => x.id === id);
            return c?.ticker !== ticker;
          }))
        }
        onClear={() => setCompareIds([])}
      />

      {/* Context menu */}
      <StablecoinContextMenu
        open={!!ctx}
        target={ctx?.target ?? null}
        x={ctx?.x ?? 0}
        y={ctx?.y ?? 0}
        watched={ctx ? watchlistApi.has(ctx.target.id) : false}
        onClose={() => setCtx(null)}
        onToggleWatchlist={(id) => watchlistApi.toggle(id)}
        onCompare={(id) =>
          setCompareIds(ids =>
            ids.includes(id) ? ids : ids.length >= 4 ? ids : [...ids, id]
          )
        }
      />

      {/* "Add your stablecoin" submission modal */}
      <SubmitStablecoinModal open={submitStablecoinOpen} onOpenChange={setSubmitStablecoinOpen}/>
    </div>
  );
}
