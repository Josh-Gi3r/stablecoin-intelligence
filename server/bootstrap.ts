/**
 * bootstrap.ts — production entry point.
 *
 * Fails fast on missing DB config, logs minimal diagnostics, then
 * dynamically imports the main server. The database layer is
 * drizzle-orm + postgres-js (pure JS, no native engine binaries).
 */

// Step 1: Fail fast if POSTGRES_URL is missing — do not start with broken config
if (!process.env.POSTGRES_URL) {
  console.error("[FATAL] POSTGRES_URL is not set. Cannot start server without database configuration.");
  console.error("[FATAL] Ensure POSTGRES_URL is set in the deployment environment.");
  process.exit(1);
}

// Step 2: Minimal startup diagnostics
console.log("[Bootstrap] POSTGRES_URL present:", !!process.env.POSTGRES_URL);
console.log("[Bootstrap] Node:", process.version, "Platform:", process.platform, "Arch:", process.arch);

// Step 3: Dynamically import the main server.
// .js extension for Node.js ESM runtime; esbuild bundles this correctly.
// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-ignore
import("./index.js").catch((err) => {
  console.error("[Bootstrap] Failed to start server:", err);
  process.exit(1);
});
