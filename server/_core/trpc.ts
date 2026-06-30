import { NOT_ADMIN_ERR_MSG, UNAUTHED_ERR_MSG } from '@shared/const';
import { initTRPC, TRPCError } from "@trpc/server";
import superjson from "superjson";
import type { TrpcContext } from "./context";

const t = initTRPC.context<TrpcContext>().create({
  transformer: superjson,
  // In production, don't leak internal exception messages (DB driver errors,
  // hostnames, stack fragments) for unexpected server errors. Client-facing
  // errors (zod / BAD_REQUEST / FORBIDDEN etc.) keep their messages.
  errorFormatter({ shape, error }) {
    if (
      process.env.NODE_ENV === "production" &&
      error.code === "INTERNAL_SERVER_ERROR"
    ) {
      return { ...shape, message: "Internal server error" };
    }
    return shape;
  },
});

export const router = t.router;
export const publicProcedure = t.procedure;

const requireUser = t.middleware(async opts => {
  const { ctx, next } = opts;

  if (!ctx.user) {
    throw new TRPCError({ code: "UNAUTHORIZED", message: UNAUTHED_ERR_MSG });
  }

  return next({
    ctx: {
      ...ctx,
      user: ctx.user,
    },
  });
});

export const protectedProcedure = t.procedure.use(requireUser);

export const adminProcedure = t.procedure.use(
  t.middleware(async opts => {
    const { ctx, next } = opts;

    // Admin is granted via EITHER the legacy Manus OAuth session (role 'admin')
    // OR an allowlisted Privy identity (ADMIN_PRIVY_ALLOWLIST). Either path is
    // sufficient; both are fail-closed.
    const isManusAdmin = ctx.user?.role === 'admin';
    const isPrivyAdmin = ctx.privyUser?.isAdmin === true;

    if (!isManusAdmin && !isPrivyAdmin) {
      throw new TRPCError({ code: "FORBIDDEN", message: NOT_ADMIN_ERR_MSG });
    }

    return next({
      ctx: {
        ...ctx,
        user: ctx.user,
        privyUser: ctx.privyUser,
      },
    });
  }),
);

// Validates an inline service token supplied by `adminSeed.*` style CLI/CI
// callers. Throws a proper TRPCError (not a raw string) on mismatch. Uses
// constant-time comparison to avoid timing side-channels.
//
// If process.env.ADMIN_TOKEN is unset the gate is closed — there is no
// implicit-open fallback.
export function assertAdminToken(supplied: string): void {
  const expected = process.env.ADMIN_TOKEN;
  if (
    !expected ||
    typeof supplied !== "string" ||
    supplied.length !== expected.length ||
    !timingSafeEqualStr(supplied, expected)
  ) {
    throw new TRPCError({ code: "FORBIDDEN", message: NOT_ADMIN_ERR_MSG });
  }
}

function timingSafeEqualStr(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let mismatch = 0;
  for (let i = 0; i < a.length; i++) {
    mismatch |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return mismatch === 0;
}
