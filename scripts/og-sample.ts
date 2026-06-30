import { coinCardSvg, pageCardSvg, svgToPng } from "../server/_core/ogImage";
import fs from "fs";
async function main() {
  const samples: [string, string][] = [
    ["coin", coinCardSvg({ ticker: "USDT", name: "Tether", price: 1.0001, marketCap: 120_500_000_000, pegCurrency: "USD", chainCount: 14 })],
    ["coin-depeg", coinCardSvg({ ticker: "USDE", name: "Ethena USDe", price: 0.9923, marketCap: 5_300_000_000, pegCurrency: "USD", chainCount: 6 })],
    ["page", pageCardSvg({ eyebrow: "DIRECTORY", title: "Live Stablecoin Prices & Market Data", subtitle: "500+ coins tracked in real time — price, peg, volume" })],
    ["vs", pageCardSvg({ eyebrow: "COMPARISON", title: "USDT vs USDC", subtitle: "Price, market cap, peg stability & risk, side by side" })],
    ["coin-nodata", coinCardSvg({ ticker: "RLUSD", name: "Stablecoin", price: null, marketCap: null, pegCurrency: "USD", chainCount: 0 })],
  ];
  for (const [name, svg] of samples) {
    const buf = await svgToPng(svg);
    fs.writeFileSync(`/tmp/og-${name}.png`, buf);
    console.log(`/tmp/og-${name}.png`, buf.length, "bytes");
  }
}
main();
