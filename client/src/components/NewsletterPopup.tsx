import { useEffect, useState } from "react";
import { useLocation } from "wouter";
import { X, ArrowRight, Check, Mail } from "lucide-react";

const STORAGE_KEY = "stablecoinintel_newsletter_state_v1";

type StoredState = {
  status: "dismissed" | "subscribed";
  at: number;
};

function readState(): StoredState | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as StoredState;
  } catch {
    return null;
  }
}

function writeState(s: StoredState) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(s));
  } catch {
    // ignore quota errors
  }
}

const TIME_MS = 25_000;
const SCROLL_PCT = 0.6;
const SUPPRESSED_PATHS = ["/community", "/admin"];

/**
 * Global newsletter capture popup. Triggers once per browser, after the user
 * has either spent 25 seconds on the site or scrolled past 60% of any page,
 * whichever comes first. Suppressed on the Community page (already has its
 * own email form) and admin routes. Dismissals and subscriptions both
 * persist in localStorage so the popup never nags.
 */
export function NewsletterPopup() {
  const [location] = useLocation();
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [submitted, setSubmitted] = useState(false);

  const suppressed = SUPPRESSED_PATHS.some((p) => location.startsWith(p));

  useEffect(() => {
    if (suppressed) return;
    if (readState()) return; // already dismissed or subscribed

    let armed = true;
    const timer = window.setTimeout(() => {
      if (!armed) return;
      armed = false;
      setOpen(true);
    }, TIME_MS);

    function onScroll() {
      if (!armed) return;
      const docHeight = document.documentElement.scrollHeight - window.innerHeight;
      if (docHeight <= 0) return;
      const ratio = window.scrollY / docHeight;
      if (ratio >= SCROLL_PCT) {
        armed = false;
        clearTimeout(timer);
        setOpen(true);
      }
    }

    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      armed = false;
      clearTimeout(timer);
      window.removeEventListener("scroll", onScroll);
    };
  }, [suppressed]);

  function close(persist: "dismissed" | "subscribed") {
    writeState({ status: persist, at: Date.now() });
    setOpen(false);
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return;
    try {
      const list = JSON.parse(localStorage.getItem("stablecoinintel_newsletter_list") ?? "[]");
      if (!list.includes(email)) list.push(email);
      localStorage.setItem("stablecoinintel_newsletter_list", JSON.stringify(list));
    } catch {
      // ignore storage failures
    }
    setSubmitted(true);
    // Hold the "you're in" state for a moment then auto-close.
    window.setTimeout(() => close("subscribed"), 1800);
  }

  if (!open || suppressed) return null;

  return (
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center p-4"
      style={{
        backgroundColor: "rgba(0,0,0,0.45)",
        backdropFilter: "blur(8px)",
        WebkitBackdropFilter: "blur(8px)",
      }}
      role="dialog"
      aria-modal="true"
      aria-label="Subscribe to the Stablecoin Intelligence newsletter"
      onClick={() => close("dismissed")}
    >
      <div
        className="relative w-full max-w-md bg-white border-2 border-black shadow-[12px_12px_0_0_rgba(0,217,106,1)]"
        style={{ maxWidth: "min(28rem, calc(100vw - 2rem))" }}
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={() => close("dismissed")}
          className="absolute top-3 right-3 p-1.5 text-gray-500 hover:text-black transition"
          aria-label="Close newsletter popup"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="p-7">
          <div className="flex items-center gap-2 mb-3">
            <Mail className="w-4 h-4 text-[#00D26A]" />
            <span className="text-xs font-bold text-[#00D26A] tracking-widest uppercase">Stablecoin Intelligence Newsletter</span>
          </div>
          <h2 className="text-2xl font-bold leading-tight mb-3">
            The latest in stablecoin news, straight to your inbox.
          </h2>
          <p className="text-sm text-gray-700 mb-5 leading-relaxed">
            Weekly digest from the Stablecoin Intelligence newsroom: top stories, voices, indices, and what to watch in stablecoins, PayFi, and the agentic economy.
          </p>

          {submitted ? (
            <div className="border border-black p-4 bg-[#00D26A]/10">
              <div className="flex items-center gap-2 mb-1">
                <Check className="w-4 h-4 text-[#00D26A]" />
                <span className="text-sm font-bold">You're in.</span>
              </div>
              <p className="text-xs text-gray-700">
                Your first dispatch will land in the next issue.
              </p>
            </div>
          ) : (
            <form onSubmit={handleSubmit}>
              <div className="flex flex-col sm:flex-row gap-2 mb-3">
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@yourdomain.com"
                  className="flex-1 px-3 py-2 border border-black text-base focus:outline-none focus:ring-2 focus:ring-[#00D26A]"
                  style={{ fontSize: "16px" }}
                />
                <button
                  type="submit"
                  className="px-4 py-2 bg-black text-white text-sm font-bold uppercase tracking-wider hover:bg-[#00D26A] hover:text-black transition flex items-center justify-center gap-1"
                >
                  Join <ArrowRight className="w-4 h-4" />
                </button>
              </div>
              <button
                type="button"
                onClick={() => close("dismissed")}
                className="block w-full text-center text-[11px] uppercase tracking-widest text-gray-500 hover:text-black transition"
              >
                No thanks
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
