/**
 * PulseStrip — editorial "what's happening right now" beat.
 *
 * Surfaces curated live signals derived from upstream market data:
 * top mover up, biggest drop, 24h volume leader, market-cap leader.
 * Refreshes every 60s so the strip genuinely changes during a session.
 * No fake on-chain telemetry — every value is real and sourced.
 */

import { useMemo } from "react";
import { keepPreviousData } from "@tanstack/react-query";
import { trpc } from "@/lib/trpc";

type Signal = {
  label: string;
  value: string;
  trend?: "up" | "down" | null;
};

function fmtUsd(n: number): string {
  if (n >= 1e12) return `$${(n / 1e12).toFixed(2)}T`;
  if (n >= 1e9) return `$${(n / 1e9).toFixed(1)}B`;
  if (n >= 1e6) return `$${(n / 1e6).toFixed(0)}M`;
  if (n >= 1e3) return `$${(n / 1e3).toFixed(0)}K`;
  return `$${n.toFixed(0)}`;
}

export function PulseStrip() {
  const { data: coins } = trpc.stablecoins.getPrices.useQuery(undefined, {
    placeholderData: keepPreviousData,
    refetchInterval: 60 * 1000,
  });

  const signals = useMemo<Signal[]>(() => {
    if (!coins || coins.length === 0) return [];

    const valid = coins.filter(
      (c) =>
        c.current_price != null &&
        c.market_cap != null &&
        !isNaN(c.current_price) &&
        !isNaN(c.market_cap)
    );
    if (valid.length === 0) return [];

    const byChange = [...valid].sort(
      (a, b) => (b.price_change_percentage_24h || 0) - (a.price_change_percentage_24h || 0)
    );
    const moverUp = byChange[0];
    const moverDown = byChange[byChange.length - 1];

    const byVolume = [...valid].sort((a, b) => (b.total_volume || 0) - (a.total_volume || 0));
    const volLeader = byVolume[0];

    const byMcap = [...valid].sort((a, b) => (b.market_cap || 0) - (a.market_cap || 0));
    const mcapLeader = byMcap[0];

    const out: Signal[] = [];

    if (moverUp && (moverUp.price_change_percentage_24h || 0) > 0) {
      out.push({
        label: "Top mover",
        value: `${moverUp.symbol} +${(moverUp.price_change_percentage_24h || 0).toFixed(2)}%`,
        trend: "up",
      });
    }
    if (moverDown && (moverDown.price_change_percentage_24h || 0) < 0) {
      out.push({
        label: "Biggest drop",
        value: `${moverDown.symbol} ${(moverDown.price_change_percentage_24h || 0).toFixed(2)}%`,
        trend: "down",
      });
    }
    if (volLeader && volLeader.total_volume) {
      out.push({
        label: "24h volume",
        value: `${volLeader.symbol} ${fmtUsd(volLeader.total_volume)}`,
      });
    }
    if (mcapLeader && mcapLeader.market_cap) {
      out.push({
        label: "Market cap",
        value: `${mcapLeader.symbol} ${fmtUsd(mcapLeader.market_cap)}`,
      });
    }

    return out;
  }, [coins]);

  if (signals.length === 0) return null;

  return (
    <section className="bg-black text-white border-b border-black">
      <div
        style={{
          maxWidth: "var(--page-max-width)",
          marginLeft: "auto",
          marginRight: "auto",
          paddingLeft: "var(--page-gutter-mobile)",
          paddingRight: "var(--page-gutter-mobile)",
        }}
        className="py-3 flex items-center gap-6"
      >
        <div className="flex items-center gap-2 shrink-0">
          <span className="w-2 h-2 rounded-full bg-[#00D26A] animate-pulse" aria-hidden="true" />
          <span className="text-xs font-bold tracking-widest uppercase">Pulse</span>
        </div>
        <div className="h-4 w-px bg-white/30 shrink-0" aria-hidden="true" />
        <div className="flex items-center gap-x-7 gap-y-2 flex-wrap min-w-0">
          {signals.map((s) => (
            <div key={s.label} className="flex items-center gap-2 shrink-0">
              <span className="text-[10px] font-bold tracking-widest text-white/50 uppercase">
                {s.label}
              </span>
              <span
                className={
                  "text-sm font-semibold tabular-nums " +
                  (s.trend === "up"
                    ? "text-[#00D26A]"
                    : s.trend === "down"
                      ? "text-red-400"
                      : "text-white")
                }
              >
                {s.value}
              </span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
