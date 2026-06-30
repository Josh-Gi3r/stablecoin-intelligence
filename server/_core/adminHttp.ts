import type { Request, Response, NextFunction } from "express";
import { verifyPrivyToken } from "./privyAuth";

function timingSafeEqualStr(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let mismatch = 0;
  for (let i = 0; i < a.length; i++) mismatch |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return mismatch === 0;
}

/**
 * Auth gate for the raw `/api/admin/*` Express routes (which live outside tRPC
 * and would otherwise be unauthenticated). Accepts EITHER an `x-admin-token`
 * header matching `ADMIN_TOKEN` (CI/ops) OR an allowlisted Privy admin
 * (`Authorization: Bearer <token>`). Fail-closed — no implicit-open path.
 */
export async function requireAdminHttp(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  const expected = process.env.ADMIN_TOKEN;
  const supplied = (req.headers["x-admin-token"] as string) || "";
  if (
    expected &&
    supplied.length === expected.length &&
    timingSafeEqualStr(supplied, expected)
  ) {
    return next();
  }

  const authHeader = req.headers["authorization"] as string | undefined;
  if (authHeader) {
    try {
      const privyUser = await verifyPrivyToken(authHeader);
      if (privyUser?.isAdmin) return next();
    } catch {
      // fall through to 403
    }
  }

  res.status(403).json({ error: "forbidden" });
}
