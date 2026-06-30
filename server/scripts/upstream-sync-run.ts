/**
 * Run the REAL upstream catalogue sync — WRITES to publicStablecoins.
 *
 * Guarded: requires UPSTREAM_SYNC_CONFIRM=1 so it can't run before the
 * dry-run is reviewed. The intended flow:
 *
 *   1. pnpm upstream:dry-run                             # review the diff (writes nothing)
 *   2. UPSTREAM_SYNC_CONFIRM=1 pnpm upstream:sync        # the real thing
 *
 * On the server:
 *   docker compose -f docker-compose.deploy.yml exec \
 *     -e UPSTREAM_SYNC_CONFIRM=1 app pnpm upstream:sync
 *
 * Non-destructive by design (see sync-upstream-catalogue.ts): never deletes,
 * never flips `live` on existing rows — only inserts new coins (live=1) and
 * refreshes market data on matched ones. Safe to re-run (deterministic ids).
 */
import { syncUpstreamCatalogue } from '../services/sync-upstream-catalogue';

async function main() {
  if (process.env.UPSTREAM_SYNC_CONFIRM !== '1') {
    console.error(
      '✗ Refusing to write. Run `pnpm upstream:dry-run` first, review the diff, then\n' +
        '  re-run this with UPSTREAM_SYNC_CONFIRM=1 to confirm.',
    );
    process.exit(1);
  }

  const r = await syncUpstreamCatalogue({ dryRun: false });

  if (!r.configured) {
    console.error('✗ STABLECOIN_API_KEY or STABLECOIN_API_BASE_URL not set in this environment.');
    process.exit(1);
  }
  if (r.fetched === 0) {
    console.error('✗ Upstream returned 0 coins — aborted before writing. Check the key / base URL.');
    process.exit(1);
  }

  console.log('\n=== Upstream catalogue sync — REAL RUN (wrote to publicStablecoins) ===');
  console.log(`fetched : ${r.fetched}`);
  console.log(`inserted: ${r.inserted}`);
  console.log(`updated : ${r.updated}`);
  console.log(`skipped : ${r.skipped}`);
  console.log(`errors  : ${r.errors}`);
  console.log(`at      : ${r.updatedAt}`);
  process.exit(r.errors > 0 ? 2 : 0);
}

main().catch((e) => {
  console.error('sync failed:', e);
  process.exit(1);
});
