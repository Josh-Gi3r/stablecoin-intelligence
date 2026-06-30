import { useRef, useState } from "react";
import { ClipCard } from "@/components/ClipCard";
import { ClipPlayerModal } from "@/components/ClipPlayerModal";
import { getClipsForHomeRail, type SeedClip } from "@/data/clips";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { adClickHref } from "@shared/ads";
import { SponsoredClipCard, COINBASE_AD_CLIP } from "@/components/home/SponsoredClipCard";

export function ClipsRail() {
  const organic = getClipsForHomeRail(8);
  const [activeClip, setActiveClip] = useState<SeedClip | null>(null);
  const railRef = useRef<HTMLDivElement>(null);

  if (organic.length === 0) return null;

  // Sponsored slot: insert the Coinbase ad as the 3rd item (after the first
  // two organic clips). Keeps the rest of the rail in original order.
  type RailItem = { kind: "clip"; clip: SeedClip } | { kind: "ad" };
  const items: RailItem[] = [];
  organic.forEach((clip, i) => {
    if (i === 2) items.push({ kind: "ad" });
    items.push({ kind: "clip", clip });
  });
  // If there are fewer than 3 organic clips, still append the ad at the end.
  if (organic.length < 3) items.push({ kind: "ad" });

  const scrollRail = (dir: "left" | "right") => {
    const el = railRef.current;
    if (!el) return;
    const amount = el.clientWidth * 0.8;
    el.scrollBy({ left: dir === "left" ? -amount : amount, behavior: "smooth" });
  };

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
        <div className="flex items-end justify-between mb-6 gap-4">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <span className="w-2 h-2 rounded-full bg-[#00D26A]" />
              <span className="text-xs font-bold text-gray-700 uppercase tracking-widest">Clips</span>
            </div>
            <h2 className="text-3xl sm:text-4xl font-bold tracking-tight">
              What's hot on <span className="text-[#00D26A]">Stablecoin Intelligence</span> today
            </h2>
          </div>
          <div className="hidden sm:flex items-center gap-2 flex-shrink-0">
            <button
              type="button"
              onClick={() => scrollRail("left")}
              className="w-9 h-9 flex items-center justify-center border border-black hover:bg-black hover:text-white transition-colors"
              aria-label="Scroll clips left"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => scrollRail("right")}
              className="w-9 h-9 flex items-center justify-center border border-black hover:bg-black hover:text-white transition-colors"
              aria-label="Scroll clips right"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div
          ref={railRef}
          className="flex gap-4 overflow-x-auto pb-2 -mx-4 px-4 snap-x snap-mandatory scrollbar-hide"
        >
          {items.map((item, idx) =>
            item.kind === "clip" ? (
              <button
                key={item.clip.slug}
                type="button"
                onClick={() => setActiveClip(item.clip)}
                className="flex-shrink-0 w-[70vw] max-w-[260px] sm:w-[220px] snap-start text-left"
                aria-label={`Play clip: ${item.clip.title}`}
              >
                <ClipCard clip={item.clip} />
              </button>
            ) : (
              <a
                key={`ad-${idx}`}
                href={adClickHref("home-clips-coinbase")}
                target="_blank"
                rel="noopener noreferrer sponsored"
                className="flex-shrink-0 w-[70vw] max-w-[260px] sm:w-[220px] snap-start"
                aria-label="Sponsored: Coinbase — Buy crypto and stocks"
                data-ad-slot="home-clips-coinbase"
              >
                <SponsoredClipCard clip={COINBASE_AD_CLIP} />
              </a>
            )
          )}
        </div>
      </div>

      {activeClip && (
        <ClipPlayerModal
          clip={activeClip}
          playlist={organic}
          onClose={() => setActiveClip(null)}
        />
      )}
    </section>
  );
}
