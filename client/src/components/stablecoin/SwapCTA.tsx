import { ArrowRight, Info } from 'lucide-react';
import { isUpstreamSupported, isUpstreamAffiliated, UPSTREAM_SWAP_URL } from '@shared/upstream-supported';

/**
 * Contextual swap CTA — shows on every coin the upstream provider can swap.
 * Hidden only when the token isn't supported (can't swap), never for
 * editorial/promotional reasons. Reads as utility, not an ad.
 */
export function SwapCTA({ ticker }: { ticker: string }) {
  if (!isUpstreamSupported(ticker)) return null;
  const t = ticker.toUpperCase();
  return (
    <a
      href={UPSTREAM_SWAP_URL}
      target="_blank"
      rel="noopener noreferrer"
      className="group block mb-8 bg-black text-white border-2 border-black p-4 hover:bg-[#00D26A] hover:text-black transition-colors"
    >
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm leading-snug">
          <span className="font-bold">Holding {t}?</span> Swap stablecoins on our partner platform — gasless, non-custodial.
        </p>
        <ArrowRight className="w-5 h-5 flex-shrink-0 group-hover:translate-x-1 transition-transform" />
      </div>
    </a>
  );
}

/**
 * Conflict-of-interest disclosure — renders only for an affiliated coin.
 * The mechanism keeps the relationship transparent rather than hidden.
 */
export function UpstreamDisclosure({ ticker }: { ticker: string }) {
  if (!isUpstreamAffiliated(ticker)) return null;
  return (
    <div className="flex items-start gap-2 mb-4 text-[11px] text-amber-800 border border-amber-300 bg-amber-50 p-2.5">
      <Info className="w-3.5 h-3.5 mt-0.5 shrink-0 text-amber-600" />
      <p>
        <span className="font-bold">Disclosure:</span> {ticker.toUpperCase()} is affiliated with the operator of
        Stablecoin Intelligence. Its safety grade is computed by the same public, pay-blind method as every other coin — see the{' '}
        <a href="/safety/methodology" className="underline font-bold">methodology</a>.
      </p>
    </div>
  );
}
