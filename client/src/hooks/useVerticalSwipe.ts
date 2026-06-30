import { useRef } from "react";

type Opts = {
  onSwipeUp?: () => void;
  onSwipeDown?: () => void;
  /** Minimum vertical travel in pixels to count as a swipe. */
  threshold?: number;
};

/**
 * Vertical-swipe gesture handler. Returns props to spread onto any element.
 * Designed for the mobile clip browser, ignores horizontal travel so the
 * page can still side-scroll its rails.
 */
export function useVerticalSwipe({ onSwipeUp, onSwipeDown, threshold = 60 }: Opts) {
  const startY = useRef<number | null>(null);
  const startX = useRef<number | null>(null);

  return {
    onTouchStart: (e: React.TouchEvent) => {
      const t = e.touches[0];
      startY.current = t.clientY;
      startX.current = t.clientX;
    },
    onTouchEnd: (e: React.TouchEvent) => {
      if (startY.current == null || startX.current == null) return;
      const t = e.changedTouches[0];
      const dy = t.clientY - startY.current;
      const dx = t.clientX - startX.current;
      startY.current = null;
      startX.current = null;
      if (Math.abs(dy) < threshold) return;
      if (Math.abs(dx) > Math.abs(dy)) return; // mostly horizontal, ignore
      if (dy < 0) onSwipeUp?.();
      else onSwipeDown?.();
    },
  };
}
