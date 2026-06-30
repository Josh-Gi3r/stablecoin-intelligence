import { describe, it, expect } from "vitest";
import { coinCardSvg, pageCardSvg, svgToPng } from "./ogImage";

// Regression guard: the OG card builders interpolate coin names / titles that
// can come from upstream market data or URL params. SVG is XML, so an
// unescaped '&' or '<' — or an XML-illegal control byte — produces malformed
// markup that makes sharp/librsvg throw, 500-ing the social-card route.
// (null / vertical-tab / form-feed used to crash; see scripts/og-fuzz.mts.)

const NUL = String.fromCharCode(0);
const VT = String.fromCharCode(11);
const FF = String.fromCharCode(12);

const hostile: Array<[string, string]> = [
  ["ampersand + angle brackets", "AT&T <b>Coin</b>"],
  ["null byte", `Bad${NUL}Coin`],
  ["vertical tab", `Vert${VT}Tab`],
  ["form feed", `Form${FF}Feed`],
  ["double quotes", 'Coin "Quoted" Name'],
  ["astral emoji", "Doge\u{1F680}\u{1F4B0}Coin"],
  ["very long no-whitespace", "X".repeat(5000)],
];

const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47]);

describe("OG card rendering survives hostile text", () => {
  for (const [label, name] of hostile) {
    it(`coinCardSvg → PNG: ${label}`, async () => {
      const png = await svgToPng(
        coinCardSvg({ ticker: name, name, price: 1, marketCap: 1e9, pegCurrency: "USD", chainCount: 3 }),
      );
      expect(png.length).toBeGreaterThan(0);
      expect(png.subarray(0, 4).equals(PNG_MAGIC)).toBe(true);
    });

    it(`pageCardSvg → PNG: ${label}`, async () => {
      const png = await svgToPng(pageCardSvg({ title: name, subtitle: name, eyebrow: name }));
      expect(png.length).toBeGreaterThan(0);
      expect(png.subarray(0, 4).equals(PNG_MAGIC)).toBe(true);
    });
  }

  it("strips control chars but keeps visible text in the SVG markup", () => {
    const svg = coinCardSvg({
      ticker: `US${NUL}DT`,
      name: `Tether${VT} USD`,
      price: 1,
      marketCap: 1e9,
      pegCurrency: "USD",
      chainCount: 3,
    });
    // No raw control bytes leak into the SVG, and '&'/'<' are entity-escaped.
    const hasControlByte = [...svg].some((ch) => { const c = ch.codePointAt(0)!; return c < 0x20 && c !== 0x09 && c !== 0x0a && c !== 0x0d; });
    expect(hasControlByte).toBe(false);
    expect(svg).toContain("USDT");
    expect(svg).toContain("Tether USD");
  });
});
