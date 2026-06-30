import { Link, useLocation } from "wouter";
import { Menu, X, Home, Newspaper, DollarSign, BookOpen, Shield, ChevronDown, Search } from "lucide-react";
import { useEffect, useState } from "react";
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { prefetchRoute } from "@/lib/routePrefetch";

// The data lenses live under one "Stablecoins" dropdown so the top nav stays lean
// no matter how many ways we add to dissect the data.
const STABLECOIN_LENSES = [
  { href: "/stablecoins", label: "All stablecoins" },
  { href: "/market",      label: "Market intelligence" },
  { href: "/flow",        label: "Issuance flow" },
  { href: "/chains",      label: "By chain" },
  { href: "/currencies",  label: "By currency" },
  { href: "/yield",       label: "By yield" },
  { href: "/backing",     label: "By backing" },
  { href: "/ramps",       label: "On/off ramps" },
];

type NavItem = { href: string; label: string } | { label: string; lenses: typeof STABLECOIN_LENSES };

const NAV_ITEMS: NavItem[] = [
  { href: "/news", label: "NEWS" },
  { label: "STABLECOINS", lenses: STABLECOIN_LENSES },
  { href: "/safety", label: "SAFETY" },
  { href: "/fx-directory", label: "FX DIRECTORY" },
  { href: "/knowledge", label: "KNOWLEDGE" },
  { href: "/developers", label: "DEVELOPERS" },
];

const MOBILE_NAV = [
  { href: "/", label: "Home", icon: Home },
  { href: "/news", label: "News", icon: Newspaper },
  { href: "/stablecoins", label: "Coins", icon: DollarSign },
  { href: "/safety", label: "Safety", icon: Shield },
  { href: "/knowledge", label: "Learn", icon: BookOpen },
];

// Detect a mobile-class viewport — we render the floating pill nav whenever
// the window is ≤768px, regardless of pointer type. The earlier rule was
// `(pointer: coarse) and (max-width: 768px)`, which silently failed on
// Brave/Chrome iOS where `pointer: coarse` is unreliable — the pill nav
// vanished entirely (Josh 2026-05-28 screenshot). Narrow desktop windows
// also show the pill now; that's fine — it's the only persistent nav at
// that width since the top header collapses to a burger.
//
// `any-pointer: coarse` is an additional positive signal (laptops with
// touchscreens, tablets, phones) but is NOT required — `max-width: 768px`
// alone is the source of truth.
function useIsMobileDevice(): boolean {
  const [isMobile, setIsMobile] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.matchMedia('(max-width: 768px)').matches;
  });
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mql = window.matchMedia('(max-width: 768px)');
    const onChange = (e: MediaQueryListEvent) => setIsMobile(e.matches);
    mql.addEventListener('change', onChange);
    return () => mql.removeEventListener('change', onChange);
  }, []);
  return isMobile;
}

// iOS Safari / Brave bottom URL toolbar OVERLAYS the viewport. A nav at
// `position: fixed; bottom: 0` sits BEHIND that toolbar — invisible until
// the user scrolls down enough to retract the chrome. The visualViewport
// API gives us the actually-visible height; the delta from window.innerHeight
// is the chrome overlay we have to offset.
//
// Returns a px value: 0 on desktop / chrome-hidden, ~50-90 when iOS bottom
// chrome is visible. Bind via inline style so the nav repositions instantly
// on scroll-driven chrome show/hide.
function useIOSChromeOffset(): number {
  const [offset, setOffset] = useState<number>(0);
  useEffect(() => {
    if (typeof window === 'undefined' || !window.visualViewport) return;
    const vv = window.visualViewport;
    const update = () => {
      const chromeBottom = window.innerHeight - vv.height - vv.offsetTop;
      setOffset(Math.max(0, Math.round(chromeBottom)));
    };
    update();
    vv.addEventListener('resize', update);
    vv.addEventListener('scroll', update);
    return () => {
      vv.removeEventListener('resize', update);
      vv.removeEventListener('scroll', update);
    };
  }, []);
  return offset;
}

export default function Header() {
  const [location] = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const isMobileDevice = useIsMobileDevice();
  const iosChromeOffset = useIOSChromeOffset();

  const isActive = (href: string) => {
    if (href === "/") return location === "/";
    return location.startsWith(href);
  };

  return (
    <>
      {/* ─── Desktop / Tablet Header ─────────────────────────────────────────── */}
      <header className="fixed top-0 left-0 right-0 z-50 bg-white/95 backdrop-blur-sm border-b border-gray-200 font-sans h-[53px]">
        <div
          className="h-full flex items-center justify-between"
          style={{
            maxWidth: "var(--page-max-width)",
            marginLeft: "auto",
            marginRight: "auto",
            paddingLeft: "var(--page-gutter-mobile)",
            paddingRight: "var(--page-gutter-mobile)",
          }}
        >
          {/* Logo */}
          <Link href="/" aria-label="Stablecoin Intelligence Home">
            <img
              src="/stablecoinintel-logo-new.webp"
              alt="Stablecoin Intelligence - Stablecoin Intelligence Platform"
              className="h-3.5 sm:h-4"
            />
          </Link>

          {/* Desktop Nav */}
          <nav className="hidden md:flex items-center gap-1" aria-label="Main navigation">
            {NAV_ITEMS.map((item) =>
              "lenses" in item ? (
                <DropdownMenu key={item.label}>
                  <DropdownMenuTrigger
                    onMouseEnter={() => prefetchRoute("/stablecoins")}
                    onFocus={() => prefetchRoute("/stablecoins")}
                    className={`relative px-4 py-1.5 text-sm font-semibold tracking-wide transition-colors inline-flex items-center gap-1 outline-none ${
                      item.lenses.some((l) => isActive(l.href)) ? "text-[#00D26A]" : "text-gray-500 hover:text-gray-900"
                    }`}
                  >
                    {item.label}
                    <ChevronDown className="w-3 h-3" />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start" className="border border-black/20 rounded-none shadow-md min-w-[190px]">
                    {item.lenses.map((l) => (
                      <DropdownMenuItem key={l.href} asChild className="cursor-pointer">
                        <Link
                          href={l.href}
                          onMouseEnter={() => prefetchRoute(l.href)}
                          onFocus={() => prefetchRoute(l.href)}
                          className={`block px-3 py-2 text-sm ${isActive(l.href) ? "text-[#00D26A] font-bold" : "text-gray-700"}`}
                        >
                          {l.label}
                        </Link>
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>
              ) : (
                <Link
                  key={item.href}
                  href={item.href}
                  onMouseEnter={() => prefetchRoute(item.href)}
                  onFocus={() => prefetchRoute(item.href)}
                  className={`relative px-4 py-1.5 text-sm font-semibold tracking-wide transition-colors ${
                    isActive(item.href) ? "text-[#00D26A]" : "text-gray-500 hover:text-gray-900"
                  }`}
                >
                  {item.label}
                  {isActive(item.href) && <span className="absolute bottom-0 left-4 right-4 h-0.5 bg-[#00D26A]" />}
                </Link>
              )
            )}
          </nav>

          <div className="flex items-center gap-2">
            {/* Universal search trigger — opens SearchModal (cmd+K also works) */}
            <button
              onClick={() => {
                const e = new KeyboardEvent('keydown', { key: 'k', metaKey: true, bubbles: true });
                document.dispatchEvent(e);
              }}
              title="Search (⌘K)"
              className="hidden md:flex items-center gap-1.5 border border-gray-200 bg-white px-2.5 py-1.5 text-xs text-gray-400 hover:border-gray-400 hover:text-gray-600 transition rounded-sm"
            >
              <Search size={12} />
              <span className="font-mono">⌘K</span>
            </button>

            {/* Mobile hamburger (tablet only — phones use bottom nav) */}
            <button
              className="md:hidden sm:flex hidden p-2 text-gray-600 hover:text-[#00D26A] transition"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              aria-label="Toggle menu"
              aria-expanded={mobileMenuOpen}
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Tablet dropdown menu */}
        {mobileMenuOpen && (
          <div className="sm:block md:hidden border-t border-gray-200 bg-white shadow-lg">
            <nav className="flex flex-col" aria-label="Mobile navigation">
              {NAV_ITEMS.map((item) =>
                "lenses" in item
                  ? item.lenses.map((l) => (
                      <Link
                        key={l.href}
                        href={l.href}
                        className={`px-6 py-3 text-sm font-semibold tracking-wide border-b border-gray-100 transition-colors ${
                          isActive(l.href) ? "text-[#00D26A] bg-gray-50" : "text-gray-700 hover:bg-gray-50"
                        }`}
                        onClick={() => setMobileMenuOpen(false)}
                      >
                        {l.label}
                      </Link>
                    ))
                  : (
                    <Link
                      key={item.href}
                      href={item.href}
                      className={`px-6 py-3.5 text-sm font-semibold tracking-wide border-b border-gray-100 transition-colors ${
                        isActive(item.href) ? "text-[#00D26A] bg-gray-50" : "text-gray-700 hover:bg-gray-50"
                      }`}
                      onClick={() => setMobileMenuOpen(false)}
                    >
                      {item.label}
                    </Link>
                  )
              )}
            </nav>
          </div>
        )}
      </header>

      {/* ─── Mobile Bottom Tab Bar — Direction C floating pill ──────────────
          Phone DEVICES only (touch + ≤768px). Tablets and narrow desktop
          windows get the hamburger in the top header. Design ported from
          /Users/josh/Desktop/stablecoinintel mobile latest/screen-c.jsx (FloatingNavC).
          Black rounded pill, centred at bottom, active item highlighted by
          green pill background + label visible. ──────────────────────── */}
      {isMobileDevice && (
        <nav
          className="fixed left-1/2 -translate-x-1/2 z-50 flex gap-0.5 bg-[#0b0f10] rounded-full px-2.5 py-1.5 shadow-[0_12px_28px_rgba(0,0,0,0.35)]"
          aria-label="Mobile tab navigation"
          style={{
            // 14px floating gap + iPhone home-indicator safe area + iOS
            // Safari/Brave bottom chrome offset (visualViewport-derived).
            bottom: `calc(14px + env(safe-area-inset-bottom, 0px) + ${iosChromeOffset}px)`,
            transition: "bottom 200ms ease",
          }}
        >
          {MOBILE_NAV.map(({ href, label, icon: Icon }) => {
            const active = isActive(href);
            return (
              <Link
                key={href}
                href={href}
                className={`flex items-center gap-1.5 rounded-full text-xs font-bold tracking-[-0.01em] transition-colors ${
                  active ? "px-4 py-2 bg-[#00d26a] text-black" : "px-3 py-2 text-white"
                }`}
                aria-current={active ? "page" : undefined}
              >
                <Icon size={16} strokeWidth={2.2} />
                {active && label}
              </Link>
            );
          })}
        </nav>
      )}

      {/* Spacer so floating pill doesn't cover bottom content (mobile only) */}
      {isMobileDevice && (
        <div className="h-20" aria-hidden="true" style={{ paddingBottom: "env(safe-area-inset-bottom, 0px)" }} />
      )}
    </>
  );
}
