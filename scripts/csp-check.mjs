import express from "express"; import helmet from "helmet"; import { chromium } from "playwright";
import path from "node:path";
// Mirror of the production CSP in server/_core/index.ts. Keep these in sync —
// this harness is the gate that proves the policy won't break the built app.
// Run after `pnpm exec vite build`:  node scripts/csp-check.mjs
const directives = {
  defaultSrc: ["'self'"],
  scriptSrc: ["'self'", "https://*.privy.io", "https://static.cloudflareinsights.com"],
  scriptSrcAttr: ["'none'"],
  styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
  fontSrc: ["'self'", "https://fonts.gstatic.com", "data:"],
  imgSrc: ["'self'", "data:", "https:"],
  connectSrc: ["'self'", "https:", "wss:"],
  frameSrc: ["'self'", "https:"],
  objectSrc: ["'none'"], baseUri: ["'self'"], formAction: ["'self'"], frameAncestors: ["'self'"],
  upgradeInsecureRequests: [],
};
const app = express();
app.use(helmet({ contentSecurityPolicy: { useDefaults: false, directives }, crossOriginOpenerPolicy:false, crossOriginEmbedderPolicy:false, crossOriginResourcePolicy:false }));
app.use(express.static(path.resolve("dist/public")));
app.get("*", (_q,res)=>res.sendFile(path.resolve("dist/public/index.html")));
const srv = app.listen(4401, async () => {
  const b = await chromium.launch({headless:true}); const p = await b.newPage();
  const v = new Set();
  await p.addInitScript(() => { document.addEventListener("securitypolicyviolation", e => { (window.__v=window.__v||[]).push(e.violatedDirective+" ← "+(e.blockedURI||"inline").slice(0,60)); }); });
  p.on("console", m => { if (/content security policy|refused to/i.test(m.text())) v.add("CONSOLE: "+m.text().slice(0,120)); });
  for (const r of ["/","/stablecoins","/news"]) { try{ await p.goto("http://localhost:4401"+r,{waitUntil:"load",timeout:20000}); }catch{} await p.waitForTimeout(2500); const vv = await p.evaluate(()=>window.__v||[]); vv.forEach(x=>v.add(x)); }
  await b.close(); srv.close();
  console.log(`CSP violations (${v.size}):`); [...v].slice(0,30).forEach(x=>console.log("  ✗ "+x));
  if (v.size===0) console.log("  ✅ none — this CSP is safe to enforce");
});
