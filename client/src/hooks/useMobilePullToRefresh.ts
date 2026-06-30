import { useEffect, useRef, useState } from "react";

type Opts = {
  onRefresh: () => Promise<unknown> | void;
  /** Pixels of pull before refresh fires on release. */
  threshold?: number;
  /** Max pixels of pull travel shown in the indicator. */
  maxPull?: number;
  /** Disable on viewports wider than this (px), default 640. */
  maxWidth?: number;
};

/**
 * Pull-to-refresh hook for the Wire and Stablecoins feeds. Only listens on
 * narrow viewports (mobile), only triggers when the page is already scrolled
 * to the top, and reuses the existing query refetch hook the caller supplies.
 *
 * Returns the current pull offset (px) and an `isRefreshing` flag so the
 * caller can render an affordance.
 */
export function useMobilePullToRefresh({ onRefresh, threshold = 70, maxPull = 120, maxWidth = 640 }: Opts) {
  const [pull, setPull] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const startY = useRef<number | null>(null);

  useEffect(() => {
    function isNarrow() {
      return window.innerWidth <= maxWidth;
    }

    function onTouchStart(e: TouchEvent) {
      if (!isNarrow()) return;
      if (window.scrollY > 0) return;
      startY.current = e.touches[0].clientY;
    }

    function onTouchMove(e: TouchEvent) {
      if (startY.current == null) return;
      const dy = e.touches[0].clientY - startY.current;
      if (dy <= 0) {
        setPull(0);
        return;
      }
      const damped = Math.min(maxPull, dy * 0.5);
      setPull(damped);
    }

    async function onTouchEnd() {
      if (startY.current == null) return;
      const final = pull;
      startY.current = null;
      if (final >= threshold && !refreshing) {
        setRefreshing(true);
        try {
          await onRefresh();
        } finally {
          setRefreshing(false);
          setPull(0);
        }
      } else {
        setPull(0);
      }
    }

    window.addEventListener("touchstart", onTouchStart, { passive: true });
    window.addEventListener("touchmove", onTouchMove, { passive: true });
    window.addEventListener("touchend", onTouchEnd, { passive: true });
    return () => {
      window.removeEventListener("touchstart", onTouchStart);
      window.removeEventListener("touchmove", onTouchMove);
      window.removeEventListener("touchend", onTouchEnd);
    };
  }, [onRefresh, threshold, maxPull, maxWidth, pull, refreshing]);

  return { pull, refreshing };
}
