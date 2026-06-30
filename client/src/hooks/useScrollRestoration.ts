import { useEffect } from "react";
import { useLocation } from "wouter";

const STORAGE_KEY = "stablecoinintel_scroll_positions_v1";

function readPositions(): Record<string, number> {
  try {
    return JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? "{}");
  } catch {
    return {};
  }
}

function writePositions(map: Record<string, number>) {
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore quota errors
  }
}

/**
 * Mount-once scroll restoration for wouter. Remembers the scroll position
 * per pathname in sessionStorage and restores it when the user navigates
 * back. New paths scroll to the top.
 */
export function useScrollRestoration() {
  const [location] = useLocation();

  useEffect(() => {
    const positions = readPositions();
    const saved = positions[location];

    // Restore on next paint so the new page has time to lay out.
    requestAnimationFrame(() => {
      if (typeof saved === "number") {
        window.scrollTo({ top: saved, left: 0, behavior: "auto" });
      } else {
        window.scrollTo({ top: 0, left: 0, behavior: "auto" });
      }
    });

    function onScroll() {
      const map = readPositions();
      map[location] = window.scrollY;
      writePositions(map);
    }

    let raf = 0;
    function throttled() {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        onScroll();
      });
    }

    window.addEventListener("scroll", throttled, { passive: true });
    return () => {
      window.removeEventListener("scroll", throttled);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [location]);
}
