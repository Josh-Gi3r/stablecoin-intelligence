import { useRef } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { adClickHref } from "@shared/ads";

/**
 * Home sponsored feature rail. Five square ad cards in a horizontal-scroll
 * carousel — same chrome as ClipsRail, not a single-slide hero.
 *
 * Each card is a self-contained ad creative (image already has its own
 * headline / location / brand wordmark baked in by AMEX Travel). Click on
 * any card → /r/home-feature-carousel → AMEX Travel Hilton Luxury URL.
 *
 * Image files live at /ads/amex-travel/0N-<slug>.jpg in client/public.
 */

type AdCard = {
  id: string;
  imageSrc: string;
  alt: string;
};

const CARDS: AdCard[] = [
  {
    id: "conrad-london",
    imageSrc: "/ads/amex-travel/01-conrad-london.jpg",
    alt: "Experience a rewarding trip with Hilton — Conrad London St. James",
  },
  {
    id: "emerald-house-lisbon",
    imageSrc: "/ads/amex-travel/02-emerald-house-lisbon.jpg",
    alt: "Unlock an elevated suite of benefits — The Emerald House Lisbon, Curio Collection by Hilton",
  },
  {
    id: "conrad-singapore-bar",
    imageSrc: "/ads/amex-travel/03-conrad-singapore-bar.jpg",
    alt: "Like a $100 credit on eligible charges — Conrad Singapore Orchard",
  },
  {
    id: "conrad-singapore-room",
    imageSrc: "/ads/amex-travel/04-conrad-singapore-room.jpg",
    alt: "And a room upgrade upon arrival when available at select Hilton hotels — Conrad Singapore Orchard",
  },
  {
    id: "hilton-auckland",
    imageSrc: "/ads/amex-travel/05-hilton-auckland.jpg",
    alt: "When you book The Hotel Collection through amextravel.com — Hilton Auckland",
  },
];

export function SponsoredSlot() {
  const railRef = useRef<HTMLDivElement>(null);
  const clickHref = adClickHref("home-feature-carousel");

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
              <span className="text-[10px] font-bold tracking-widest uppercase text-gray-500">
                Sponsored · American Express
              </span>
            </div>
            <h2 className="text-3xl sm:text-4xl font-bold tracking-tight">
              Travel with <span className="text-[#00D26A]">Hilton</span> rewards
            </h2>
          </div>
          <div className="hidden sm:flex items-center gap-2 flex-shrink-0">
            <button
              type="button"
              onClick={() => scrollRail("left")}
              className="w-9 h-9 flex items-center justify-center border border-black hover:bg-black hover:text-white transition-colors"
              aria-label="Scroll ads left"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => scrollRail("right")}
              className="w-9 h-9 flex items-center justify-center border border-black hover:bg-black hover:text-white transition-colors"
              aria-label="Scroll ads right"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div
          ref={railRef}
          className="flex gap-4 overflow-x-auto pb-2 -mx-4 px-4 snap-x snap-mandatory scrollbar-hide"
        >
          {CARDS.map((card) => (
            <a
              key={card.id}
              href={clickHref}
              target="_blank"
              rel="noopener noreferrer sponsored"
              className="flex-shrink-0 w-[70vw] max-w-[260px] sm:w-[220px] snap-start group"
              aria-label={card.alt}
              data-ad-slot="home-feature-carousel"
              data-ad-creative={card.id}
            >
              <div className="relative aspect-square w-full overflow-hidden border border-black bg-gray-100 transition-transform group-hover:translate-x-[-4px] group-hover:translate-y-[-4px] group-hover:shadow-[8px_8px_0_0_rgba(0,0,0,1)]">
                <img
                  src={card.imageSrc}
                  alt={card.alt}
                  loading="lazy"
                  decoding="async"
                  className="w-full h-full object-cover"
                  onError={(e) => {
                    const t = e.currentTarget;
                    t.style.display = "none";
                    const parent = t.parentElement;
                    if (parent && !parent.querySelector(".ad-fallback")) {
                      const ph = document.createElement("div");
                      ph.className =
                        "ad-fallback absolute inset-0 flex flex-col items-center justify-center bg-gradient-to-br from-gray-900 to-gray-700 text-white text-center p-4 gap-1";
                      const label = document.createElement("div");
                      label.className =
                        "text-[9px] font-mono uppercase tracking-widest text-white/40";
                      label.textContent = "Drop image at";
                      const path = document.createElement("div");
                      path.className =
                        "text-[9px] font-mono break-all text-white/70";
                      // textContent escapes — card.imageSrc cannot inject HTML.
                      path.textContent = `client/public${card.imageSrc}`;
                      ph.appendChild(label);
                      ph.appendChild(path);
                      parent.appendChild(ph);
                    }
                  }}
                />
              </div>
            </a>
          ))}
        </div>
      </div>
    </section>
  );
}
