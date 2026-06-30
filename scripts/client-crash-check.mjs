// Loads the PRODUCTION client bundle (dist/public) against REAL prod data
// (proxies /api/trpc → example.com) in a headless browser and reports any route
// that throws an uncaught exception, logs console errors, or renders a blank /
// error-boundary root. Catches white-screen crashes the server sweeps can't.
//
//   pnpm exec vite build && node scripts/client-crash-check.mjs
import express from "express";
import { chromium } from "playwright";
import path from "node:path";

const PROD = "https://example.com";
const app = express();

// Proxy tRPC to prod (real data). Raw body passthrough for POST mutations.
app.use("/api/trpc", express.raw({ type: "*/*", limit: "5mb" }), async (req, res) => {
  try {
    const url = PROD + req.originalUrl;
    const init = { method: req.method, headers: { "content-type": req.headers["content-type"] || "application/json" } };
    if (req.method !== "GET" && req.method !== "HEAD" && req.body?.length) init.body = req.body;
    const r = await fetch(url, init);
    const buf = Buffer.from(await r.arrayBuffer());
    res.status(r.status);
    res.setHeader("content-type", r.headers.get("content-type") || "application/json");
    res.send(buf);
  } catch (e) {
    res.status(502).json({ error: String(e) });
  }
});

app.use(express.static(path.resolve("dist/public")));
app.get("*", (_q, res) => res.sendFile(path.resolve("dist/public/index.html")));

const ROUTES = [
  "/", "/stablecoins", "/stablecoins/USDT", "/stablecoins/USDC",
  "/vs/usdt-vs-usdc", "/swap", "/send", "/news", "/knowledge",
  "/knowledge/glossary", "/knowledge/databank", "/knowledge/research",
  "/about", "/community", "/fx-directory", "/dollar-map", "/stablecoins/NOTACOIN",
];

const srv = app.listen(4403, async () => {
  const b = await chromium.launch({ headless: true });
  const results = [];
  for (const route of ROUTES) {
    const page = await b.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push("THROW: " + (e.message || String(e)).slice(0, 140)));
    page.on("console", (m) => { if (m.type() === "error") errors.push("console.error: " + m.text().slice(0, 140)); });
    try {
      // "load", NOT "networkidle": detail pages poll market data in the
      // background, so networkidle never settles and false-flags a timeout.
      await page.goto("http://localhost:4403" + route, { waitUntil: "load", timeout: 25000 });
    } catch (e) {
      errors.push("NAV: " + String(e).slice(0, 80));
    }
    await page.waitForTimeout(2000);
    const rootLen = await page.evaluate(() => (document.getElementById("root")?.innerText || "").trim().length).catch(() => 0);
    const dedup = [...new Set(errors)];
    results.push({ route, rootLen, errors: dedup });
    await page.close();
  }
  await b.close();
  srv.close();

  console.log("\n=== client crash check ===");
  let bad = 0;
  for (const r of results) {
    const blank = r.rootLen < 40;
    const throws = r.errors.filter((e) => e.startsWith("THROW") || e.startsWith("NAV"));
    const flag = throws.length > 0 || blank;
    if (flag) bad++;
    const tag = throws.length ? "✗ CRASH" : blank ? "⚠ BLANK" : r.errors.length ? "· errs " : "  ok   ";
    console.log(`${tag} ${r.route}  (root ${r.rootLen} chars)`);
    for (const e of r.errors.slice(0, 4)) console.log("        " + e);
  }
  console.log(`\n${bad} route(s) crashed or blank; ${results.length - bad} ok`);
});
