/**
 * One-shot cleanup runner — call directly with tsx/node to retire
 * Jarvis and other excluded tokens without needing the HTTP admin endpoint.
 *
 * Usage: cd /home/ubuntu/stablecoinintel && tsx server/scripts/run-cleanup-now.mjs
 */
import { createRequire } from 'module';
const require = createRequire(import.meta.url);

// Dynamically import the compiled cleanup function via tsx
const { cleanupExcludedStablecoins } = await import('./cleanup-excluded-stablecoins.ts');

console.log('[run-cleanup-now] Starting cleanup pass...');
const result = await cleanupExcludedStablecoins();
console.log('[run-cleanup-now] Done:', JSON.stringify(result, null, 2));
process.exit(0);
