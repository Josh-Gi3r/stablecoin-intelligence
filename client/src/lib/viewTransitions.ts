/**
 * View Transitions API — install once at app boot.
 *
 * Patches window.history.pushState/replaceState so that SPA navigation done
 * via wouter (or anything else that calls these) automatically runs inside
 * a document.startViewTransition() callback. Browsers without the API fall
 * back to plain navigation; nothing breaks.
 *
 * The callback returns a promise that resolves after two animation frames,
 * giving React time to re-render before the browser snapshots the new DOM.
 */

type DocumentWithVT = Document & {
  startViewTransition?: (cb: () => void | Promise<void>) => { finished: Promise<void> };
};

let installed = false;

export function installViewTransitions() {
  if (installed) return;
  if (typeof window === "undefined") return;

  const doc = document as DocumentWithVT;
  if (typeof doc.startViewTransition !== "function") return;

  const origPush = window.history.pushState.bind(window.history);
  const origReplace = window.history.replaceState.bind(window.history);

  const wrap = (orig: typeof window.history.pushState) =>
    function patched(this: History, ...args: Parameters<typeof window.history.pushState>) {
      // Skip when navigating to the same URL — no transition needed.
      const nextUrl = args[2];
      if (nextUrl && typeof nextUrl === "string") {
        try {
          const next = new URL(nextUrl, window.location.href);
          if (next.href === window.location.href) {
            return orig(...args);
          }
        } catch {
          // Bad URL — fall through to normal path.
        }
      }

      doc.startViewTransition!(
        () =>
          new Promise<void>((resolve) => {
            orig(...args);
            // Wait two frames so React finishes the resulting re-render
            // before the browser captures the new DOM snapshot.
            requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
          })
      );
    };

  window.history.pushState = wrap(origPush) as typeof window.history.pushState;
  window.history.replaceState = wrap(origReplace) as typeof window.history.replaceState;

  installed = true;
}
