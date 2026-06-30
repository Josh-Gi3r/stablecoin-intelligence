import { trpc } from "@/lib/trpc";
import { ArrowRight } from "lucide-react";
import { Link, useLocation } from "wouter";
import { StablecoinLogo } from "@/components/StablecoinLogo";

function fmtNum(n: number | null | undefined, opts?: { compact?: boolean }): string {
  if (n == null) return "—";
  if (opts?.compact) {
    if (n >= 1e9) return `$${(n / 1e9).toFixed(2)}B`;
    if (n >= 1e6) return `$${(n / 1e6).toFixed(2)}M`;
    if (n >= 1e3) return `$${(n / 1e3).toFixed(1)}K`;
    return `$${n.toFixed(0)}`;
  }
  return n.toLocaleString("en-US", { maximumFractionDigits: 4 });
}

function fmtPrice(n: number | null | undefined): string {
  if (n == null) return "—";
  return `$${n.toLocaleString("en-US", { minimumFractionDigits: 4, maximumFractionDigits: 4 })}`;
}

function fmtPct(n: number | null | undefined): string {
  if (n == null) return "—";
  return `${n >= 0 ? "+" : ""}${n.toFixed(3)}%`;
}

/**
 * Homepage "Top stablecoins right now" table. Pulls from the same
 * stablecoins.marketData procedure that powers /stablecoins so the two
 * views can never disagree on rankings.
 */
export function MiniDirectory() {
  const [, navigate] = useLocation();
  const { data, isLoading } = trpc.stablecoins.marketData.useQuery(
    {
      sortBy: "marketCap",
      sortOrder: "desc",
      page: 1,
      limit: 500,
    },
    { staleTime: 60 * 1000 }
  );

  const allRows: any[] = (data as any)?.stablecoins ?? [];
  const totalCount = allRows.length;

  // Keep only USD-pegged coins whose live price sits within a sane band of $1.
  // That filter is what kept gold (PAXG) and euro (EURC) and yield-bearing
  // tokens (USDY at $1.12) from showing up in a "top stablecoins" view.
  const cleaned = allRows.filter((c: any) => {
    const peg = String(c.pegCurrency ?? "").toUpperCase();
    const price = Number(c.currentPrice ?? c.price ?? NaN);
    if (peg && peg !== "USD") return false;
    if (!Number.isFinite(price)) return false;
    if (Math.abs(price - 1) > 0.05) return false;
    return true;
  });

  const rows = cleaned
    .slice()
    .sort((a: any, b: any) => (b.marketCap ?? 0) - (a.marketCap ?? 0))
    .slice(0, 12);

  const browseLabel = totalCount > 0 ? `Browse all ${totalCount}` : "Browse all";

  return (
    <section className="py-12 border-t border-black">
      <div
        style={{
          maxWidth: "var(--page-max-width)",
          marginLeft: "auto",
          marginRight: "auto",
          paddingLeft: "var(--page-gutter-mobile)",
          paddingRight: "var(--page-gutter-mobile)",
        }}
      >
        <div className="flex items-end justify-between mb-6">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <span className="w-2 h-2 rounded-full bg-[#00D26A]" />
              <span className="text-xs font-bold text-gray-700 uppercase tracking-widest">Directory</span>
            </div>
            <h2 className="text-3xl sm:text-4xl font-bold tracking-tight">
              Top <span className="text-[#00D26A]">stablecoins</span> right now
            </h2>
          </div>
          <Link
            href="/stablecoins"
            className="hidden sm:flex items-center gap-1 text-sm font-bold uppercase tracking-wide hover:text-[#00D26A] transition"
          >
            {browseLabel} <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        <div className="border border-black bg-white overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b border-black bg-gray-50">
              <tr className="text-[10px] font-bold tracking-widest uppercase text-gray-700">
                <th className="text-left px-3 py-2 w-8">#</th>
                <th className="text-left px-3 py-2">Asset</th>
                <th className="text-right px-3 py-2">Price</th>
                <th className="text-right px-3 py-2 hidden sm:table-cell">24h</th>
                <th className="text-right px-3 py-2 hidden md:table-cell">MCap</th>
                <th className="text-right px-3 py-2 hidden md:table-cell">Vol 24h</th>
              </tr>
            </thead>
            <tbody>
              {(rows.length ? rows : Array.from({ length: 12 })).map((c: any, i: number) => {
                if (!c) {
                  return (
                    <tr key={i} className="border-b border-gray-100 animate-pulse">
                      <td className="px-3 py-3">{i + 1}</td>
                      <td className="px-3 py-3"><div className="h-3 bg-gray-200 w-24" /></td>
                      <td className="px-3 py-3"><div className="h-3 bg-gray-200 w-16 ml-auto" /></td>
                      <td className="px-3 py-3 hidden sm:table-cell"><div className="h-3 bg-gray-200 w-12 ml-auto" /></td>
                      <td className="px-3 py-3 hidden md:table-cell"><div className="h-3 bg-gray-200 w-16 ml-auto" /></td>
                      <td className="px-3 py-3 hidden md:table-cell"><div className="h-3 bg-gray-200 w-16 ml-auto" /></td>
                    </tr>
                  );
                }
                const change = c.priceChangePercentage24h ?? c.priceChange24h ?? c.change24h ?? 0;
                const price = c.currentPrice ?? c.price ?? null;
                const ticker = c.symbol ?? c.ticker ?? "";
                const name = c.name ?? "";
                const changeColor = change > 0 ? "text-[#00D26A]" : change < 0 ? "text-red-600" : "text-gray-500";
                return (
                  <tr
                    key={ticker || c.id || i}
                    className="border-b border-gray-100 hover:bg-gray-50 transition-colors cursor-pointer"
                    role="link"
                    tabIndex={0}
                    aria-label={`View ${ticker} details`}
                    onClick={() => navigate(`/stablecoins/${ticker.toLowerCase()}`)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        navigate(`/stablecoins/${ticker.toLowerCase()}`);
                      }
                    }}
                  >
                    <td className="px-3 py-3 text-gray-500 font-mono text-xs">{i + 1}</td>
                    <td className="px-3 py-3">
                      <div className="flex items-center gap-2 min-w-0">
                        <StablecoinLogo ticker={ticker} name={name} imageUrl={c.imageUrl ?? c.image ?? null} size="sm" className="flex-shrink-0" />
                        <div className="min-w-0">
                          <div className="font-bold text-sm truncate">{ticker}</div>
                          <div className="text-xs text-gray-500 truncate">{name}</div>
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-3 text-right font-mono tabular-nums text-sm">{fmtPrice(price)}</td>
                    <td className={`px-3 py-3 text-right font-mono tabular-nums text-sm hidden sm:table-cell ${changeColor}`}>
                      {fmtPct(change)}
                    </td>
                    <td className="px-3 py-3 text-right font-mono tabular-nums text-sm hidden md:table-cell">
                      {fmtNum(c.marketCap, { compact: true })}
                    </td>
                    <td className="px-3 py-3 text-right font-mono tabular-nums text-sm hidden md:table-cell">
                      {fmtNum(c.volume24h ?? c.totalVolume, { compact: true })}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <Link
          href="/stablecoins"
          className="sm:hidden block mt-4 text-center py-3 border border-black bg-[#00D26A] text-black font-bold text-sm uppercase tracking-wide hover:translate-x-[-2px] hover:translate-y-[-2px] hover:shadow-[4px_4px_0_0_rgba(0,0,0,1)] transition-transform"
        >
          {browseLabel} →
        </Link>
      </div>
    </section>
  );
}
