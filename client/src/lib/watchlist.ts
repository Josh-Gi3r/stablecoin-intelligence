/**
 * Watchlist hook. Backed by localStorage when the user is signed out, and by
 * the server (tRPC watchlist procedures) when signed in via Privy. The signed-
 * in view is authoritative once auth is wired; the local list still survives
 * sign-out and merges on the next sign-in via the migrate() helper.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { trpc } from "@/lib/trpc";
import { usePrivyAuth } from "@/lib/privy";

const STORAGE_KEY = "stablecoinintel:watchlist";

function read(): Set<string> {
  if (typeof window === "undefined") return new Set();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return new Set();
    const arr = JSON.parse(raw);
    return new Set(Array.isArray(arr) ? arr : []);
  } catch {
    return new Set();
  }
}

function write(set: Set<string>) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(Array.from(set)));
  } catch {
    // Quota exceeded or private-mode: silently ignore. Watchlist falls back to
    // in-memory only for this session.
  }
}

export function useWatchlist() {
  const { authenticated } = usePrivyAuth();
  const [localItems, setLocalItems] = useState<Set<string>>(() => read());

  // Server-backed list when signed in.
  const serverQuery = trpc.stablecoins.watchlistMine.useQuery(undefined, {
    enabled: authenticated,
    staleTime: 60 * 1000,
  });
  const toggleMutation = trpc.stablecoins.watchlistToggle.useMutation({
    onSuccess: () => serverQuery.refetch(),
  });

  useEffect(() => {
    // Sync across tabs for the localStorage fallback.
    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY) setLocalItems(read());
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const items = useMemo<Set<string>>(() => {
    if (authenticated && serverQuery.data) return new Set(serverQuery.data);
    return localItems;
  }, [authenticated, serverQuery.data, localItems]);

  const has = useCallback((id: string) => items.has(id), [items]);

  const toggle = useCallback((id: string) => {
    if (authenticated) {
      toggleMutation.mutate({ coinId: id });
      return;
    }
    setLocalItems((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      write(next);
      return next;
    });
  }, [authenticated, toggleMutation]);

  const clear = useCallback(() => {
    setLocalItems(new Set());
    write(new Set());
  }, []);

  return { items, has, toggle, clear };
}
