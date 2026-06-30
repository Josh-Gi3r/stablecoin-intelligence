/**
 * SSRF guard for the /img resizer. The resizer fetches `src` server-side, so the
 * host allowlist is the security boundary. Regression test for the open-proxy
 * hole where any *.r2.dev (an attacker-creatable bucket) was accepted.
 */
import { describe, it, expect } from "vitest";
import { isAllowedImageHost } from "./_core/imageProxy";

describe("isAllowedImageHost", () => {
  it("allows our own bucket / CDN / domain", () => {
    expect(isAllowedImageHost("https://cdn.example.com/images/x.png")).toBe(true);
    expect(isAllowedImageHost("https://example.com/og/x.png")).toBe(true);
    expect(isAllowedImageHost("https://media.example.com/x.png")).toBe(true);
  });

  it("rejects arbitrary attacker-controlled r2.dev buckets (the open-proxy hole)", () => {
    expect(isAllowedImageHost("https://pub-evilhash.r2.dev/huge.png")).toBe(false);
    expect(isAllowedImageHost("https://evil.r2.dev/x.png")).toBe(false);
    expect(isAllowedImageHost("https://account.r2.cloudflarestorage.com/x")).toBe(false);
  });

  it("rejects suffix-spoofing, internal targets, and non-http schemes", () => {
    expect(isAllowedImageHost("https://pub-x.r2.dev.evil.com/x.png")).toBe(false);
    expect(isAllowedImageHost("https://example.com.evil.com/x.png")).toBe(false);
    expect(isAllowedImageHost("http://169.254.169.254/latest/meta-data/")).toBe(false);
    expect(isAllowedImageHost("http://localhost:5111/admin")).toBe(false);
    expect(isAllowedImageHost("file:///etc/passwd")).toBe(false);
    expect(isAllowedImageHost("not-a-url")).toBe(false);
  });

  it("treats a redirect-pivot URL by its real host — SSRF guard is redirect:manual, not this check", () => {
    // An allowed origin (example.com) with an internal target smuggled into the
    // query still has host=example.com, so the host check passes — by design. The
    // pivot is blocked elsewhere: the /img route only 302s back to an allowed
    // `src`, and resizeRemoteImage fetches with redirect:"manual" so it can't be
    // bounced off example.com to 169.254.169.254. This pins that boundary so a
    // future refactor doesn't re-introduce redirect:"follow" thinking the host
    // check alone is sufficient.
    expect(isAllowedImageHost("https://example.com/img?src=http://169.254.169.254/")).toBe(true);
  });
});
