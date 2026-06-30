/**
 * Privy ID token verification middleware.
 *
 * Lives next to the existing Manus OAuth helpers in this directory. Privy now
 * backs both end-user auth (watchlist, polls, etc.) AND admin: a verified Privy
 * identity that matches `ADMIN_PRIVY_ALLOWLIST` is granted admin (see
 * `isPrivyAdmin`). The legacy Manus OAuth admin path still works in parallel
 * until it is retired.
 *
 * We verify the JWT against Privy's JWKS endpoint via `jose`. The remote key
 * set is cached in memory by `jose.createRemoteJWKSet`, so we don't pay a
 * network round-trip per request.
 */

import { createRemoteJWKSet, jwtVerify } from 'jose';
import { getDb } from '../db';
import { users } from '../../drizzle/schema';
import { eq } from 'drizzle-orm';
import { isPrivyAdmin } from './privyAdmin';

const PRIVY_JWKS_ENDPOINT = process.env.PRIVY_JWKS_ENDPOINT;
const PRIVY_APP_ID = process.env.PRIVY_APP_ID;

let jwks: ReturnType<typeof createRemoteJWKSet> | null = null;

function getJwks() {
  if (!PRIVY_JWKS_ENDPOINT) return null;
  if (!jwks) {
    jwks = createRemoteJWKSet(new URL(PRIVY_JWKS_ENDPOINT));
  }
  return jwks;
}

export type PrivyUser = {
  internalId: number;
  did: string;          // Privy DID, e.g. did:privy:xxxx
  email: string | null;
  name: string | null;
  isAdmin: boolean;     // true when the identity matches ADMIN_PRIVY_ALLOWLIST
};

/**
 * Verify a `Bearer <jwt>` Authorization header against Privy and resolve to
 * (or upsert) our internal user row. Returns null on any failure — callers
 * should treat null as "not signed in".
 */
export async function verifyPrivyToken(authHeader: string | undefined): Promise<PrivyUser | null> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  if (!PRIVY_APP_ID || !PRIVY_JWKS_ENDPOINT) return null;

  const token = authHeader.slice('Bearer '.length).trim();
  const keys = getJwks();
  if (!keys) return null;

  let payload: any;
  try {
    const result = await jwtVerify(token, keys, {
      issuer: 'privy.io',
      audience: PRIVY_APP_ID,
      // Local dev may run on a future-dated machine clock, which makes Privy's
      // real-wall-clock tokens look expired. Allow a wide tolerance in dev ONLY;
      // production stays strict (clockTolerance defaults to 0).
      ...(process.env.NODE_ENV === 'development' ? { clockTolerance: 60 * 60 * 24 * 730 } : {}),
    });
    payload = result.payload;
  } catch (err) {
    console.warn('[privyAuth] verify failed:', (err as Error).message);
    return null;
  }

  const did = String(payload.sub ?? '');
  if (!did) return null;

  const email = (payload.email as string) ?? null;
  const name = (payload.name as string) ?? null;

  // Resolve admin status against the allowlist (DID/email/wallet). Fail-closed.
  const isAdmin = await isPrivyAdmin(did, email);

  // Upsert the internal user row keyed by privyDid. Falls back to read-only
  // mode if the DB is unreachable so signed-in users still get a partial
  // experience.
  try {
    const db = await getDb();
    if (!db) {
      return { internalId: -1, did, email, name, isAdmin };
    }
    const existing = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.privyDid, did))
      .limit(1);
    if (existing.length > 0) {
      return { internalId: existing[0].id, did, email, name, isAdmin };
    }
    const inserted = await db
      .insert(users)
      .values({
        openId: `privy:${did}`,
        privyDid: did,
        name,
        email,
        loginMethod: 'privy',
        role: 'user',
        lastSignedIn: new Date(),
      })
      .returning({ id: users.id });
    return { internalId: inserted[0].id, did, email, name, isAdmin };
  } catch (err) {
    console.warn('[privyAuth] DB upsert failed:', (err as Error).message);
    return { internalId: -1, did, email, name, isAdmin };
  }
}
