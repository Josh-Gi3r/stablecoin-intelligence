/**
 * Eager auth context — the single source of auth state for the app. Nothing
 * here imports `@privy-io/react-auth`; the heavy SDK (the `wallet` chunk,
 * ~1.1MB gzip) lives in ./privy-runtime and is loaded LAZILY, only when auth is
 * actually needed:
 *
 *   • the user clicks "Sign in"            → login() activates the runtime
 *   • an /admin route is visited           → admins get their session resolved
 *   • a prior Privy session is in storage  → returning users restore on idle
 *                                            (after first paint, so a cold
 *                                            anonymous load — what PageSpeed
 *                                            measures — never fetches the chunk)
 *
 * Before activation the context reports `{ ready: true, authenticated: false }`,
 * exactly how the old adapter behaved when PrivyProvider was unmounted.
 *
 *   ⚠️  `ready` MUST default to true: Header only renders the sign-in button
 *       when ready, and that button is what triggers activation. Defaulting it
 *       false would hide the button and make sign-in unreachable.
 */
import {
  createContext,
  lazy,
  Suspense,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useLocation } from "wouter";

const PRIVY_APP_ID = (import.meta as any).env?.VITE_PRIVY_APP_ID as
  | string
  | undefined;

// Dynamic import = the wallet chunk stays async. Do NOT make this static.
const PrivyRuntime = lazy(() => import("./privy-runtime"));

export interface AuthState {
  ready: boolean;
  authenticated: boolean;
  user: unknown | null;
}

export interface PrivyApi {
  login: () => void;
  logout: () => void | Promise<void>;
}

export interface AuthContextValue extends AuthState {
  login: () => void;
  logout: () => void | Promise<void>;
}

const noop = () => {};

const AuthContext = createContext<AuthContextValue>({
  ready: true,
  authenticated: false,
  user: null,
  login: noop,
  logout: noop,
});

export function useAuthContext(): AuthContextValue {
  return useContext(AuthContext);
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [activated, setActivated] = useState(false);
  const [pendingLogin, setPendingLogin] = useState(false);
  const [state, setState] = useState<AuthState>({
    ready: true,
    authenticated: false,
    user: null,
  });
  const apiRef = useRef<PrivyApi | null>(null);
  const [location] = useLocation();

  const login = useCallback(() => {
    if (!PRIVY_APP_ID) return; // unconfigured (local dev) — no-op, as before
    if (apiRef.current) {
      apiRef.current.login(); // SDK already loaded — open the modal directly
      return;
    }
    setPendingLogin(true); // load the SDK, then auto-open (see PrivyBridge)
    setActivated(true);
  }, []);

  const logout = useCallback(() => apiRef.current?.logout(), []);

  // Auto-activate without a click: admin routes always, prior sessions on idle.
  useEffect(() => {
    if (!PRIVY_APP_ID || activated) return;
    if (location.startsWith("/admin")) {
      setActivated(true);
      return;
    }
    const hasPriorSession =
      typeof window !== "undefined" &&
      Object.keys(window.localStorage).some((k) => k.startsWith("privy:"));
    if (!hasPriorSession) return;
    const w = window as any;
    const schedule: (cb: () => void) => number =
      w.requestIdleCallback?.bind(w) ?? ((cb: () => void) => w.setTimeout(cb, 1500));
    const cancel: (id: number) => void =
      w.cancelIdleCallback?.bind(w) ?? ((id: number) => w.clearTimeout(id));
    const id = schedule(() => setActivated(true));
    return () => cancel(id);
  }, [location, activated]);

  // Receive live state from the lazy runtime. Bail when nothing meaningful
  // changed so a fresh Privy `user`/fn identity can't spin a render loop.
  const handleState = useCallback((next: AuthState, api: PrivyApi) => {
    apiRef.current = api; // ref update — no re-render
    setState((prev) =>
      prev.ready === next.ready &&
      prev.authenticated === next.authenticated &&
      prev.user === next.user
        ? prev
        : next,
    );
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({ ...state, login, logout }),
    [state, login, logout],
  );

  return (
    <AuthContext.Provider value={value}>
      {children}
      {activated && PRIVY_APP_ID && (
        <Suspense fallback={null}>
          <PrivyRuntime
            appId={PRIVY_APP_ID}
            pendingLogin={pendingLogin}
            onState={handleState}
          />
        </Suspense>
      )}
    </AuthContext.Provider>
  );
}
