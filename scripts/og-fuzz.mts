import { coinCardSvg, pageCardSvg, svgToPng } from "../server/_core/ogImage.ts";

const NUL = String.fromCharCode(0);
const VT = String.fromCharCode(11);
const FF = String.fromCharCode(12);
const ESC = String.fromCharCode(27);

const cases: Array<[string, string]> = [
  ["ampersand+lt", "AT&T <b>Coin</b>"],
  ["null byte", `Bad${NUL}Coin`],
  ["vertical tab", `Vert${VT}Tab`],
  ["FF + ESC", `Form${FF}Feed${ESC}Esc`],
  ["quote", 'Coin "Quoted"'],
  ["astral emoji", "Doge\u{1F680}\u{1F4B0}Coin"],
  ["very long", "X".repeat(5000)],
];

let broke = 0;
for (const [label, name] of cases) {
  try {
    await svgToPng(coinCardSvg({ ticker: name, name, price: 1, marketCap: 1e9, pegCurrency: "USD", chainCount: 3 }));
    await svgToPng(pageCardSvg({ title: name, subtitle: name, eyebrow: name }));
    console.log("  ok    ", label);
  } catch (e) {
    broke++;
    console.log("  BROKE ", label, "->", (e as Error).message.slice(0, 80));
  }
}
console.log(broke ? `\n${broke} input(s) crash sharp -> 500 on the OG route` : "\nall inputs survived");
