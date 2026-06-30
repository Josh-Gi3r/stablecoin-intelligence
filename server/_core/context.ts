import type { CreateExpressContextOptions } from "@trpc/server/adapters/express";
import type { User } from "../../shared/types";
import { sdk } from "./sdk";
import { verifyPrivyToken, type PrivyUser } from "./privyAuth";

export type TrpcContext = {
  req: CreateExpressContextOptions["req"];
  res: CreateExpressContextOptions["res"];
  /** Manus OAuth user — keeps the admin path working unchanged. */
  user: User | null;
  /** Privy end-user, set when an Authorization: Bearer token validates. */
  privyUser: PrivyUser | null;
};

export async function createContext(
  opts: CreateExpressContextOptions
): Promise<TrpcContext> {
  let user: User | null = null;

  try {
    user = await sdk.authenticateRequest(opts.req);
  } catch (error) {
    // Authentication is optional for public procedures.
    user = null;
  }

  // Privy end-user auth runs in parallel; ignored if no header / no env vars.
  let privyUser: PrivyUser | null = null;
  const authHeader = (opts.req.headers['authorization'] as string | undefined) ?? undefined;
  if (authHeader) {
    privyUser = await verifyPrivyToken(authHeader);
  }

  return {
    req: opts.req,
    res: opts.res,
    user,
    privyUser,
  };
}
