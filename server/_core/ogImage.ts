/**
 * Dynamic Open Graph card images (1200×630 PNG) rendered from SVG via sharp.
 *
 * Two templates:
 *   - coinCardSvg(): per-coin card (ticker, name, price, market cap, chains)
 *   - pageCardSvg(): generic branded card (eyebrow + title + subtitle) used for
 *     sections (/stablecoins, /news, …) and comparisons (/vs/:tickers)
 *
 * Served by the /og/* routes in _core/index.ts and referenced as og:image from
 * _core/ogTags.ts. Rendered cards are cached in-process (TTL) so crawler hits
 * don't re-rasterize, and the routes set a long Cache-Control on top.
 *
 * Fonts: we use a system sans stack ending in the generic `sans-serif`, which
 * the SVG rasterizer (libvips/librsvg) resolves via fontconfig. Verified to
 * render locally; on a font-less host, install fontconfig + a base font.
 */
import sharp from "sharp";

const W = 1200;
const H = 630;
const GREEN = "#00D26A";
const INK = "#0a0a0a";
const MUTE = "#6b7280";
const FAINT = "#9ca3af";
const FONT =
  "Helvetica, Arial, 'Liberation Sans', 'DejaVu Sans', 'Segoe UI', sans-serif";

function esc(s: unknown): string {
  // Drop XML-illegal C0 control chars (allow only tab/LF/CR) before entity-
  // escaping. XML 1.0 forbids them, so a stray byte in a coin name or a
  // URL-derived title would otherwise make librsvg's parser throw and 500 the
  // OG route. Verified via scripts/og-fuzz.mts: null / vertical-tab / form-feed
  // used to crash sharp. We filter by char code to keep the source free of
  // literal control bytes / escape-sequence footguns.
  let cleaned = "";
  for (const ch of String(s ?? "")) {
    const code = ch.codePointAt(0)!;
    if (code < 0x20 && code !== 0x09 && code !== 0x0a && code !== 0x0d) continue;
    cleaned += ch;
  }
  return cleaned
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function clip(s: string, max: number): string {
  return s.length > max ? s.slice(0, max - 1) + "…" : s;
}

function fmtMcap(n: number): string {
  if (n >= 1e12) return `$${(n / 1e12).toFixed(2)}T`;
  if (n >= 1e9) return `$${(n / 1e9).toFixed(1)}B`;
  if (n >= 1e6) return `$${(n / 1e6).toFixed(1)}M`;
  if (n >= 1e3) return `$${(n / 1e3).toFixed(0)}K`;
  return `$${Math.round(n)}`;
}

function fmtPrice(n: number, peg: string): string {
  const sym = peg === "USD" ? "$" : peg === "EUR" ? "€" : peg === "GBP" ? "£" : "";
  let s = n.toFixed(4).replace(/0+$/, "");
  if (s.endsWith(".")) s += "00";
  else if (s.split(".")[1]?.length === 1) s += "0";
  return sym ? `${sym}${s}` : `${s} ${peg}`;
}

/** Shared chrome: white bg, green top bar, Stablecoin Intelligence wordmark, example.com footer. */
function frame(inner: string, eyebrow = "STABLECOIN INTELLIGENCE"): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <rect width="${W}" height="${H}" fill="#ffffff"/>
  <rect width="${W}" height="14" fill="${GREEN}"/>
  <g font-family="${FONT}">
    <text x="80" y="118" font-size="42" font-weight="800" fill="${INK}" letter-spacing="1">Stablecoin Intelligence</text>
    <circle cx="290" cy="104" r="9" fill="${GREEN}"/>
    <text x="1120" y="116" text-anchor="end" font-size="22" font-weight="700" fill="${MUTE}" letter-spacing="3">${esc(eyebrow)}</text>
    ${inner}
    <text x="80" y="588" font-size="28" font-weight="700" fill="${FAINT}" letter-spacing="1">example.com</text>
  </g>
</svg>`;
}

export interface CoinCardData {
  ticker: string;
  name: string;
  price: number | null;
  marketCap: number | null;
  pegCurrency: string;
  chainCount: number;
}

export function coinCardSvg(c: CoinCardData): string {
  const sym = esc(clip(c.ticker.toUpperCase(), 12));
  const showName =
    c.name && c.name.toLowerCase() !== c.ticker.toLowerCase()
      ? clip(c.name, 34)
      : "Stablecoin";
  const peg = (c.pegCurrency || "USD").toUpperCase();
  const price = c.price != null ? fmtPrice(c.price, peg) : "—";
  const mcap = c.marketCap && c.marketCap > 0 ? fmtMcap(c.marketCap) : "—";
  const chains = c.chainCount > 0 ? String(c.chainCount) : "—";
  const pegLabel = `${esc(peg)}-PEGGED`;

  const stat = (x: number, label: string, value: string) => `
    <text x="${x}" y="476" font-size="22" font-weight="700" fill="${MUTE}" letter-spacing="2">${esc(label)}</text>
    <text x="${x}" y="534" font-size="56" font-weight="800" fill="${INK}">${esc(value)}</text>`;

  const inner = `
    <text x="78" y="312" font-size="150" font-weight="800" fill="${INK}">${sym}</text>
    <text x="84" y="372" font-size="40" font-weight="500" fill="${MUTE}">${esc(showName)}</text>
    <rect x="84" y="398" width="${pegLabel.length * 15 + 36}" height="40" rx="8" fill="${GREEN}"/>
    <text x="102" y="425" font-size="20" font-weight="800" fill="#ffffff" letter-spacing="1">${pegLabel}</text>
    ${stat(80, "PRICE", price)}
    ${stat(470, "MARKET CAP", mcap)}
    ${stat(840, "CHAINS", chains)}`;

  return frame(inner);
}

/** Word-wrap a title into up to `maxLines` lines of ~`perLine` chars. */
function wrap(text: string, perLine: number, maxLines: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    const next = cur ? `${cur} ${w}` : w;
    if (next.length > perLine && cur) {
      lines.push(cur);
      cur = w;
      if (lines.length === maxLines) {
        cur = "";
        break;
      }
    } else {
      cur = next;
    }
  }
  if (cur && lines.length < maxLines) lines.push(cur);
  return lines.slice(0, maxLines);
}

export interface PageCardData {
  eyebrow?: string;
  title: string;
  subtitle?: string;
}

export function pageCardSvg(d: PageCardData): string {
  // clip() first so a giant no-whitespace title (which wrap() can't break)
  // can't balloon the SVG → sharp render into a CPU/memory DoS.
  const lines = wrap(clip(d.title, 80), 22, 3);
  const titleSvg = lines
    .map(
      (ln, i) =>
        `<text x="78" y="${250 + i * 92}" font-size="80" font-weight="800" fill="${INK}">${esc(ln)}</text>`,
    )
    .join("\n    ");
  const subY = 250 + lines.length * 92 + 12;
  const sub = d.subtitle
    ? `<text x="80" y="${subY}" font-size="30" font-weight="500" fill="${MUTE}">${esc(clip(d.subtitle, 64))}</text>`
    : "";
  return frame(`${titleSvg}\n    ${sub}`, d.eyebrow || "STABLECOIN INTELLIGENCE");
}

export async function svgToPng(svg: string): Promise<Buffer> {
  return sharp(Buffer.from(svg)).png({ compressionLevel: 9 }).toBuffer();
}

// ── In-process render cache ─────────────────────────────────────────────────
const cache = new Map<string, { buf: Buffer; exp: number }>();
const TTL_MS = 60 * 60 * 1000; // 1h — OG cards don't need real-time freshness

export async function renderOgCard(
  key: string,
  build: () => string,
  now: number,
): Promise<Buffer> {
  const hit = cache.get(key);
  if (hit && hit.exp > now) return hit.buf;
  const buf = await svgToPng(build());
  cache.set(key, { buf, exp: now + TTL_MS });
  // light cap so the map can't grow unbounded
  if (cache.size > 500) {
    for (const k of cache.keys()) {
      cache.delete(k);
      if (cache.size <= 400) break;
    }
  }
  return buf;
}
