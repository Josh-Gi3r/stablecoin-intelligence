import { trpc } from "@/lib/trpc";
import { VoiceCard, type VoiceCardData } from "@/components/articles/VoiceCard";
import { ArrowRight } from "lucide-react";
import { Link } from "wouter";

/**
 * Top Voices strip, lives on the homepage directly below PulseStrip. The
 * idea is to give every visitor a window into what stablecoin operators,
 * regulators, and analysts are saying right now, before they scroll into
 * the rest of the page.
 */
export function TopVoicesStrip() {
  const { data: voices, isLoading } = trpc.voices.getTop.useQuery(undefined, {
    staleTime: 6 * 60 * 60 * 1000,
    refetchInterval: 6 * 60 * 60 * 1000,
  });

  if (!isLoading && (!voices || voices.length === 0)) return null;

  // Homepage shows at most 8 voices, one card per handle. The server returns
  // a larger list (the Wire's Leaders section uses the full set) so we dedup
  // + cap here to keep the strip tight and avoid the same handle repeating.
  const uniqueVoices = voices
    ? (() => {
        const seen = new Set<string>();
        const out: typeof voices = [] as any;
        for (const v of voices as any[]) {
          if (!v?.handle || seen.has(v.handle)) continue;
          seen.add(v.handle);
          out.push(v);
          if (out.length === 8) break;
        }
        return out;
      })()
    : undefined;

  return (
    <section className="py-12 bg-gray-50 border-y border-black">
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
              <span className="w-2 h-2 rounded-full bg-[#00D26A] animate-pulse" />
              <span className="text-xs font-bold text-gray-700 uppercase tracking-widest">Leaders</span>
            </div>
            <h2 className="text-3xl sm:text-4xl font-bold tracking-tight">
              Who's saying <span className="text-[#00D26A]">what</span> right now
            </h2>
            <p className="mt-2 text-sm text-gray-600 max-w-xl leading-relaxed">
              Live posts from stablecoin issuers, PSPs, wallets, researchers and media.
            </p>
          </div>
          <Link
            href="/news"
            className="hidden sm:flex items-center gap-1 text-sm font-bold uppercase tracking-wide hover:text-[#00D26A] transition"
          >
            More on the Wire <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        {/* Mobile: horizontal snap rail of up to 8 voices, swipe through. */}
        <div className="sm:hidden flex gap-3 overflow-x-auto pb-2 -mx-4 px-4 snap-x snap-mandatory scrollbar-hide">
          {(uniqueVoices ?? Array.from({ length: 8 })).slice(0, 8).map((v: any, i: number) => {
            if (isLoading || !v?.handle) {
              return (
                <div key={i} className="flex-shrink-0 w-[80vw] max-w-[300px] snap-start bg-white border border-black p-4 animate-pulse">
                  <div className="flex gap-3 mb-3">
                    <div className="w-10 h-10 rounded-full bg-gray-200" />
                    <div className="flex-1">
                      <div className="h-3 bg-gray-200 mb-1" />
                      <div className="h-2 bg-gray-200 w-2/3" />
                    </div>
                  </div>
                  <div className="h-2 bg-gray-200 mb-1" />
                  <div className="h-2 bg-gray-200 w-4/5" />
                </div>
              );
            }
            return (
              <div key={v.handle} className="flex-shrink-0 w-[80vw] max-w-[300px] snap-start">
                <VoiceCard voice={v as VoiceCardData} dense />
              </div>
            );
          })}
        </div>
        {/* Desktop: responsive grid of up to 8 voices. */}
        <div className="hidden sm:grid sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
          {(uniqueVoices ?? Array.from({ length: 8 })).slice(0, 8).map((v: any, i: number) => {
            if (isLoading || !v?.handle) {
              return (
                <div key={i} className="bg-white border border-black p-4 animate-pulse">
                  <div className="flex gap-3 mb-3">
                    <div className="w-10 h-10 rounded-full bg-gray-200" />
                    <div className="flex-1">
                      <div className="h-3 bg-gray-200 mb-1" />
                      <div className="h-2 bg-gray-200 w-2/3" />
                    </div>
                  </div>
                  <div className="h-2 bg-gray-200 mb-1" />
                  <div className="h-2 bg-gray-200 w-4/5" />
                </div>
              );
            }
            return <VoiceCard key={v.handle} voice={v as VoiceCardData} dense />;
          })}
        </div>

        <div className="sm:hidden mt-6 text-center">
          <Link
            href="/news"
            className="inline-flex items-center gap-1 text-sm font-bold uppercase tracking-wide text-black hover:text-[#00D26A] transition"
          >
            More on the Wire <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </div>
    </section>
  );
}
