/**
 * Download all article images and video clips from files.manuscdn.com / CloudFront to sandbox.
 * Saves to /home/ubuntu/stablecoinintel_media_backup/images/ and /home/ubuntu/stablecoinintel_media_backup/clips/
 */
import pg from 'pg';
import { createWriteStream, mkdirSync, existsSync } from 'fs';
import { pipeline } from 'stream/promises';
import path from 'path';
import https from 'https';
import http from 'http';

const { Client } = pg;

const IMAGES_DIR = '/home/ubuntu/stablecoinintel_media_backup/images';
const CLIPS_DIR = '/home/ubuntu/stablecoinintel_media_backup/clips';
mkdirSync(IMAGES_DIR, { recursive: true });
mkdirSync(CLIPS_DIR, { recursive: true });

async function downloadFile(url, destPath) {
  if (existsSync(destPath)) {
    console.log(`  SKIP (exists): ${path.basename(destPath)}`);
    return true;
  }
  return new Promise((resolve, reject) => {
    const proto = url.startsWith('https') ? https : http;
    const req = proto.get(url, { timeout: 60000 }, (res) => {
      if (res.statusCode === 301 || res.statusCode === 302 || res.statusCode === 307 || res.statusCode === 308) {
        // Follow redirect
        downloadFile(res.headers.location, destPath).then(resolve).catch(reject);
        return;
      }
      if (res.statusCode !== 200) {
        reject(new Error(`HTTP ${res.statusCode} for ${url}`));
        return;
      }
      const ws = createWriteStream(destPath);
      pipeline(res, ws).then(() => resolve(true)).catch(reject);
    });
    req.on('error', reject);
    req.on('timeout', () => { req.destroy(); reject(new Error(`Timeout: ${url}`)); });
  });
}

// --- 1. Download article images from DB ---
const client = new Client({ connectionString: process.env.POSTGRES_URL });
await client.connect();

const articles = await client.query(`
  SELECT id, slug, image 
  FROM articles 
  WHERE image IS NOT NULL AND image != ''
  ORDER BY id
`);

console.log(`\nFound ${articles.rows.length} articles with images`);

let imgOk = 0, imgFail = 0;
const failedImages = [];

for (const row of articles.rows) {
  const url = row.image;
  const ext = url.split('?')[0].split('.').pop() || 'jpg';
  const filename = `article_${row.id}_${row.slug.slice(0, 40).replace(/[^a-z0-9]/g, '_')}.${ext}`;
  const destPath = path.join(IMAGES_DIR, filename);
  
  process.stdout.write(`  [${row.id}] ${filename.slice(0, 60)}... `);
  try {
    await downloadFile(url, destPath);
    console.log('OK');
    imgOk++;
  } catch (e) {
    console.log(`FAIL: ${e.message}`);
    failedImages.push({ id: row.id, slug: row.slug, url, error: e.message });
    imgFail++;
  }
}

await client.end();

// --- 2. Download video clips from clips.ts ---
// Read clips.ts and extract all videoUrl values
import { readFileSync } from 'fs';
const clipsTs = readFileSync('/home/ubuntu/stablecoinintel/client/src/data/clips.ts', 'utf8');
const videoUrlMatches = [...clipsTs.matchAll(/videoUrl:\s*["']([^"']+)["']/g)];
const titleMatches = [...clipsTs.matchAll(/title:\s*["']([^"']+)["']/g)];

console.log(`\nFound ${videoUrlMatches.length} video clips`);

let clipOk = 0, clipFail = 0;
for (let i = 0; i < videoUrlMatches.length; i++) {
  const url = videoUrlMatches[i][1];
  const title = titleMatches[i]?.[1] ?? `clip_${i+1}`;
  const ext = url.split('?')[0].split('.').pop() || 'mp4';
  const filename = `clip_${String(i+1).padStart(2,'0')}_${title.slice(0,40).replace(/[^a-z0-9]/gi,'_')}.${ext}`;
  const destPath = path.join(CLIPS_DIR, filename);
  
  process.stdout.write(`  [${i+1}] ${filename.slice(0,60)}... `);
  try {
    await downloadFile(url, destPath);
    console.log('OK');
    clipOk++;
  } catch (e) {
    console.log(`FAIL: ${e.message}`);
    clipFail++;
  }
}

// --- Summary ---
console.log(`\n========== DOWNLOAD SUMMARY ==========`);
console.log(`Images: ${imgOk} OK, ${imgFail} FAILED`);
console.log(`Clips:  ${clipOk} OK, ${clipFail} FAILED`);
if (failedImages.length > 0) {
  console.log(`\nFailed images:`);
  for (const f of failedImages) console.log(`  [${f.id}] ${f.slug}: ${f.error}`);
}
console.log(`\nImages saved to: ${IMAGES_DIR}`);
console.log(`Clips saved to:  ${CLIPS_DIR}`);
