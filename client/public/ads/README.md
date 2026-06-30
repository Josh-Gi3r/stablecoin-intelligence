# Ad creatives

Drop creative files at these exact paths. The components in
`client/src/components/home/SponsoredSlot.tsx`,
`client/src/components/home/SponsoredClipCard.tsx`, and
`client/src/components/stablecoin/StablecoinRightRail.tsx` read from here.

## Coinbase clip (already present)

`coinbase-buy-crypto.mp4`

## AMEX Travel hotels carousel — home page

5 images, square (1:1) recommended, ~1200×1200 PNG/JPG.

- `amex-travel/01-conrad-london.jpg` — Conrad London St. James
- `amex-travel/02-emerald-house-lisbon.jpg` — The Emerald House Lisbon
- `amex-travel/03-conrad-singapore-bar.jpg` — Conrad Singapore Orchard (bar)
- `amex-travel/04-conrad-singapore-room.jpg` — Conrad Singapore Orchard (bedroom)
- `amex-travel/05-hilton-auckland.jpg` — Hilton Auckland

Until files are present, the carousel renders a "Drop image at …" placeholder
in each slot so it's obvious which file is missing.

## AMEX Platinum card — stablecoins right rail

1 image, portrait orientation (5:6 recommended), ~600×720 PNG/JPG.

- `amex-platinum/01-platinum-card.jpg`

## Click tracking

All slots route through `/r/:slot` (see `shared/ads.ts` and
`server/_core/index.ts`). The server logs the click then 302s to the
advertiser URL.
