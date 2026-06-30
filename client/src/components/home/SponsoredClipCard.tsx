import { useEffect, useRef, useState } from "react";
import { Play, Volume2, VolumeX } from "lucide-react";

/**
 * Sponsored vertical-clip card. Renders inside the Home ClipsRail in the
 * sponsored slot. Behaves like ClipCard (auto-plays when scrolled into view,
 * mute toggle) but with a "SPONSORED" badge and routes click-through to the
 * server redirect handler in shared/ads.ts.
 */

export type SponsoredClip = {
  /** Internal id, used as React key when needed. */
  id: string;
  /** Title shown on the card overlay. */
  title: string;
  /** Sub-line displayed under the title. */
  subtitle?: string;
  /** Video file in /ads/. */
  videoUrl: string;
  /** Advertiser display name shown as the badge. */
  advertiserLabel: string;
};

export const COINBASE_AD_CLIP: SponsoredClip = {
  id: "coinbase-buy-crypto",
  title: "Buy crypto and stocks",
  subtitle: "Coinbase — on the App Store",
  videoUrl: "/ads/coinbase-buy-crypto.mp4",
  advertiserLabel: "Coinbase",
};

export function SponsoredClipCard({ clip }: { clip: SponsoredClip }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const ref = useRef<HTMLVideoElement>(null);
  const [muted, setMuted] = useState(true);
  const [playing, setPlaying] = useState(false);
  // PERF: mount the <video> only when the card nears the viewport — see ClipCard.
  const [near, setNear] = useState(false);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) setNear(true);
      },
      { rootMargin: "300px" }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting && entry.intersectionRatio > 0.5) {
          video.play().then(() => setPlaying(true)).catch(() => {});
        } else {
          video.pause();
          setPlaying(false);
        }
      },
      { threshold: [0, 0.5, 1] }
    );
    observer.observe(video);
    return () => observer.disconnect();
  }, [near]);

  return (
    <div ref={containerRef} className="relative bg-black border border-black overflow-hidden group transition-transform hover:translate-x-[-4px] hover:translate-y-[-4px] hover:shadow-[8px_8px_0_0_rgba(0,0,0,1)] aspect-[9/16]">
      {near && (
        <video
          ref={ref}
          src={clip.videoUrl}
          muted={muted}
          loop
          playsInline
          preload="none"
          className="w-full h-full object-cover"
        />
      )}

      {/* SPONSORED badge top-left, advertiser top-right. */}
      <span className="absolute top-2 left-2 px-2 py-0.5 text-[10px] font-bold tracking-wider uppercase bg-yellow-300 text-black border border-black">
        Sponsored
      </span>
      <span className="absolute top-2 right-2 px-2 py-0.5 text-[10px] font-bold tracking-wider uppercase bg-black/70 text-white">
        {clip.advertiserLabel}
      </span>

      {/* mute toggle, click stops propagation so the wrapping anchor doesn't
          fire and navigate the user to the advertiser. */}
      <button
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setMuted((m) => !m);
        }}
        className="absolute bottom-12 left-2 p-1.5 bg-black/70 text-white hover:bg-black transition"
        aria-label={muted ? "Unmute" : "Mute"}
        type="button"
      >
        {muted ? <VolumeX className="w-3 h-3" /> : <Volume2 className="w-3 h-3" />}
      </button>

      <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/90 to-transparent p-3 pt-8">
        <h3 className="text-white text-sm font-bold leading-tight line-clamp-2">{clip.title}</h3>
        {clip.subtitle && (
          <p className="text-white/70 text-[11px] mt-0.5 line-clamp-1">{clip.subtitle}</p>
        )}
      </div>

      {!playing && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/30 pointer-events-none">
          <Play className="w-10 h-10 text-white/90" fill="currentColor" />
        </div>
      )}
    </div>
  );
}
