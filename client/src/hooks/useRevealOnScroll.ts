import { useEffect, useRef, useState } from "react";

type Opts = {
  /** Fire once and then stay revealed, or toggle each time the element re-enters. */
  once?: boolean;
  /** 0..1, how much of the element must be visible to count as revealed. */
  threshold?: number;
  /** Extra rootMargin string, e.g. "-10% 0px". */
  rootMargin?: string;
};

/**
 * Reveal-on-scroll hook. Attach the returned ref to any element and read
 * `revealed` to drive a fade-in. Keeps the brand editorial, not flashy: the
 * reveal is just opacity plus a 12px upward nudge.
 */
export function useRevealOnScroll<T extends HTMLElement = HTMLDivElement>({
  once = true,
  threshold = 0.15,
  rootMargin = "0px",
}: Opts = {}) {
  const ref = useRef<T | null>(null);
  const [revealed, setRevealed] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    // Respect reduced-motion. Skip the animation entirely.
    const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (prefersReduced) {
      setRevealed(true);
      return;
    }

    if (typeof IntersectionObserver === "undefined") {
      setRevealed(true);
      return;
    }

    const obs = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) {
            setRevealed(true);
            if (once) obs.disconnect();
          } else if (!once) {
            setRevealed(false);
          }
        }
      },
      { threshold, rootMargin }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [once, threshold, rootMargin]);

  return { ref, revealed };
}

/**
 * Tailwind-compatible class set used to style the revealed transition.
 * Spread `revealClasses(revealed)` onto the element's className.
 */
export function revealClasses(revealed: boolean): string {
  return `transition-all duration-700 ease-out ${
    revealed ? "opacity-100 translate-y-0" : "opacity-0 translate-y-3"
  }`;
}
