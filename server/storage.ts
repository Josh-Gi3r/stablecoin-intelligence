// Media storage helpers, backed by Cloudflare R2 (S3-compatible).
//
// Replaces the former Manus Forge storage proxy. The public read URL is the
// R2 bucket's public endpoint (`CDN_BASE_URL`); uploads use the S3 API with an
// R2 API token. `storagePut`/`storageGet` keep their original signatures so
// callers (image generation, content scripts) are unchanged.

import { PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { ENV } from "./_core/env";

let client: S3Client | null = null;

function getClient(): S3Client {
  if (!ENV.r2Endpoint || !ENV.r2AccessKeyId || !ENV.r2SecretAccessKey || !ENV.r2Bucket) {
    throw new Error(
      "R2 storage not configured: set R2_ENDPOINT, R2_BUCKET, R2_ACCESS_KEY_ID and R2_SECRET_ACCESS_KEY"
    );
  }
  if (!client) {
    client = new S3Client({
      region: "auto",
      endpoint: ENV.r2Endpoint,
      credentials: {
        accessKeyId: ENV.r2AccessKeyId,
        secretAccessKey: ENV.r2SecretAccessKey,
      },
    });
  }
  return client;
}

function normalizeKey(relKey: string): string {
  return relKey.replace(/^\/+/, "");
}

/** Public, CDN-served URL for a stored object. */
function publicUrl(key: string): string {
  if (!ENV.cdnBaseUrl) {
    throw new Error("CDN_BASE_URL is not configured");
  }
  return `${ENV.cdnBaseUrl}/${key}`;
}

export async function storagePut(
  relKey: string,
  data: Buffer | Uint8Array | string,
  contentType = "application/octet-stream"
): Promise<{ key: string; url: string }> {
  const key = normalizeKey(relKey);
  const body = typeof data === "string" ? Buffer.from(data) : data;

  await getClient().send(
    new PutObjectCommand({
      Bucket: ENV.r2Bucket,
      Key: key,
      Body: body,
      ContentType: contentType,
      CacheControl: "public, max-age=31536000, immutable",
    })
  );

  return { key, url: publicUrl(key) };
}

export async function storageGet(
  relKey: string
): Promise<{ key: string; url: string }> {
  const key = normalizeKey(relKey);
  // The bucket is public-read, so the CDN URL is the canonical download URL.
  return { key, url: publicUrl(key) };
}
