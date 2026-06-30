/**
 * Admin authorization for Privy-authenticated users.
 *
 * The end-user Privy path (`verifyPrivyToken`) only proves *who* a caller is.
 * This module decides whether that identity is an Stablecoin Intelligence admin by matching it
 * against `ADMIN_PRIVY_ALLOWLIST` (comma-separated list of emails, wallet
 * addresses, and/or Privy DIDs — case-insensitive).
 *
 * Privy access tokens usually carry only the DID (`sub`), not the user's email
 * or wallet. So when the allowlist is keyed by email/wallet we resolve the
 * caller's linked accounts authoritatively via Privy's REST API using the app
 * secret. Results are cached briefly to avoid a network round-trip per request.
 *
 * Fail-closed: any error (missing config, network failure, unknown user)
 * resolves to `false`. There is no implicit-open path.
 */

const PRIVY_APP_ID = process.env.PRIVY_APP_ID;
const PRIVY_APP_SECRET = process.env.PRIVY_APP_SECRET;
const PRIVY_API_BASE = "https://auth.privy.io/api/v1";

/** Parsed, normalized allowlist. Empty array => admin gate is fully closed. */
function getAllowlist(): string[] {
  return (process.env.ADMIN_PRIVY_ALLOWLIST ?? "")
    .split(",")
    .map(s => s.trim().toLowerCase())
    .filter(Boolean);
}

// did -> { isAdmin, expiresAt }. Caches both positive and negative results so
// a non-admin user can't trigger a Privy API call on every request.
const cache = new Map<string, { isAdmin: boolean; expiresAt: number }>();
const CACHE_TTL_MS = 5 * 60 * 1000;

type PrivyLinkedAccount = {
  type?: string;
  address?: string;
  email?: string;
};

/**
 * Fetch a Privy user's linked accounts (emails + wallet addresses) by DID.
 * Returns lowercased identifiers, or null if the lookup can't be performed.
 */
async function fetchPrivyIdentifiers(did: string): Promise<string[] | null> {
  if (!PRIVY_APP_ID || !PRIVY_APP_SECRET) return null;

  const auth = Buffer.from(`${PRIVY_APP_ID}:${PRIVY_APP_SECRET}`).toString("base64");
  let resp: Response;
  try {
    resp = await fetch(`${PRIVY_API_BASE}/users/${encodeURIComponent(did)}`, {
      headers: {
        Authorization: `Basic ${auth}`,
        "privy-app-id": PRIVY_APP_ID,
        "Content-Type": "application/json",
      },
      signal: AbortSignal.timeout(8000),
    });
  } catch (err) {
    console.warn("[privyAdmin] Privy user lookup failed:", (err as Error).message);
    return null;
  }

  if (!resp.ok) {
    console.warn(`[privyAdmin] Privy user lookup ${resp.status} ${resp.statusText}`);
    return null;
  }

  const data = (await resp.json().catch(() => null)) as
    | { linked_accounts?: PrivyLinkedAccount[] }
    | null;
  if (!data?.linked_accounts) return [];

  const ids: string[] = [];
  for (const acct of data.linked_accounts) {
    if (acct.address) ids.push(acct.address.toLowerCase());
    if (acct.email) ids.push(acct.email.toLowerCase());
  }
  return ids;
}

/**
 * Returns true if the given Privy identity is an allowlisted admin.
 *
 * @param did        Privy DID from the verified token (`sub`).
 * @param tokenEmail Email claim if present on the token (avoids a lookup when
 *                   the allowlist is email-keyed and the token already carries it).
 */
export async function isPrivyAdmin(
  did: string,
  tokenEmail?: string | null
): Promise<boolean> {
  const allowlist = getAllowlist();
  if (!did || allowlist.length === 0) return false;

  // Direct matches we can settle without a network call.
  if (allowlist.includes(did.toLowerCase())) return true;
  if (tokenEmail && allowlist.includes(tokenEmail.toLowerCase())) return true;

  const cached = cache.get(did);
  if (cached && cached.expiresAt > nowMs()) return cached.isAdmin;

  const identifiers = await fetchPrivyIdentifiers(did);
  // Lookup unavailable: don't poison the cache, just deny this request.
  if (identifiers === null) return false;

  const isAdmin = identifiers.some(id => allowlist.includes(id));
  cache.set(did, { isAdmin, expiresAt: nowMs() + CACHE_TTL_MS });
  return isAdmin;
}

// Wrapped so the unavailability of Date.now() in some sandboxes is isolated to
// one spot; cache TTL degrades gracefully if it ever throws.
function nowMs(): number {
  try {
    return Date.now();
  } catch {
    return 0;
  }
}
