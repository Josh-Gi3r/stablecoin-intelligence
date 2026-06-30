import {
  syncStablecoinMarketData,
  syncStablecoinStaticData,
  scrubLegacyStablecoinJunk,
} from '../services/sync-stablecoins';
import { runAndTrackReservesSync } from '../services/reserves';
import { syncDramaCards } from '../services/news-drama';
import {
  getCryptoFearGreed,
  getGlobalMarket,
  getDefiTvl,
  getEthGas,
} from '../services/market-context';
import { getHacksFeed, getRedditPanic } from '../services/risk-feeds';
import {
  ensureMoversSchema,
  snapshotDailyMcaps,
  getMoversReport,
} from '../services/movers';
import { getIssuanceFlow } from '../services/issuance-flow';
import { loadSeedStablecoins } from '../scripts/load-seed-stablecoins';
import { cleanupExcludedStablecoins } from '../scripts/cleanup-excluded-stablecoins';
import { reactivateStablecoins } from '../scripts/reactivate-stablecoins';
import { dedupeStablecoins } from '../scripts/dedupe-stablecoins';
import { runCatalogueSync } from '../services/catalogue-sync';
import { syncUpstreamCatalogue } from '../services/sync-upstream-catalogue';
import {
  ensureBloombergSchema,
  getActiveAlerts,
  markAlertFired,
} from '../services/bloomberg-schema';
import { snapshotTodayPrices } from '../services/price-history-snapshot';
import { sendDepegAlert } from '../services/email';

const FAST_INTERVAL_MS         = 15 * 60 * 1000;          // 15 min — price/volume/mcap
const SLOW_INTERVAL_MS         = 7 * 24 * 60 * 60 * 1000; // 7 days — logos, chains, contracts
const CATALOGUE_INTERVAL_MS    = 12 * 60 * 60 * 1000;     // 12h  — classifier-gated intake (insert/retire/dedupe)
const RESERVES_INTERVAL_MS     = 24 * 60 * 60 * 1000;     // 24h  — reserve composition
const DRAMA_INTERVAL_MS        = 24 * 60 * 60 * 1000;     // 24h  — news-driven drama cards
const MARKET_CTX_INTERVAL_MS   = 15 * 60 * 1000;          // 15 min — F&G, BTC dom, ETH gas
const RISK_FEEDS_INTERVAL_MS   = 30 * 60 * 1000;          // 30 min — hacks + reddit
const MOVERS_SNAPSHOT_INTERVAL_MS = 24 * 60 * 60 * 1000;  // 24h  — daily mcap snapshot
const MOVERS_COMPUTE_INTERVAL_MS  = 60 * 60 * 1000;       // 1h   — movers report refresh

// 02:00 UTC = 10pm New York (EDT). Computes ms until the next 02:00 UTC so
// the first drama run after boot lines up with the requested wall-clock time.
function msUntilNext0200Utc(): number {
  const now = new Date();
  const target = new Date(Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate(),
    2, 0, 0, 0,
  ));
  if (target.getTime() <= now.getTime()) target.setUTCDate(target.getUTCDate() + 1);
  return target.getTime() - now.getTime();
}

/**
 * Market data scheduler
 *
 * Boot scrub (once):       Null out legacy junk (USDT $99.98 volume,
 *                          empty-string change24h, empty-string price).
 * Fast sync  (every 15 min): price, marketCap, volume24h, change24h, supply,
 *                            sparkline. Sources: CoinGecko keyless → DeFiLlama.
 * Slow sync  (every 7 days): logos, blockchains, contractAddresses, descriptions,
 *                            social links. CoinGecko coin-detail endpoint.
 *
 * Static fields (logos, contracts, chains) are NEVER touched by the fast sync.
 * The slow sync only fills in MISSING fields — it never overwrites existing data.
 */
export function startMarketDataScheduler() {
  console.log('[Scheduler] Starting fast sync (every 15 min)...');

  // One-time legacy scrub on boot. Idempotent — safe to run on every restart
  // until the DB is fully clean.
  setTimeout(() => {
    scrubLegacyStablecoinJunk().catch((err) => {
      console.warn('[Scheduler] Legacy scrub failed:', err);
    });
  }, 5_000);

  // Bloomberg-tier tables — create on first boot, idempotent thereafter.
  setTimeout(() => {
    ensureBloombergSchema().catch((err) => {
      console.warn('[Scheduler] Bloomberg schema init failed:', err);
    });
  }, 8_000);

  // ── Upstream one-time full sync (boot, requires UPSTREAM_SYNC_ONCE=1) ───────────
  // Runs syncUpstreamCatalogue with inserts enabled — adds coins the upstream has that
  // Stablecoin Intelligence doesn't. Set UPSTREAM_SYNC_ONCE=1 in the VPS env, redeploy, then unset.
  // Idempotent (deterministic upstream-* ids), safe to run again if needed.
  // Skipped silently if STABLECOIN_API_KEY is not set.
  if (process.env.UPSTREAM_SYNC_ONCE === '1') {
    setTimeout(() => {
      console.log('[Scheduler] UPSTREAM_SYNC_ONCE enabled — running full upstream catalogue sync (with inserts)...');
      syncUpstreamCatalogue({ dryRun: false, marketOnly: false })
        .then((res) => {
          console.log(
            `[Scheduler] Upstream full sync done: fetched=${res.fetched} ` +
              `inserted=${res.inserted} updated=${res.updated} ` +
              `skipped=${res.skipped} errors=${res.errors}`,
          );
        })
        .catch((err) => {
          console.error('[Scheduler] Upstream full sync failed:', err);
        });
    }, 15_000); // 15s after boot so the DB is ready
  }

  // ── Seed autoload (boot, idempotent) ─────────────────────────────────────
  // Imports shared/seed/stablecoins-seed.json (516 verified coins) on every
  // boot when SEED_AUTOLOAD=1. The loader upserts by coingeckoId → defillamaId
  // → ticker, so re-runs only refresh volatile fields on existing rows. Once
  // the DB is populated to your satisfaction, unset SEED_AUTOLOAD to skip.
  if (process.env.SEED_AUTOLOAD === '1' || process.env.SEED_AUTOLOAD === 'true') {
    setTimeout(() => {
      console.log('[Scheduler] SEED_AUTOLOAD enabled — running seed loader...');
      loadSeedStablecoins()
        .then((res) => {
          console.log(
            `[Scheduler] Seed loader done in ${res.durationMs}ms: ` +
              `inserted=${res.inserted} updated=${res.updated} ` +
              `skipped=${res.skipped} excluded-pattern=${res.excludedByPattern} ` +
              `excluded-override=${res.excludedByOverride} errors=${res.errors}`,
          );
        })
        .catch((err) => {
          console.error('[Scheduler] Seed loader failed:', err);
        });
    }, 7_000); // 7s after boot, before scrub-driven sync work piles up
  }

  // Always-on boot-time cleanup: retire bridge / wrapper / commodity rows
  // that slipped in before the pattern denylist existed. Idempotent — once
  // the DB is clean this becomes a free no-op scan (~700 rows × pattern
  // check, completes in milliseconds).
  setTimeout(() => {
    cleanupExcludedStablecoins()
      .then((res) => {
        if (res.retired > 0) {
          console.log(
            `[Scheduler] cleanup-excluded retired ${res.retired} rows ` +
              `(pattern=${res.retiredByPattern} override=${res.retiredByOverride})`,
          );
        }
      })
      .catch((err) => {
        console.warn('[Scheduler] cleanup-excluded failed:', err);
      });
  }, 20_000);

  // Boot-time reactivation: the inclusion policy now allows USD-pegged
  // crypto-collateralised / algorithmic / synthetic coins. Re-flag any rows
  // retired under the old fiat-only policy that pass every current gate.
  // Runs AFTER cleanup-excluded and BEFORE dedupe, so any duplicates it
  // resurrects are immediately re-collapsed by the sweep.
  setTimeout(() => {
    reactivateStablecoins()
      .then((res) => {
        if (res.reactivated > 0) {
          console.log(
            `[Scheduler] reactivate-stablecoins restored ${res.reactivated} ` +
              `rows under the widened inclusion policy`,
          );
        }
      })
      .catch((err) => {
        console.warn('[Scheduler] reactivate-stablecoins failed:', err);
      });
  }, 22_000);

  // Boot-time dedupe: collapse duplicate on-chain-deployment rows so the DB
  // itself stays honest (one live row per canonical asset). Runs after
  // cleanup-excluded so retired rows aren't considered. Idempotent — once the
  // DB is deduped this is a free no-op scan. This is the DB-layer counterpart
  // of the read-side canonical merge; keeping both means the recurring
  // duplicate-coin / inflated-count bug can't come back.
  setTimeout(() => {
    dedupeStablecoins()
      .then((res) => {
        if (res.retired > 0) {
          console.log(
            `[Scheduler] dedupe-stablecoins retired ${res.retired} duplicate ` +
              `rows across ${res.duplicateGroups} assets`,
          );
        }
      })
      .catch((err) => {
        console.warn('[Scheduler] dedupe-stablecoins failed:', err);
      });
  }, 25_000);

  // Catalogue sync — classifier-gated insert/retire/dedupe across the full
  // upstream catalogue. Runs once on boot (120s delay so the fast market
  // sync has populated price/mcap first), then every 12 hours.
  //
  // What it does each cycle:
  //   - Pulls CoinGecko stablecoin catalogue + DefiLlama stablecoin catalogue
  //   - Runs each candidate through the classifier (peg currency + 1:1 backing
  //     + mcap floor + override list)
  //   - For accepts: insert new rows or UPDATE existing → live=1 with
  //     classifierResult populated
  //   - For rejects: UPDATE existing live=1 → live=0 (no deletes)
  //   - Reconciles canonical-group duplicates so only one row per asset is live=1
  //   - Stale sweep: any live=1 row whose classifier hasn't checked in 7 days
  //     gets retired (handles upstream drops)
  //
  // Replaces the boot-only seed loader as the authoritative source of catalogue
  // membership. Idempotent and non-destructive — safe to run on every restart.
  setTimeout(() => {
    console.log('[Scheduler] Starting catalogue sync (classifier-gated intake)...');
    runCatalogueSync().catch((err) => {
      console.error('[Scheduler] Initial catalogue-sync failed:', err);
    });

    setInterval(async () => {
      try {
        await runCatalogueSync();
      } catch (err) {
        console.error('[Scheduler] Catalogue-sync failed:', err);
      }
    }, CATALOGUE_INTERVAL_MS);
  }, 120_000); // 2 min delay so fast sync has populated marketCap first

  // Fast sync — delay 10s on startup so cache pre-warming runs first,
  // then run every 15 minutes
  setTimeout(() => {
    syncStablecoinMarketData().catch((err) => {
      console.error('[Scheduler] Initial fast sync failed:', err);
    });
  }, 10_000);

  setInterval(async () => {
    try {
      await syncStablecoinMarketData();
    } catch (err) {
      console.error('[Scheduler] Fast sync failed:', err);
    }
  }, FAST_INTERVAL_MS);

  // Upstream market sync — runs 2 min after boot (CoinGecko has already run),
  // then every 15 min in sync with the fast cycle. marketOnly=true: only
  // refreshes price/volume/mcap on coins already in the catalogue — never
  // auto-inserts. For coins the upstream covers, upstream data wins over CoinGecko.
  // Skipped silently if STABLECOIN_API_KEY is not set.
  setTimeout(() => {
    syncUpstreamCatalogue({ marketOnly: true }).catch((err) => {
      console.error('[Scheduler] Initial upstream market sync failed:', err);
    });
  }, 2 * 60 * 1000);

  setInterval(async () => {
    try {
      await syncUpstreamCatalogue({ marketOnly: true });
    } catch (err) {
      console.error('[Scheduler] Upstream market sync failed:', err);
    }
  }, FAST_INTERVAL_MS);

  // Slow sync — run once on startup (after 30s delay so DB is ready),
  // then every 7 days. Only fills in missing static fields.
  setTimeout(() => {
    console.log('[Scheduler] Starting slow static sync (logos, chains, contracts)...');
    syncStablecoinStaticData().catch((err) => {
      console.error('[Scheduler] Initial static sync failed:', err);
    });

    setInterval(async () => {
      try {
        await syncStablecoinStaticData();
      } catch (err) {
        console.error('[Scheduler] Static sync failed:', err);
      }
    }, SLOW_INTERVAL_MS);
  }, 30_000); // 30s delay on startup

  // Upstream enrichment — fills NULL metadata fields from upstream API
  // (continent, blockchains, description, platforms, peg, backing, image,
  // social links). Never overwrites existing data. Runs once on startup
  // (45s delay so the slow sync has populated CG-side fields first),
  // then every 7 days. Skipped silently if STABLECOIN_API_KEY is not set.
  setTimeout(() => {
    import('../services/sync-stablecoins-from-upstream').then(({ runUpstreamEnrichment }) => {
      console.log('[Scheduler] Starting upstream enrichment (NULL field backfill)...');
      runUpstreamEnrichment().catch((err) => {
        console.error('[Scheduler] Initial upstream enrichment failed:', err);
      });

      setInterval(async () => {
        try {
          const { runUpstreamEnrichment } = await import('../services/sync-stablecoins-from-upstream');
          await runUpstreamEnrichment();
        } catch (err) {
          console.error('[Scheduler] Upstream enrichment failed:', err);
        }
      }, SLOW_INTERVAL_MS);
    });
  }, 45_000);

  // Reserves sync — runs once on startup (after 60s so the DB and the
  // market-data sync have settled), then every 24h. Hits ~6 issuer
  // endpoints; safe to re-run on each restart.
  setTimeout(() => {
    console.log('[Scheduler] Starting reserves sync (USDS, TUSD, USDC, EURC, USDT)...');
    runAndTrackReservesSync().catch((err) => {
      console.error('[Scheduler] Initial reserves sync failed:', err);
    });

    setInterval(async () => {
      try {
        await runAndTrackReservesSync();
      } catch (err) {
        console.error('[Scheduler] Reserves sync failed:', err);
      }
    }, RESERVES_INTERVAL_MS);
  }, 60_000); // 60s delay on startup

  // Indices are computed on-demand with a 5-min in-memory cache (see
  // getIndices() in server/services/indices.ts) and kept warm by the
  // market-context warmer above — no separate 24h compute job needed.

  // Drama cards — refreshed daily at 02:00 UTC (10pm New York EDT, 9pm EST)
  // per user direction. Also runs once on boot (90s delay) so a fresh deploy
  // doesn't show an empty drama section while waiting for the wall-clock
  // tick. Pipeline lives in server/services/news-drama.ts.
  setTimeout(() => {
    console.log('[Scheduler] Starting drama-cards sync (initial run)...');
    syncDramaCards().catch((err) => {
      console.error('[Scheduler] Initial drama-cards sync failed:', err);
    });

    // Align the first wall-clock run with 02:00 UTC, then run every 24h.
    const initialDelay = msUntilNext0200Utc();
    console.log(`[Scheduler] Next drama-cards run at 02:00 UTC (in ${(initialDelay / 3600_000).toFixed(1)}h)`);
    setTimeout(() => {
      syncDramaCards().catch(err => console.error('[Scheduler] Drama-cards sync failed:', err));
      setInterval(() => {
        syncDramaCards().catch(err => console.error('[Scheduler] Drama-cards sync failed:', err));
      }, DRAMA_INTERVAL_MS);
    }, initialDelay);
  }, 90_000); // 90s boot delay

  // ── Market context warmer (Crypto F&G + global mcap + DeFi TVL + ETH gas) ─
  // Each fetcher has its own in-memory cache; this loop just keeps that cache
  // warm so page loads never have to wait on upstream APIs. All four sources
  // are free, no key required (alternative.me, coingecko, defillama, etherscan).
  setTimeout(() => {
    const warm = () => {
      Promise.allSettled([
        getCryptoFearGreed(),
        getGlobalMarket(),
        getDefiTvl(),
        getEthGas(),
        getIssuanceFlow(),
      ]).then((results) => {
        const failed = results.filter((r) => r.status === 'rejected' || r.value == null).length;
        if (failed > 0) {
          console.warn(`[Scheduler] Market-context warm: ${failed}/${results.length} source(s) returned no data`);
        }
      });
    };
    warm();
    setInterval(warm, MARKET_CTX_INTERVAL_MS);
  }, 12_000);

  // ── Risk feeds warmer (DefiLlama hacks + Reddit panic) ───────────────────
  // 6h cadence on hacks (slow-moving), 30min on Reddit. Both free.
  setTimeout(() => {
    const warm = () => {
      Promise.allSettled([getHacksFeed(), getRedditPanic()]);
    };
    warm();
    setInterval(warm, RISK_FEEDS_INTERVAL_MS);
  }, 15_000);

  // ── Movers: daily mcap snapshot + report refresh ─────────────────────────
  // Snapshot runs once at boot (after market data has had 2 minutes to refresh)
  // and then daily. The actual movers report (the cached query result) is
  // recomputed hourly from the snapshot table.
  setTimeout(async () => {
    try {
      await ensureMoversSchema();
      await snapshotDailyMcaps();
      await getMoversReport();
    } catch (err) {
      console.error('[Scheduler] Initial movers snapshot failed:', err);
    }

    setInterval(async () => {
      try {
        await snapshotDailyMcaps();
      } catch (err) {
        console.error('[Scheduler] Movers snapshot failed:', err);
      }
    }, MOVERS_SNAPSHOT_INTERVAL_MS);

    setInterval(async () => {
      try {
        await getMoversReport();
      } catch (err) {
        console.error('[Scheduler] Movers report refresh failed:', err);
      }
    }, MOVERS_COMPUTE_INTERVAL_MS);
  }, 120_000); // 2 min boot delay so fast sync has populated marketCap

  // ── Daily price history snapshot (00:15 UTC) ─────────────────────────────
  // Appends today's canonical price for each live stablecoin to stablecoinPriceHistory.
  // idempotent via ON CONFLICT DO NOTHING — safe to re-run on the same day.
  const PRICE_HISTORY_INTERVAL_MS = 24 * 60 * 60 * 1000;
  function msUntilNext0015Utc(): number {
    const now = new Date();
    const target = new Date(Date.UTC(
      now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 0, 15, 0, 0,
    ));
    if (target.getTime() <= now.getTime()) target.setUTCDate(target.getUTCDate() + 1);
    return target.getTime() - now.getTime();
  }
  setTimeout(() => {
    snapshotTodayPrices().catch(err => console.warn('[Scheduler] Price history snapshot failed:', err));
    setInterval(() => {
      snapshotTodayPrices().catch(err => console.warn('[Scheduler] Price history snapshot failed:', err));
    }, PRICE_HISTORY_INTERVAL_MS);
  }, msUntilNext0015Utc());

  // ── Peg alert checker (every 5 min) ──────────────────────────────────────
  // Reads active userAlerts, checks current peg deviation, fires email when
  // threshold is breached (rate-limited to once per 4h per alert via lastFiredAt).
  const ALERT_CHECK_INTERVAL_MS = 5 * 60 * 1000;
  const ALERT_COOLDOWN_MS = 4 * 60 * 60 * 1000; // 4h between emails per alert
  setTimeout(() => {
    const checkAlerts = async () => {
      const alerts = await getActiveAlerts().catch(() => []);
      if (!alerts.length) return;
      const { getMergedCatalogue } = await import('../routers/stablecoins');
      const coins = await getMergedCatalogue().catch(() => []);
      const priceMap = new Map(coins.map(c => [c.ticker.toUpperCase(), c]));
      const now = Date.now();
      for (const alert of alerts) {
        const cooldownOk = !alert.lastFiredAt ||
          (now - new Date(alert.lastFiredAt).getTime()) > ALERT_COOLDOWN_MS;
        if (!cooldownOk) continue;
        const coin = priceMap.get(alert.ticker.toUpperCase());
        if (!coin) continue;
        const deviationBps = Math.abs(((coin.price ?? 1) - 1) * 10_000);
        if (deviationBps >= alert.thresholdBps) {
          try {
            await sendDepegAlert(alert.email, alert.ticker, deviationBps);
            await markAlertFired(alert.id);
          } catch (err) {
            console.warn(`[Alerts] Failed to send alert for ${alert.ticker}:`, err);
          }
        }
      }
    };
    setInterval(checkAlerts, ALERT_CHECK_INTERVAL_MS);
  }, 30_000); // 30s boot delay
}
