/**
 * `new Date(x).toISOString()` that never throws. External-API and DB timestamps
 * can't be trusted — a missing/garbage/NaN value makes `new Date(x)` an
 * "Invalid Date" whose `.toISOString()` throws `RangeError: Invalid time value`,
 * which otherwise takes down the whole report/sync for one bad row. Falls back
 * to "now" instead.
 */
export function toIsoSafe(value: unknown): string {
  const d = new Date((value ?? "") as string | number | Date);
  return Number.isNaN(d.getTime()) ? new Date().toISOString() : d.toISOString();
}

/**
 * Like `toIsoSafe`, but returns `undefined` for missing/invalid input instead of
 * falling back to "now". For OPTIONAL fields — sitemap `<lastmod>`, OG article
 * dates — where omitting the field is better than emitting a wrong timestamp,
 * and (critically) where a raw `new Date(x).toISOString()` would otherwise throw
 * `RangeError` on a garbage DB value and take down the whole sitemap / OG inject.
 */
export function toIsoSafeOrNull(value: unknown): string | undefined {
  if (value === null || value === undefined || value === "") return undefined;
  const d = new Date(value as string | number | Date);
  return Number.isNaN(d.getTime()) ? undefined : d.toISOString();
}
