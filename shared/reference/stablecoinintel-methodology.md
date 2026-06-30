# Stablecoin Intelligence — Methodology & Element Specs

Site-wide stablecoin intelligence panel. 18 elements. All formulas below are what
`stablecoinintel_loader.py` actually implements. Rejection of news-only Fear/Trust scores
is intentional — money-flow + on-chain primitives drive sentiment, not headlines.

**Universe:** 516 deduplicated fiat- or government-bond-backed stablecoin issuers
(see `stablecoins_final.csv` / `.json`). Algorithmic excluded. Wrappers excluded.
Bridged versions collapsed under each canonical issuer as `bridged_aliases`.

**Refresh cadence (recommended):**
- Real-time (≤5 min): #1, #11, #18
- 15 min: #2, #3, #5, #6, #7-9, #10, #16
- Hourly: #4, #14, #15, #17
- Daily: #12, #13

---

## #1 — Crypto Fear & Greed Index
**Source:** `https://api.alternative.me/fng/?limit=30` (free, no key).
**Output:** value `0-100`, classification (`Extreme Fear`..`Extreme Greed`),
24h delta, 30-day series.
**Why it stays:** it's the canonical market-wide cross-asset gauge; users expect
to see it side-by-side with our stablecoin-specific F&G (#3) for risk-on/off context.

---

## #2 — Peg Health Index ("Trust")
Replaces news-based "Trust" scoring with a measurable composite. Output `0-100`.

| Weight | Component | Source |
|---|---|---|
| 25% | **Price deviation from peg** — `100 - |price-1| * 5000`, capped | DefiLlama prices |
| 25% | **Mcap flow score** — 7d mcap %Δ mapped: +5% → 100, 0 → 50, -5% → 0 | DefiLlama charts |
| 15% | **Velocity score** — on-chain transfer volume / circulating | Bitquery + Llama |
| 15% | **Liquidity depth score** — top-3 DEX pool TVL / circulating, capped | DefiLlama yields |
| 10% | **Attestation freshness** — days since last issuer attestation, mapped | Manual/static config |
| 10% | **Concentration penalty** — Gini of top-5 holder share (lower = healthier) | On-chain (Bitquery) |

Aggregated across top 50 stables by mcap, weighted by mcap.

---

## #3 — Stablecoin Fear & Greed (REWORKED)
Money-driven, not news-driven. Output `0-100`.

| Weight | Component | Mapping |
|---|---|---|
| 25% | **Supply momentum (7d)** | +3% growth → 100; 0 → 50; -3% → 0 |
| 20% | **Top-5 stable price volatility** | 0 dev → 100 (calm); 0.5% → 50; ≥2% → 0 |
| 20% | **Risk-asset inflow (24h)** | total crypto mcap 24h %Δ × 9, centered on 50 |
| 15% | **DEX pool skew** | top-2 / top-10 mcap share; balanced 50% → 100; >85% → 0 |
| 10% | **Funding rates** *(stub — wire dYdX/GMX)* | placeholder 60 |
| 10% | **Social sentiment** | from #17 panic ratio; ratio 1.0 → 50, 2.0 → 10, 0.5 → 90 |

---

## #4 — Corridor Stress Index (REWORKED)
On-chain stablecoin implied rate vs official FX rate. Only corridors with a
liquid on-chain stable are scored.

```
on_chain_rate = 1 / px_usd_local_stable     # px from DefiLlama
deviation_pct = abs(on_chain_rate - OXR_official_rate) / OXR_official_rate * 100
stress_score  = clip(deviation_pct * 20, 0, 100)   # 5% dev = 100
```

10 corridors tracked: USD/{EUR, SGD, IDR, PHP, MYR, INR, KRW, BRL, MXN, TRY}.
Site value = mean of scored corridors. MYR + INR currently unscored (no
liquid on-chain stablecoin).

**Sources:** OpenExchangeRates (official) + DefiLlama (on-chain).

---

## #5 — EM Liquidity Index (REWORKED)
EM-currency stablecoin TVL converted to USD via OXR, normalized to 90-day baseline.

```
for asset in EM_stables:
    usd_value = native_circulating / fx_rate_to_usd
current_tvl = sum(usd_values)
baseline_em = current_tvl * (total_stable_mcap_90d_ago / total_stable_mcap_now)
deviation_pct = (current_tvl - baseline_em) / baseline_em * 100
```

EM symbols: XSGD, IDRX, BRZ, MXNT, TRYB, NGNT, JPYC, CADC, PHPC, INRT, KRWO,
CNHC, ZARP, COPm, ARST, UAHX, TRYC.

**Sources:** DefiLlama (circulating) + OpenExchangeRates (FX).

---

## #6 — Total Stablecoin Market Cap
Sum of `circulating.peggedUSD` from DefiLlama where `pegMechanism ∈ {fiat-backed, treasury-backed}`. Algorithmic and wrappers excluded by design.

---

## #7 / #8 / #9 — CoinGecko `/global`
- **#7 Stable share %** = stable mcap / total crypto mcap
- **#8 Total crypto mcap (USD)**
- **#9 BTC**: price_usd, 24h %Δ, dominance %

Single CG endpoint hit. Falls back to last-cached file if rate-limited.

---

## #10 — Total DeFi TVL
DefiLlama `/v2/historicalChainTvl`. Current = last point. 7d %Δ = (now - 7d ago) / 7d ago.

---

## #11 — Etherscan Gas Oracle
Etherscan V2 `?chainid=1&module=gastracker&action=gasoracle` (V1 deprecated 2026).
Returns safe / propose / fast gwei. Free tier — no key required.

---

## #12 / #13 — 7d Movers & New Launches
Computed from daily snapshot diffs stored under `stablecoinintel_out/snapshots/`. Each
daily run drops `stables_YYYY-MM-DD.json`.

- **#12 Movers** = top 10 gainers + top 10 losers by 7d mcap %Δ (requires
  ≥7 snapshots; bootstraps with 0 days = no output).
- **#13 New launches** = stables appearing in today's snapshot but not in 7d-ago's.

---

## #14 — Drama Cards (NewsAPI, market-impact ranked)
Pulls 50 articles via NewsAPI `/v2/everything` with stablecoin keyword query,
48h window, en-only. Each item scored:

```
impact = source_weight × severity × recency_decay × (1 + |stable_24h_move|/2)

source_weight   ∈ {Bloomberg: 3, Reuters: 3, CoinDesk: 2, ...} (configurable)
severity        — keyword match: depeg/hack/freeze/seize → 3; investigation/lawsuit → 2; else 1
recency_decay   = exp(-hours_since_publish / 24)
24h_move        = max(|24h %Δ|) among stables mentioned in title (DefiLlama)
```

Top 10 returned; full 50 saved for backfill.

---

## #15 — Regulatory Feed (NewsAPI)
NewsAPI `/v2/everything` with reg query:
`("SEC" AND stablecoin) OR MiCA OR NYDFS OR "consent order" OR "enforcement action" OR "stablecoin bill" OR "GENIUS Act" OR "CLARITY Act"`.
72h window, 30 items returned, dedup by URL.

---

## #16 — Llama Hacks
`https://api.llama.fi/hacks`. Filtered to last 90 days, sum `amount` (handle nulls with `(h.get('amount') or 0)`), and top 10 by size.

---

## #17 — Reddit Panic Ratio
Pulls hot from `r/stablecoins` and `r/CryptoCurrency`. Counts posts in last 24h
matching panic keywords (`depeg|panic|crash|losing peg|usdc.*0\.9|seize|frozen`)
vs baseline normal post rate.

```
panic_ratio = current_24h_panic_post_rate / 7d_avg_baseline_rate
# 1.0 = normal, >1.5 = elevated, >2.0 = panic
```

Reddit JSON, no key. Throttled by Reddit so single sequential call.

---

## #18 — Issuance / Redemption Flow (NEW)
Real-time net flow into the stablecoin layer.

**Daily-resolution (Llama):** circulating supply 24h-ago vs now, per top-15 stables.
```
mint  = max(0, circulating_now - circulating_24h_ago)
burn  = max(0, circulating_24h_ago - circulating_now)
net   = sum(mint) - sum(burn)
```

**Real-time mint/burn (Bitquery, optional):** ERC-20 `Transfer` events where
`from == 0x000...000` (mint) or `to == 0x000...000` (burn), summed by 1h window
per contract. Used to refine the daily estimate.

---

## Implementation notes (deployment-critical)

### Proxy / SSL
Credentialed hosts (`newsapi.org`, `openexchangerates.org`, `streaming.bitquery.io`)
go through an auth proxy with self-signed CA. Use `httpx.get(url, verify=CA_PATH)`
for these. Use plain `requests` with `trust_env=False, proxies={"http":None,"https":None}`
for all other (free) endpoints, otherwise the allow-list returns 403.

### Rate limits to plan for
| API | Free tier | Strategy |
|---|---|---|
| CoinGecko | 5-15 calls/min | Cache `/global` for 60s; fall back to last file on 429 |
| DefiLlama | very generous | Used as primary for prices, charts, hacks, TVL |
| NewsAPI | 100 req/day | Cache responses 1h; share between #14 & #15 by querying once |
| Etherscan | 5 calls/s, 100k/day | Cache 30s |
| Bitquery | 10k points/month | Use only for top 15 contracts, 1h+ windows |
| Reddit JSON | informal, but throttled | Sequential, UA header, ≥2s between calls |

### Error budget
Every element function MUST never raise out of `main()`. The pattern in
`stablecoinintel_loader.py` is try/except per-element, with stale cached output preferred
over a hard fail.

### Secrets
- `NEWSAPI_KEY` — NewsAPI HTTP query param `apiKey`
- `OXR_APP_ID` — Open Exchange Rates query param `app_id`
- `BITQUERY_API_KEY` — Bitquery bearer token
- `ETHERSCAN_API_KEY` — optional, free tier works without

All four configurable via env vars. Defaults baked into the loader for dev.
