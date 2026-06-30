import {
  COOKIE_NAME,
  OAUTH_STATE_COOKIE,
  OAUTH_STATE_TTL_MS,
  ONE_YEAR_MS,
} from "@shared/const";
import { parse as parseCookieHeader } from "cookie";
import { randomBytes, timingSafeEqual } from "node:crypto";
import type { Express, Request, Response } from "express";
import * as db from "../db";
import { getSessionCookieOptions } from "./cookies";
import { sdk } from "./sdk";

function getQueryParam(req: Request, key: string): string | undefined {
  const value = req.query[key];
  return typeof value === "string" ? value : undefined;
}

function readCookie(req: Request, name: string): string | undefined {
  const header = req.headers.cookie;
  if (!header) return undefined;
  const parsed = parseCookieHeader(header);
  return parsed[name];
}

function constantTimeStringEq(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  const aBuf = Buffer.from(a);
  const bBuf = Buffer.from(b);
  if (aBuf.length !== bBuf.length) return false;
  return timingSafeEqual(aBuf, bBuf);
}

export function registerOAuthRoutes(app: Express) {
  // /api/oauth/start
  // Generates a random CSRF nonce, stores it in an httpOnly+SameSite=Lax
  // cookie, then 302-redirects to the OAuth portal with state=<nonce>.
  // The portal will round-trip the nonce back via /api/oauth/callback where
  // we compare it against the cookie. Replaces the previous design where
  // state was base64(redirectUri) — predictable and CSRF-defenceless.
  app.get("/api/oauth/start", (req: Request, res: Response) => {
    const oauthPortalUrl = process.env.VITE_OAUTH_PORTAL_URL;
    const appId = process.env.VITE_APP_ID;

    if (!oauthPortalUrl || !appId) {
      res.status(500).json({ error: "OAuth not configured" });
      return;
    }

    const nonce = randomBytes(32).toString("base64url");
    const sessionOpts = getSessionCookieOptions(req);
    res.cookie(OAUTH_STATE_COOKIE, nonce, {
      ...sessionOpts,
      sameSite: "lax",
      maxAge: OAUTH_STATE_TTL_MS,
    });

    const origin = `${req.protocol}://${req.get("host")}`;
    const redirectUri = `${origin}/api/oauth/callback`;

    const url = new URL(`${oauthPortalUrl}/app-auth`);
    url.searchParams.set("appId", appId);
    url.searchParams.set("redirectUri", redirectUri);
    url.searchParams.set("state", nonce);
    url.searchParams.set("type", "signIn");

    res.redirect(302, url.toString());
  });

  app.get("/api/oauth/callback", async (req: Request, res: Response) => {
    const code = getQueryParam(req, "code");
    const state = getQueryParam(req, "state");
    const cookieState = readCookie(req, OAUTH_STATE_COOKIE);

    if (!code || !state) {
      res.status(400).json({ error: "code and state are required" });
      return;
    }

    // CSRF gate: the state echoed back from the OAuth portal must match the
    // nonce we set in the cookie at /api/oauth/start. Mismatch ⇒ either the
    // user started the flow elsewhere, the cookie expired, or this is a
    // forged callback.
    if (!cookieState || !constantTimeStringEq(state, cookieState)) {
      res.clearCookie(OAUTH_STATE_COOKIE, { path: "/" });
      res.status(400).json({ error: "invalid oauth state" });
      return;
    }

    // Clear the nonce immediately so it can't be replayed.
    res.clearCookie(OAUTH_STATE_COOKIE, { path: "/" });

    try {
      const tokenResponse = await sdk.exchangeCodeForToken(code, state);
      const userInfo = await sdk.getUserInfo(tokenResponse.accessToken);

      if (!userInfo.openId) {
        res.status(400).json({ error: "openId missing from user info" });
        return;
      }

      await db.upsertUser({
        openId: userInfo.openId,
        name: userInfo.name || null,
        email: userInfo.email ?? null,
        loginMethod: userInfo.loginMethod ?? userInfo.platform ?? null,
        lastSignedIn: new Date(),
      });

      const sessionToken = await sdk.createSessionToken(userInfo.openId, {
        name: userInfo.name || "",
        expiresInMs: ONE_YEAR_MS,
      });

      const cookieOptions = getSessionCookieOptions(req);
      res.cookie(COOKIE_NAME, sessionToken, { ...cookieOptions, maxAge: ONE_YEAR_MS });

      res.redirect(302, "/");
    } catch (error) {
      console.error("[OAuth] Callback failed", error);
      res.status(500).json({ error: "OAuth callback failed" });
    }
  });
}
