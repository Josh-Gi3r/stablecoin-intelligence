/**
 * Embeddable safety badge — a compact SVG an issuer or site can drop in to show
 * Stablecoin Intelligence's independent safety grade for a coin. Served cross-origin (CORS *) from
 * /embed/safety/:ticker.svg in _core/index.ts.
 *
 * Pure + deterministic: (ticker, grade, score) → SVG string. No I/O.
 */
import type { SafetyGrade } from "../../shared/safety-score";

const GRADE_BG: Record<SafetyGrade, string> = {
  A: "#00D26A",
  B: "#5BB318",
  C: "#F5A524",
  D: "#E5484D",
  UNRATED: "#9AA0A6",
};
const GRADE_FG: Record<SafetyGrade, string> = {
  A: "#003d1f",
  B: "#1c3300",
  C: "#5a3a00",
  D: "#ffffff",
  UNRATED: "#ffffff",
};

export interface SafetyBadgeData {
  ticker: string;
  grade: SafetyGrade;
  overall: number | null;
}

// Escape for XML text + strip C0 control chars (defence-in-depth for a value
// that originates from a URL param). Char-code loop, not a regex with literal
// control escapes — those have bitten this codebase before.
function esc(s: string): string {
  let out = "";
  for (let i = 0; i < s.length; i++) {
    const code = s.charCodeAt(i);
    if (code < 0x20) continue;
    const ch = s[i];
    out +=
      ch === "&" ? "&amp;" :
      ch === "<" ? "&lt;" :
      ch === ">" ? "&gt;" :
      ch === '"' ? "&quot;" :
      ch === "'" ? "&#39;" : ch;
  }
  return out;
}

export function safetyBadgeSvg(d: SafetyBadgeData): string {
  const grade: SafetyGrade = (["A", "B", "C", "D", "UNRATED"] as const).includes(d.grade)
    ? d.grade
    : "UNRATED";
  const ticker = esc(d.ticker.toUpperCase()).slice(0, 8) || "—";
  const bg = GRADE_BG[grade];
  const fg = GRADE_FG[grade];
  const gradeLabel = grade === "UNRATED" ? "–" : grade;
  const rated = grade !== "UNRATED" && d.overall != null;
  const scoreLine = rated ? `Score ${Math.round(d.overall as number)} / 100` : "Not yet rated";

  const W = 220;
  const H = 64;
  const sq = 38; // grade square
  const sqX = W - sq - 16;
  const sqY = (H - sq) / 2;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Stablecoin Intelligence safety grade ${gradeLabel} for ${ticker}">
  <title>Stablecoin Intelligence Safety — ${ticker}: grade ${gradeLabel}${rated ? `, score ${Math.round(d.overall as number)}/100` : ""}</title>
  <rect x="0.75" y="0.75" width="${W - 1.5}" height="${H - 1.5}" fill="#ffffff" stroke="#000000" stroke-width="1.5"/>
  <text x="16" y="22" font-family="Arial,Helvetica,sans-serif" font-size="9.5" font-weight="700" letter-spacing="1.3" fill="#111111">Stablecoin Intelligence SAFETY</text>
  <text x="16" y="43" font-family="Arial,Helvetica,sans-serif" font-size="19" font-weight="800" fill="#111111">${ticker}</text>
  <text x="16" y="56" font-family="Arial,Helvetica,sans-serif" font-size="9" font-weight="600" letter-spacing="0.2" fill="#8a8a8a">${scoreLine}</text>
  <rect x="${sqX}" y="${sqY}" width="${sq}" height="${sq}" fill="${bg}" stroke="#000000" stroke-width="1.5"/>
  <text x="${sqX + sq / 2}" y="${sqY + sq / 2 + 8}" text-anchor="middle" font-family="Arial,Helvetica,sans-serif" font-size="23" font-weight="800" fill="${fg}">${gradeLabel}</text>
</svg>`;
}
