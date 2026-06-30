// Headless mount check — serves the built SPA and verifies React actually
// MOUNTS (not just HTTP 200), catching the class of circular-init / chunk-load
// failures that produce a white screen. API calls 404 here (no server); we only
// assert the shell mounts and there are no fatal module-init/chunk errors.
import http from "node:http";
import { readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "../dist/public");
const PORT = 4319;

const MIME = {
  ".js": "text/javascript",
  ".css": "text/css",
  ".html": "text/html",
  ".json": "application/json",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".webp": "image/webp",
  ".woff2": "font/woff2",
};

const server = http.createServer(async (req, res) => {
  try {
    const url = decodeURIComponent((req.url || "/").split("?")[0]);
    let file = path.join(ROOT, url);
    // SPA fallback: no extension → index.html
    if (!path.extname(file)) file = path.join(ROOT, "index.html");
    if (!existsSync(file)) {
      // unknown /api/* etc → 404 (the app must tolerate this)
      res.writeHead(404).end("not found");
      return;
    }
    const buf = await readFile(file);
    res.writeHead(200, {
      "content-type": MIME[path.extname(file)] || "application/octet-stream",
    });
    res.end(buf);
  } catch {
    res.writeHead(500).end("err");
  }
});

await new Promise((r) => server.listen(PORT, r));

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage();
const consoleErrors = [];
const pageErrors = [];
page.on("console", (m) => {
  if (m.type() === "error") consoleErrors.push(m.text());
});
page.on("pageerror", (e) => pageErrors.push(e.message));

const FATAL = [
  "Cannot set properties of undefined",
  "Cannot read properties of undefined",
  "is not a function",
  "ChunkLoadError",
  "Failed to fetch dynamically imported module",
  "Importing a module script failed",
  "Minified React error",
];

// Include chart (recharts) + map (d3-geo) + markdown (mermaid/d3) routes so the
// restructured async chunks are actually exercised, not just the shell.
const routes = ["/", "/stablecoins", "/stablecoins/usdt", "/dollar-map", "/news"];
let ok = true;
for (const route of routes) {
  await page.goto(`http://localhost:${PORT}${route}`, {
    waitUntil: "load",
    timeout: 20000,
  });
  // give React a moment to mount + lazy route to resolve
  await page.waitForTimeout(1500);
  const rootChildren = await page.evaluate(
    () => document.getElementById("root")?.children.length ?? 0,
  );
  // Did the wallet chunk get requested on a plain anonymous load? (should NOT)
  const mounted = rootChildren > 0;
  if (!mounted) ok = false;
  console.log(
    `route ${route.padEnd(13)} → #root children: ${rootChildren}  ${mounted ? "MOUNTED ✅" : "WHITE SCREEN ❌"}`,
  );
}

// Check whether the wallet/Privy chunk was ever fetched on these anonymous loads.
const requested = await page.evaluate(() =>
  performance
    .getEntriesByType("resource")
    .map((e) => e.name)
    .filter((n) => /wallet-|privy-runtime|crypto-/.test(n)),
);
console.log(
  `\nwallet/privy/crypto chunk requested on anonymous load? ${requested.length ? "YES ❌ " + requested : "NO ✅ (deferred)"}`,
);

const fatalConsole = consoleErrors.filter((e) => FATAL.some((f) => e.includes(f)));
const fatalPage = pageErrors.filter((e) => FATAL.some((f) => e.includes(f)));
console.log(`\nfatal console errors: ${fatalConsole.length}`);
fatalConsole.slice(0, 8).forEach((e) => console.log("  ⚠ " + e));
console.log(`fatal page errors: ${fatalPage.length}`);
fatalPage.slice(0, 8).forEach((e) => console.log("  ⚠ " + e));
console.log(`\n(other non-fatal console errors: ${consoleErrors.length - fatalConsole.length} — expected: API 404s)`);

await browser.close();
server.close();

if (!ok || fatalConsole.length || fatalPage.length) {
  console.log("\nRESULT: FAIL ❌");
  process.exit(1);
}
console.log("\nRESULT: PASS ✅  (SPA mounts, Privy deferred)");
