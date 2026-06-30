# Ghost Coin Audit — Full Analysis
Generated: 2026-05-20
Total live stablecoins: 815
No market cap: 199 | No 24h volume: 266 | No contract/chain: 151
No mcap + no volume: 168 | All three missing: 72

---

## CATEGORY A — CLEAR REMOVE (dead, depegged, derivatives, governance, wrappers, LP tokens)

These have zero data AND are clearly not real stablecoins:

| Ticker | Name | Reason |
|--------|------|---------|
| SCURVE | LP-sCurve | LP token, not a stablecoin |
| SGYD | sGYD | Yield-bearing wrapper of GYD (staking derivative) |
| VBUSD | Venus BUSD | Lending protocol receipt token, not a stablecoin |
| XAUR | Xaurum | Gold-backed, commodity token |
| ONEICHI | oneICHI | Algorithmic, depegged |
| USDFL | USDFreeLiquidity | Algorithmic, dead project |
| USDEX | USDEX | Dead 2020 project, no activity |
| USDAP | Bond Appetite USD | Dead 2020 project, no activity |
| U8D | Universal Dollar | Dead 2021 project, no activity |
| STND | Standard | Governance/utility token, not a stablecoin |
| STATIK | Statik | Algorithmic, dead project |
| MOREMONEY / MONEY | Moremoney USD | "Not an actual stablecoin in the traditional sense" |
| OVERNIGHT / DAI+ | Overnight DAI+ | Yield-bearing rebasing product |
| OVERNIGHT.FI | Overnight.fi USD+ | Yield-bearing rebasing product |
| OVERNIGHT.FI | Overnight.fi USDT+ | Yield-bearing rebasing product |
| VOLT | VOLT Protocol | Inflation-resistant, algorithmic, dead |
| KRT | TerraKRW | Terra ecosystem — permanently depegged |
| USNBT | NuBits | Permanently depegged, dead project |
| RUBT | Tetris Money | No data, unknown project |
| RUBCASH | RUBCASH | Dead 2020 project |
| QC | Qcash | No verifiable data, likely dead |
| USDCASH | USDCASH | "Not an actual stablecoin in the traditional sense" |
| RMBCASH | RMBCASH | EOS/Vaulta chain, dead project |
| LCNY | Alternity CNY | Crypto-backed, dead project |
| STUSD | Midas stUSD | Yield-bearing wrapper |
| RUSDC | Relend Network USDC | Wrapped/receipt token |
| PHPT | PHPT | BSC20 backed by USDT/USDC — not a real stablecoin |

---

## CATEGORY B — LIKELY REMOVE (private/unverifiable, no on-chain presence)

Real-world pegs claimed but zero data, no CoinGecko ID, no verifiable on-chain presence:

| Ticker | Name | Reason |
|--------|------|---------|
| HKDR | HKDR - RD Group | No CG, no data, unverifiable |
| KLARNAUSD | KlarnaUSD | No CG, no data — Klarna has no public stablecoin |
| KRWIN | KRWIN | No CG, no data, private |
| MONT | MONT - Mongol DeFi | No CG, no data, unverifiable |
| MEXT | Twin Finance MEXt | No CG, no data |
| PERT | Twin Finance PERt | No CG, no data |
| NGNC | LINK Technology Ltd | No CG, no data |
| ZARSC | Super Money SA | No CG, no data |
| ZARU | ZARU - Zar Universal | No CG, no data |
| TINR | TINR | No CG, no data |
| UAHT | UAHT | No CG, no data |
| MYRT | MYRT | No CG, no data |
| PHPC | PHPC - coins.ph | No CG, no data |
| PHPX | PHPX | No CG, no data |
| THBS | Q Wallet | No CG, no data |
| THBK | THBK | No CG, no data |
| POTENTIAL / THBK | THBK - Bitkub | No CG, no data |
| THBT | THBT - Truemoney | No CG, no data |
| TNSGD | Trillion Network SGD | No CG, no data |
| NZDD | NZDD | No CG, no data |
| JMYR | JMYR | No CG, no data |
| XOFM | Mento XOFm | No CG, no data |

---

## CATEGORY C — KEEP BUT MONITOR (real stablecoins, just no price data yet)

These are legitimate stablecoins with real issuers — they just haven't been picked up by CoinGecko/DefiLlama price feeds yet. Keep them but flag for data enrichment:

| Ticker | Name | Why Keep |
|--------|------|----------|
| USTB | Ethena UStb | Real Ethena product, launched 2024 |
| TFBILL | Adapt3r Digital Treasury Bill Fund | Real RWA T-bill product |
| MXNT | Mexican Peso Tether | Real Tether product |
| XIDR | XIDR | Real StraitsX product (Singapore-regulated) |
| SOFID | SoFiUSD | Real SoFi Bank stablecoin |
| NZDS | NZD Stablecoin | Real product from Techemynt |
| THBX | SCB 10X | Real Thai Baht stablecoin from SCB |
| XCHF | CryptoFranc | Real Swiss Franc stablecoin (Bitcoin Suisse) |
| XEUR | xEURO | Real EUR stablecoin |
| TESOURO | Etherfuse TESOURO | Real Brazilian treasury bond token |
| USTRY | Etherfuse US Treasury | Real US Treasury token |
| RUBX | RUBx | Real RUB stablecoin (Tron) |
| NARS | NARS (Num ARS v2) | Real ARS stablecoin |
| PAYUSD | Pay USD | Real Paxos-issued product |
| USDCX | USDCx | Real Aleo stablecoin |
| USDSL | USD Slash | Real Base stablecoin |
| USDST | STRATO USDST | Real multi-chain product |
| THBT | THBT | Real Thai Baht product |
| NZDD | NZDD | Real NZD product |
| QIUSD | QiUSD | Real decentralized stablecoin |
| RSVUSDT | Reddio USDT | Real L2 USDT |
| USAD | USAD | Real product |
| USDC+ | Reflect USDC+ | Real product |
| NET | NET Dollar | Real product |
| USDST | STRATO USDST | Real product |
| MDS | MIDAS | Real Solana product |
| PHPT | PHPT | Borderline — BSC20 backed by USDT |

---

## SUMMARY

- **Clear removes (Cat A):** ~27 tokens — dead projects, LP tokens, wrappers, depegged
- **Likely removes (Cat B):** ~22 tokens — private/unverifiable, no on-chain presence  
- **Keep (Cat C):** ~27 tokens — real stablecoins awaiting price data

**Total recommended retirements: ~49 tokens**
