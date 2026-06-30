/**
 * On-the-fly image resizer — serves WebP scaled to the requested display width.
 *
 * Stablecoin Intelligence article images live full-resolution on Cloudflare R2 (900KB–1.7MB PNGs)
 * and were shipped at native size into ~300px cards. This fetches the original,
 * resizes via sharp, and returns a much smaller WebP, cached in-process with a
 * long Cache-Control. Wired from the client via lib/img.ts (src + srcset).
 *
 * SSRF-safe: only fetches from our own image hosts (R2 + the CDN + example.com).
 * Any rejection or failure degrades gracefully — the /img route 302s back to
 * the original URL, so the image still loads (just unoptimized).
 */
import sharp from "sharp";

// Only our own image hosts. Broad "*.r2.dev" is deliberately NOT allowed —
// anyone can create a pub-<hash>.r2.dev bucket, which would turn /img into an
// open proxy for arbitrary R2 content (resource-abuse amplification + serving
// attacker bytes under our domain). Pin to our bucket + CDN + own subdomains.
const ALLOWED_SUFFIXES = [".example.com"];
const ALLOWED_HOSTS = new Set<string>([
  "example.com",
  // Our public R2 bucket — the hash is public (it's in every article image URL).
  "cdn.example.com",
]);
for (const h of [process.env.CDN_BASE_URL, process.env.R2_PUBLIC_HOST]) {
  try {
    if (h) ALLOWED_HOSTS.add(new URL(/:\/\//.test(h) ? h : `https://${h}`).host.toLowerCase());
  } catch {
    /* unset/invalid — the static allowlist still covers our bucket + domain */
  }
}

export function isAllowedImageHost(src: string): boolean {
  try {
    const u = new URL(src);
    if (u.protocol !== "https:" && u.protocol !== "http:") return false;
    const host = u.host.toLowerCase();
    return ALLOWED_HOSTS.has(host) || ALLOWED_SUFFIXES.some((s) => host.endsWith(s));
  } catch {
    return false;
  }
}

export interface ResizedImage {
  buf: Buffer;
  type: string;
}

const cache = new Map<string, { buf: Buffer; type: string; exp: number }>();
const TTL_MS = 7 * 24 * 60 * 60 * 1000; // image bytes for a given URL are effectively immutable

export async function resizeRemoteImage(
  src: string,
  width: number,
  now: number,
): Promise<ResizedImage | null> {
  const w = Math.max(16, Math.min(1600, Math.round(width) || 640));
  const key = `${w}|${src}`;
  const hit = cache.get(key);
  if (hit && hit.exp > now) return { buf: hit.buf, type: hit.type };

  if (!isAllowedImageHost(src)) return null;

  // redirect: "manual" — do NOT follow cross-host redirects. isAllowedImageHost
  // only validates `src`; following a redirect from an allowed origin (e.g. an
  // open redirect) to an internal address would bypass the allowlist (SSRF). Our
  // R2/CDN origins serve image bytes directly, so a redirect here means "not our
  // image" → bail. An opaqueredirect response reports ok=false, caught below.
  const res = await fetch(src, { signal: AbortSignal.timeout(8000), redirect: "manual" });
  if (!res.ok) return null;
  const ct = res.headers.get("content-type") || "";
  if (!ct.startsWith("image/")) return null;

  const input = Buffer.from(await res.arrayBuffer());
  const buf = await sharp(input, { failOn: "none", animated: false })
    .rotate() // honour EXIF orientation
    .resize({ width: w, withoutEnlargement: true })
    .webp({ quality: 78 })
    .toBuffer();

  const out: ResizedImage = { buf, type: "image/webp" };
  cache.set(key, { ...out, exp: now + TTL_MS });
  if (cache.size > 600) {
    for (const k of cache.keys()) {
      cache.delete(k);
      if (cache.size <= 450) break;
    }
  }
  return out;
}
