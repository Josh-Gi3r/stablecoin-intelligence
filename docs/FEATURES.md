# Stablecoin Intelligence — Feature Inventory

Plain-English list of what the platform actually does, for non-technical readers and
for marketing. Every feature below is verified against the code. Things that exist in
the codebase but are **not** live are flagged at the end so nothing gets over-claimed.

---

## The big picture

Stablecoin Intelligence is a free, open-source research hub for stablecoins — the
"digital dollars" (and digital euros, pesos, etc.) people use to move money on
blockchains. It tracks **500+ stablecoins** in one place, grades how safe each one is,
and surrounds the raw numbers with news, education, and tools so anyone — from a
curious newcomer to a developer or a treasury team — can quickly understand what's
real, what's risky, and what's moving.

---

## Core features

### 1. The stablecoin directory (500+ coins, live)
**What it does:** One searchable, filterable list of every stablecoin we track, with
live price, market size, 24-hour change, and a small price chart for each.
**Why you care:** Instead of hunting across a dozen sites, you see the whole market at
a glance and can sort or filter to find exactly what you're looking for. The list is
de-duplicated so the same coin doesn't show up four times just because it lives on
four blockchains.

### 2. Safety grades (A to D)
**What it does:** Every coin gets a simple letter grade — A (strong), B (sound),
C (watch), D (high-risk), or UNRATED — built from four things: the quality of its
reserves, how it's backed, how tightly it holds its peg, and how mature/proven it is.
**Why you care:** You don't need to be an analyst to judge risk. A glance tells you
whether a coin is rock-solid or something to be cautious about, and you can open the
breakdown to see *why* it scored that way.

### 3. Coin detail pages
**What it does:** A full profile for each coin — price chart, reserve attestations
(what's actually backing it), the safety breakdown, a regulatory/milestone timeline,
which blockchains and contracts it lives on, issuer info, and links.
**Why you care:** Everything you'd want to check before trusting a stablecoin, in one
place, in human-readable form.

### 4. Reserve transparency leaderboard
**What it does:** Ranks coins by how openly and how recently they prove their reserves
(on-chain proof beats a quarterly PDF beats "trust us").
**Why you care:** Rewards the honest players and makes it obvious which issuers are
opaque about what's backing their token.

### 5. Market "lenses" — slice the whole market your way
**What it does:** The same catalogue, re-organised by:
- **Chain** — which blockchains have the most stablecoin activity.
- **Currency** — every coin pegged to USD, EUR, JPY, BRL, and more.
- **Backing model** — fiat-backed, T-bill-backed, crypto-backed, algorithmic, etc.
- **Yield** — coins that pay you to hold them, sorted by how real and durable that
  yield is (a true T-bill rate vs. a risky high-APY promise).
**Why you care:** Whatever angle you care about — a chain, a currency, a risk model,
or income — there's a ready-made view, each with its own totals and safety mix.

### 6. Peg alerts
**What it does:** Set an email alert for a coin and a threshold; if it drifts off its
$1 (or other) peg by more than you allow, you get notified.
**Why you care:** You find out the moment something starts to wobble, without staring
at charts all day.

### 7. Watchlist
**What it does:** Star the coins you care about. Saved on your device when you're
signed out, synced to your account once you sign in.
**Why you care:** Your shortlist follows you and is always one click away.

### 8. Compare tool
**What it does:** Put 2–5 stablecoins side by side — price history, size, peg
behaviour, recent flows, and safety.
**Why you care:** Choosing between USDC, USDT, DAI and friends becomes a quick, fair
head-to-head instead of guesswork.

---

## FX, corridors & the real-world money layer

### 9. The Dollar Map (FX corridors)
**What it does:** A world map of money-transfer corridors that shows how a stablecoin
rate compares to the official exchange rate, and flags corridors under stress.
**Why you care:** It makes cross-border payments tangible — you can see where
stablecoins are cheaper or where rates are dislocating, with a focus on Southeast Asia
and emerging markets.

### 10. FX & ecosystem company directory
**What it does:** A directory of the companies in the stablecoin economy — wallets,
on/off-ramps, payment orchestrators, liquidity providers, compliance, and more — with
an open "Add your company" form.
**Why you care:** A map of who builds what in the space, useful for partnerships,
research, or just finding a provider.

### 11. On/off-ramp directory
**What it does:** Lists the licensed ramps, stablecoin debit cards, and payment rails
that let you get cash in and out of stablecoins and spend them in the real world.
**Why you care:** Answers the very first practical question — "how do I actually buy,
sell, or spend these?"

### 12. Regional adoption pages
**What it does:** Country/region views (Philippines, Indonesia, Malaysia, Vietnam)
showing the stablecoins relevant to that market, with local context.
**Why you care:** Adoption is local. These pages speak to where stablecoins are
actually being used for everyday payments and remittances.

---

## Market signals & news

### 13. Headline indices
**What it does:** Four at-a-glance market gauges — a Peg Health Index, a stablecoin
Fear & Greed reading, a Corridor Stress score, and an Emerging-Market Liquidity index.
**Why you care:** A quick pulse on whether the stablecoin market is calm or stressed,
without reading a single chart.

### 14. Market context
**What it does:** The broader backdrop — crypto Fear & Greed, total crypto and DeFi
size, Bitcoin/Ethereum dominance, and current Ethereum gas fees.
**Why you care:** Stablecoins don't move in a vacuum; this is the weather report around
them.

### 15. Movers & issuance flow
**What it does:** Shows the biggest market-cap movers and brand-new launches, plus a
live view of which stablecoins are being **minted** (created) versus **redeemed**
(cashed out) over the last 24 hours.
**Why you care:** Money flowing in or out of a stablecoin is one of the clearest signals
of confidence or stress — this surfaces it in real time.

### 16. Breaking news + "drama" feed
**What it does:** A live news hub plus a curated daily "drama" strip that highlights the
depeg scares, regulatory moves, and big events that actually matter.
**Why you care:** You get the signal (the few stories that move the market) without
drowning in the noise.

### 17. Top Voices
**What it does:** A strip of notable commentators and what they're saying about
stablecoins.
**Why you care:** A fast read on the conversation and sentiment among people worth
following.

### 18. Risk feeds
**What it does:** Pulls in recent DeFi hacks and a community "panic" signal.
**Why you care:** Early warning of trouble brewing in the wider ecosystem.

### 19. Regulatory timelines
**What it does:** Per-coin timelines of licenses, audits, incidents, and milestones.
**Why you care:** Regulation is now central to stablecoin trust; this puts each coin's
track record in plain order.

---

## Learn & explore

### 20. Knowledge Centre
**What it does:** A built-in library: a searchable **glossary**, plain-English
**databank** explainers, and longer **research reports**.
**Why you care:** Newcomers can learn the vocabulary and the concepts; pros get
deeper analysis — all in one place, free.

### 21. Site-wide search
**What it does:** A fast Cmd-K command palette to jump to any coin, page, or section.
**Why you care:** You get anywhere on the site in a couple of keystrokes.

---

## For developers & AI

### 22. Free public data API
**What it does:** Clean, open, no-login JSON endpoints (`/api/v1/...`) for the same
canonical stablecoin data the site uses — list coins, get one coin, get a safety grade,
get market stats, and breakdowns by currency or chain.
**Why you care:** Wallets, DeFi apps, and developers can build on top of the data for
free.

### 23. Built-in AI tool server (MCP)
**What it does:** An MCP endpoint (`/api/mcp`) that lets AI assistants like Claude call
the platform directly — list stablecoins, look one up, get a safety grade, compare
coins, or pull market stats.
**Why you care:** Ask your AI assistant "is USDT safe?" or "compare USDC and DAI" and it
can pull live, graded answers straight from the platform.

### 24. Embeddable safety badge
**What it does:** A drop-in image badge showing a coin's safety grade, plus shareable
preview cards for social media.
**Why you care:** Issuers and writers can show a coin's grade anywhere with one line of
HTML.

---

## Community & growth

### 25. Submit-your-own forms
**What it does:** Anyone can submit a new stablecoin or a new company for review.
**Why you care:** The directory grows with the community and stays current.

### 26. Early-access waitlist & newsletter
**What it does:** Email capture for upcoming features and a newsletter.
**Why you care:** Stay in the loop as the platform expands.

---

## Not yet live (present in the codebase, not exposed)

To keep marketing honest:
- **Swap / Send pages** — the code includes stablecoin swap and send *quote* logic and
  page components, but these pages are **not currently wired into the site's
  navigation**. Treat swap/send as planned, not shipped.
- **On-chain top-holder data** — built, but switched off unless an optional data key is
  configured.
- **Upstream data enrichment** — optional; the platform ships with seed data and runs
  fully without any third-party catalogue feed.
