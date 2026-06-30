/**
 * Sponsored slot registry.
 *
 * Click tracking pattern: every ad CTA links to `/r/:slot` on our origin.
 * The server-side handler logs the click and 302s to the advertiser URL.
 * Slots live in this shared file so both client (UI) and server (redirect)
 * agree on URL → advertiser mapping.
 */

export type AdSlotId =
  | 'home-feature-carousel'   // Home: AMEX Travel hotels carousel
  | 'home-clips-coinbase'      // Home: Coinbase video injected into ClipsRail
  | 'stablecoins-right-rail'   // Stablecoins page: AMEX Platinum card in right rail
  | 'stablecoins-table-banner'; // Stablecoins page: sponsored banner row inside the table

export type AdSlotConfig = {
  id: AdSlotId;
  advertiser: string;
  /** Final URL the redirect lands on. */
  targetUrl: string;
};

export const AD_SLOTS: Record<AdSlotId, AdSlotConfig> = {
  'home-feature-carousel': {
    id: 'home-feature-carousel',
    advertiser: 'AMEX Travel',
    targetUrl:
      'https://www.americanexpress.com/en-us/travel/offers/hotels/hilton-luxury?sm-us-tls-041526HILT',
  },
  'home-clips-coinbase': {
    id: 'home-clips-coinbase',
    advertiser: 'Coinbase',
    targetUrl: 'https://apps.apple.com/us/app/coinbase-buy-crypto-stocks/id886427730',
  },
  'stablecoins-right-rail': {
    id: 'stablecoins-right-rail',
    advertiser: 'American Express Platinum',
    targetUrl:
      'https://www.americanexpress.com/us/credit-cards/card/platinum/?eep=36670&extlink=dw-us-GABM-PLATSOC_CH_sm-CU_us-BU_GABM-REF_TST_EEP_URL_g_psoc&cpid_g_psoc',
  },
  'stablecoins-table-banner': {
    id: 'stablecoins-table-banner',
    advertiser: 'Sponsored',
    targetUrl: 'https://example.com',
  },
};

/** Build the click-tracker URL the UI should hit. */
export function adClickHref(slot: AdSlotId): string {
  return `/r/${slot}`;
}
