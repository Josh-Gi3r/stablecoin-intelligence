/**
 * LAZY Privy boundary — the ONLY module in the app that imports
 * `@privy-io/react-auth`. It is pulled in exclusively via a dynamic
 * `import()` from ./auth-context, which keeps the ~1.1MB gzip `wallet` chunk
 * (Privy + walletconnect/reown/viem/wagmi) OFF the initial critical path.
 *
 *   ⚠️  Do NOT import this file from eager code, and do NOT add a static
 *       `@privy-io/react-auth` import anywhere else — that re-pins the wallet
 *       chunk to the entry bundle and every anonymous visitor pays 1.1MB again.
 *
 * Architecture: the rest of the app reads auth from the eager AuthContext, so
 * PrivyProvider does NOT need to wrap <App/>. It only has to host the bridge
 * hook below; the bridge mirrors Privy's state up into AuthContext and forwards
 * the access token to tRPC.
 */
import { useEffect, useRef, useState } from "react";
import { PrivyProvider, usePrivy } from "@privy-io/react-auth";
import { trpc } from "@/lib/trpc";
import type { AuthState, PrivyApi } from "./auth-context";

interface PrivyRuntimeProps {
  appId: string;
  /** The user asked to sign in before the SDK had loaded — open the modal once ready. */
  pendingLogin: boolean;
  onState: (state: AuthState, api: PrivyApi) => void;
}

function PrivyBridge({
  pendingLogin,
  onState,
}: Omit<PrivyRuntimeProps, "appId">) {
  const p = usePrivy();
  const utils = trpc.useUtils();
  const openedRef = useRef(false);
  const [token, setToken] = useState<string | null>(null);

  // Mirror Privy state up into the eager AuthContext so consumers (Header,
  // AdminLayout, watchlist) see real auth without importing @privy-io.
  useEffect(() => {
    onState(
      { ready: p.ready, authenticated: p.authenticated, user: p.user ?? null },
      { login: p.login, logout: p.logout },
    );
  }, [p.ready, p.authenticated, p.user, p.login, p.logout, onState]);

  // If the user clicked "Sign in" before the chunk loaded, open the modal once
  // Privy is ready (and they aren't already authenticated). Latches so it fires
  // at most once; later clicks call p.login() directly via AuthContext.
  useEffect(() => {
    if (!pendingLogin || openedRef.current) return;
    if (p.ready && !p.authenticated) {
      openedRef.current = true;
      p.login();
    }
  }, [pendingLogin, p.ready, p.authenticated, p.login]);

  // ── Access-token bridge (moved verbatim from the old PrivyTokenBridge) ──────
  // Pull the token when auth flips.
  useEffect(() => {
    let cancelled = false;
    async function pull() {
      if (!p.authenticated || !p.getAccessToken) {
        setToken(null);
        return;
      }
      try {
        const t = await p.getAccessToken();
        if (!cancelled) setToken(t ?? null);
      } catch {
        if (!cancelled) setToken(null);
      }
    }
    pull();
    return () => {
      cancelled = true;
    };
  }, [p.authenticated, p.getAccessToken]);

  // Re-resolve identity + watchlist AFTER the token is on `window`, so the
  // refetch actually carries the Authorization header. Keyed on `token` (not
  // `authenticated`) to avoid racing the refetch ahead of the async token fetch.
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (token) {
      (window as any).__stablecoinintelAuthToken = token;
    } else {
      delete (window as any).__stablecoinintelAuthToken;
    }
    utils.auth.me.invalidate();
    utils.stablecoins.watchlistMine.invalidate();
  }, [token, utils]);

  return null;
}

export default function PrivyRuntime({
  appId,
  pendingLogin,
  onState,
}: PrivyRuntimeProps) {
  return (
    <PrivyProvider
      appId={appId}
      config={{
        loginMethods: ["email", "google", "twitter"],
        appearance: { theme: "light", accentColor: "#00D26A" },
      }}
    >
      <PrivyBridge pendingLogin={pendingLogin} onState={onState} />
    </PrivyProvider>
  );
}
