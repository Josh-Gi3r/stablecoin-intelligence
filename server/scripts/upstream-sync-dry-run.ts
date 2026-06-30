/**
 * Dry-run the upstream catalogue sync. Fetches the upstream /market, computes
 * every insert/update/skip decision against the LIVE Stablecoin Intelligence
 * catalogue, and prints the diff — WITHOUT writing anything.
 *
 * Run on the server (where STABLECOIN_API_KEY lives) and eyeball it before any
 * real sync:
 *
 *   docker compose -f docker-compose.deploy.yml exec app pnpm upstream:dry-run
 *
 * (or in a dev shell with STABLECOIN_API_KEY + STABLECOIN_API_BASE_URL +
 * POSTGRES_URL exported: `pnpm upstream:dry-run`).
 *
 * It writes NOTHING — safe to run repeatedly. The real sync is a separate,
 * deliberate step.
 */
import { syncUpstreamCatalogue } from '../services/sync-upstream-catalogue';
import { TICKER_COLLISION_SPLITS } from '../../shared/stablecoin-canonical';

async function main() {
  const r = await syncUpstreamCatalogue({ dryRun: true });

  if (!r.configured) {
    console.error('✗ STABLECOIN_API_KEY or STABLECOIN_API_BASE_URL not set — nothing to dry-run.');
    process.exit(1);
  }
  if (r.fetched === 0) {
    console.error('✗ Upstream returned 0 coins — check STABLECOIN_API_KEY / STABLECOIN_API_BASE_URL.');
    process.exit(1);
  }

  console.log('\n=== Upstream catalogue sync — DRY RUN (no writes) ===');
  console.log(`fetched from upstream : ${r.fetched}`);
  console.log(`would INSERT (new)    : ${r.inserted}`);
  console.log(`would UPDATE (match)  : ${r.updated}`);
  console.log(`would SKIP (reject)   : ${r.skipped}`);
  console.log(`errors                : ${r.errors}`);

  const decisions = r.decisions ?? [];

  // Collision-ticker verification: every registered multi-project ticker should
  // list each of its projects on its OWN line.
  console.log('\n=== Registered collision tickers — each project must appear separately ===');
  for (const ticker of Object.keys(TICKER_COLLISION_SPLITS).sort()) {
    const rows = decisions.filter((d) => d.ticker === ticker);
    if (!rows.length) continue;
    console.log(`\n${ticker} — ${rows.length} project(s) from upstream:`);
    for (const d of rows) {
      console.log(
        `  ${d.decision.padEnd(13)} ${(d.coingeckoId || d.slug || '?').padEnd(30)} matched-by: ${d.matchedBy ?? 'NEW INSERT'}`,
      );
    }
  }

  // Sanity: how many tickers carry >1 upstream project.
  const byTicker = new Map<string, number>();
  for (const d of decisions) byTicker.set(d.ticker, (byTicker.get(d.ticker) ?? 0) + 1);
  const multi = [...byTicker.entries()].filter(([, n]) => n > 1).sort((a, b) => b[1] - a[1]);
  console.log(`\n=== Tickers carrying multiple upstream projects: ${multi.length} ===`);
  console.log(multi.map(([t, n]) => `${t}:${n}`).join('  '));

  console.log('\n✓ Dry run complete — nothing written. Review above, then run the real sync.');
  process.exit(0);
}

main().catch((e) => {
  console.error('dry-run failed:', e);
  process.exit(1);
});
