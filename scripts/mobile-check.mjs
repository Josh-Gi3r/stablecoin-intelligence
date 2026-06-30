// Loads the production bundle (real prod data via proxy) at a 375px mobile
// viewport and flags horizontal overflow — the clearest mobile-layout bug
// (content wider than the screen → the whole page scrolls sideways). For each
// overflowing route it names the widest offending element so the fix is targeted.
//   pnpm exec vite build && node scripts/mobile-check.mjs
import express from "express";
import { chromium } from "playwright";
import path from "node:path";

const PROD = "https://example.com";
const app = express();
app.use("/api/trpc", express.raw({ type: "*/*", limit: "5mb" }), async (req, res) => {
  try {
    const r = await fetch(PROD + req.originalUrl, {
      method: req.method,
      headers: { "content-type": req.headers["content-type"] || "application/json" },
      body: req.method !== "GET" && req.body?.length ? req.body : undefined,
    });
    res.status(r.status).setHeader("content-type", r.headers.get("content-type") || "application/json").send(Buffer.from(await r.arrayBuffer()));
  } catch (e) {
    res.status(502).end();
  }
});
app.use(express.static(path.resolve("dist/public")));
app.get("*", (_q, res) => res.sendFile(path.resolve("dist/public/index.html")));

const ROUTES = ["/", "/stablecoins", "/stablecoins/USDT", "/vs/usdt-vs-usdc", "/news", "/knowledge", "/knowledge/glossary", "/swap", "/send", "/fx-directory", "/dollar-map", "/about"];

const srv = app.listen(4406, async () => {
  const b = await chromium.launch({ headless: true });
  const ctx = await b.newContext({ viewport: { width: 375, height: 812 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  console.log("\n=== mobile (375px) horizontal-overflow check ===");
  let bad = 0;
  for (const route of ROUTES) {
    const p = await ctx.newPage();
    try {
      await p.goto("http://localhost:4406" + route, { waitUntil: "load", timeout: 25000 });
    } catch {}
    await p.waitForTimeout(1800);
    const info = await p.evaluate(() => {
      const vw = window.innerWidth;
      const overflow = document.documentElement.scrollWidth - vw;
      let worst = null;
      if (overflow > 1) {
        for (const el of document.querySelectorAll("*")) {
          const r = el.getBoundingClientRect();
          if (r.width > 0 && r.right > vw + 1) {
            const over = Math.round(r.right - vw);
            if (!worst || over > worst.over) {
              worst = { over, tag: el.tagName.toLowerCase(), cls: (el.className && typeof el.className === "string" ? el.className : "").slice(0, 70), w: Math.round(r.width) };
            }
          }
        }
      }
      return { vw, overflow: Math.round(overflow), worst };
    }).catch(() => ({ overflow: -1 }));
    if (info.overflow > 1) {
      bad++;
      console.log(`✗ ${route}  overflow +${info.overflow}px`);
      if (info.worst) console.log(`     widest: <${info.worst.tag}> w=${info.worst.w} (+${info.worst.over}px) .${info.worst.cls}`);
    } else {
      console.log(`  ok ${route}`);
    }
    await p.close();
  }
  await b.close();
  srv.close();
  console.log(`\n${bad} route(s) overflow horizontally at 375px`);
});
