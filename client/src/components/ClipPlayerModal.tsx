import { useEffect, useRef, useState } from "react";
import { X, Volume2, VolumeX } from "lucide-react";
import type { Clip } from "./ClipCard";
import { useVerticalSwipe } from "@/hooks/useVerticalSwipe";

/**
 * Fullscreen video player overlay. Tapping a clip card opens this. Desktop
 * shows one clip with a close button. Mobile turns into a vertical-swipe
 * browser through the supplied playlist (TikTok-style): swipe up for next,
 * swipe down for previous.
 *
 * The clip view shows ONLY the title and the video. No editorial quote, no
 * external link. Anything snarky or off-brand is impossible to surface here.
 */
export function ClipPlayerModal({
  clip,
  playlist,
  onClose,
}: {
  clip: Clip;
  playlist?: Clip[];
  onClose: () => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [muted, setMuted] = useState(false);

  // Build the mobile swipe playlist around the active clip. Falls back to a
  // single-clip list when no playlist is provided, in which case the swipe
  // gestures become no-ops.
  const list = playlist && playlist.length > 0 ? playlist : [clip];
  const startIndex = Math.max(0, list.findIndex((c) => c.slug === clip.slug));
  const [index, setIndex] = useState(startIndex);
  const current = list[index] ?? clip;

  const goNext = () => {
    if (index < list.length - 1) setIndex(index + 1);
  };
  const goPrev = () => {
    if (index > 0) setIndex(index - 1);
  };

  const swipeBind = useVerticalSwipe({ onSwipeUp: goNext, onSwipeDown: goPrev });

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowDown") goNext();
      if (e.key === "ArrowUp") goPrev();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onClose, index, list.length]);

  // When the active clip changes, attempt unmuted autoplay on the new src.
  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    v.play().catch(() => {
      v.muted = true;
      setMuted(true);
      v.play().catch(() => {});
    });
  }, [current.videoUrl]);

  return (
    <div
      className="fixed inset-0 z-[100] bg-black/95 flex items-center justify-center p-4 sm:p-8"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={current.title}
      {...swipeBind}
    >
      <button
        onClick={(e) => {
          e.stopPropagation();
          onClose();
        }}
        className="absolute top-4 right-4 p-2 bg-white text-black hover:bg-[#00D26A] transition z-10"
        aria-label="Close"
      >
        <X className="w-5 h-5" />
      </button>

      <button
        onClick={(e) => {
          e.stopPropagation();
          const v = videoRef.current;
          if (!v) return;
          v.muted = !muted;
          setMuted(!muted);
        }}
        className="absolute bottom-4 right-4 sm:bottom-8 sm:right-8 p-3 bg-white/10 text-white hover:bg-white/20 transition z-10 backdrop-blur"
        aria-label={muted ? "Unmute" : "Mute"}
      >
        {muted ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
      </button>

      <div
        className="relative flex flex-col items-center gap-4 w-full max-w-md sm:max-w-lg max-h-full"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="relative w-full aspect-[9/16] max-h-[75vh] bg-black overflow-hidden">
          <video
            ref={videoRef}
            src={current.videoUrl}
            playsInline
            loop
            autoPlay
            muted={muted}
            className="absolute inset-0 w-full h-full object-contain"
          />
        </div>

        <div className="w-full text-white px-1">
          <h2 className="text-base sm:text-lg font-bold leading-tight">{current.title}</h2>
          {list.length > 1 && (
            <div className="mt-2 text-[10px] uppercase tracking-widest text-white/50 sm:hidden">
              Swipe up for next, swipe down for previous
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
