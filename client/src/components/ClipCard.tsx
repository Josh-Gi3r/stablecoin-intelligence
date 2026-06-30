import { useEffect, useRef, useState } from "react";
import { Play, Volume2, VolumeX } from "lucide-react";

export type Clip = {
  slug: string;
  title: string;
  description?: string;
  videoUrl: string;
  durationSeconds?: number;
  badge?: "ORIGINAL" | "CURATED";
  attribution?: string;
  stablecoinintelTake?: string;
};

export function ClipCard({
  clip,
  className = "",
  aspect = "9:16",
}: {
  clip: Clip;
  className?: string;
  aspect?: "9:16" | "16:9";
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const ref = useRef<HTMLVideoElement>(null);
  const [muted, setMuted] = useState(true);
  const [playing, setPlaying] = useState(false);
  // PERF: the <video> is NOT mounted until the card scrolls near the viewport.
  // Auto-play forces a FULL MP4 download regardless of preload="metadata", so a
  // rail of clips that mount eagerly pulled ~28MB on first paint. Gating the
  // mount means off-screen clips cost zero bytes. (perf/media-weight)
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

  const aspectClass = aspect === "9:16" ? "aspect-[9/16]" : "aspect-video";

  return (
    <div
      ref={containerRef}
      className={`relative bg-black border border-black overflow-hidden group transition-transform hover:translate-x-[-4px] hover:translate-y-[-4px] hover:shadow-[8px_8px_0_0_rgba(0,0,0,1)] ${aspectClass} ${className}`}
    >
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

      {/* badge top-left */}
      {clip.badge && (
        <span
          className={`absolute top-2 left-2 px-2 py-0.5 text-[10px] font-bold tracking-wider uppercase ${
            clip.badge === "ORIGINAL"
              ? "bg-[#00D26A] text-black"
              : "bg-white text-black border border-black"
          }`}
        >
          {clip.badge === "ORIGINAL" ? "Stablecoin Intelligence" : "CURATED"}
        </span>
      )}

      {/* attribution top-right */}
      {clip.attribution && (
        <span className="absolute top-2 right-2 px-2 py-0.5 text-[10px] font-bold tracking-wider uppercase bg-black/70 text-white">
          {clip.attribution}
        </span>
      )}

      {/* duration bottom-right */}
      {clip.durationSeconds != null && (
        <span className="absolute bottom-12 right-2 px-1.5 py-0.5 text-[10px] font-mono bg-black/70 text-white">
          {formatDuration(clip.durationSeconds)}
        </span>
      )}

      {/* mute toggle bottom-left */}
      <button
        onClick={(e) => {
          e.stopPropagation();
          setMuted((m) => !m);
        }}
        className="absolute bottom-12 left-2 p-1.5 bg-black/70 text-white hover:bg-black transition"
        aria-label={muted ? "Unmute" : "Mute"}
      >
        {muted ? <VolumeX className="w-3 h-3" /> : <Volume2 className="w-3 h-3" />}
      </button>

      {/* title overlay bottom */}
      <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/90 to-transparent p-3 pt-8">
        <h3 className="text-white text-sm font-bold leading-tight line-clamp-2">{clip.title}</h3>
      </div>

      {/* play indicator overlay (when paused) */}
      {!playing && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/30 pointer-events-none">
          <Play className="w-10 h-10 text-white/90" fill="currentColor" />
        </div>
      )}
    </div>
  );
}

function formatDuration(s: number): string {
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  return `${m}:${sec.toString().padStart(2, "0")}`;
}
