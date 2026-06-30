import { useCallback, useRef } from 'react';

/**
 * useLongPress — fires onLongPress after the user touches and holds for `ms`.
 * Cancels on move, scroll, or release. Pairs with onContextMenu on desktop for
 * a single context-menu trigger that works on both surfaces.
 */
export function useLongPress(onLongPress: (e: { clientX: number; clientY: number }) => void, ms = 450) {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fired = useRef(false);
  const start = useRef<{ x: number; y: number } | null>(null);

  const clear = useCallback(() => {
    if (timer.current) {
      clearTimeout(timer.current);
      timer.current = null;
    }
    start.current = null;
  }, []);

  const onTouchStart = useCallback((e: React.TouchEvent) => {
    fired.current = false;
    const t = e.touches[0];
    start.current = { x: t.clientX, y: t.clientY };
    timer.current = setTimeout(() => {
      fired.current = true;
      onLongPress({ clientX: t.clientX, clientY: t.clientY });
    }, ms);
  }, [onLongPress, ms]);

  const onTouchMove = useCallback((e: React.TouchEvent) => {
    if (!start.current) return;
    const t = e.touches[0];
    if (Math.abs(t.clientX - start.current.x) > 8 || Math.abs(t.clientY - start.current.y) > 8) {
      clear();
    }
  }, [clear]);

  const onTouchEnd = useCallback(() => {
    clear();
  }, [clear]);

  return { onTouchStart, onTouchMove, onTouchEnd, onTouchCancel: onTouchEnd };
}
