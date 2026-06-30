/**
 * Privy adapter — the stable surface the rest of the app codes against
 * (Header, AdminLayout, watchlist all call `usePrivyAuth()`). It no longer
 * imports `@privy-io/react-auth`: auth state comes from the eager AuthContext,
 * and the heavy SDK is lazy-loaded by ./privy-runtime only when needed. This is
 * what keeps the ~1.1MB gzip wallet chunk off the initial page load.
 *
 * The return shape is unchanged, so consumers did not need to change.
 */
import { useAuthContext } from "./auth-context";

export function usePrivyAuth() {
  const { ready, authenticated, user, login, logout } = useAuthContext();
  return { ready, authenticated, user, login, logout };
}
