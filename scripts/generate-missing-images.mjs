#!/usr/bin/env node
/**
 * Generate images for articles missing them.
 * Uses the Manus built-in ImageService (Connect protocol).
 * Uploads to S3 via manus-upload-file --webdev and updates the DB.
 */
import 'dotenv/config';
import postgres from 'postgres';
import { execSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import os from 'os';

const sql = postgres(process.env.POSTGRES_URL, {
  ssl: { rejectUnauthorized: false },
  connect_timeout: 15,
  idle_timeout: 30,
  max: 3
});

const FORGE_API_URL = process.env.BUILT_IN_FORGE_API_URL;
const FORGE_API_KEY = process.env.BUILT_IN_FORGE_API_KEY;

// Brand style prompt suffix for all images
const STYLE_SUFFIX = `Professional editorial illustration. Clean white background with thin black line art. Sea green (#00D26A) as accent color. Minimal color palette: white, black, sea green only. No text or typography in the image. Financial publication quality. Sharp geometric shapes. Modern infographic aesthetic.`;

function buildPrompt(title) {
  const t = title.toLowerCase();
  
  if (t.includes('visa') && t.includes('mercuryo')) return `Two payment cards connecting via a digital bridge, crypto coins transforming into fiat currency symbols. ${STYLE_SUFFIX}`;
  if (t.includes('visa') && t.includes('stablecoin')) return `Visa logo abstracted as geometric shapes, digital dollar coins flowing through payment networks. ${STYLE_SUFFIX}`;
  if (t.includes('visa') && t.includes('revenue')) return `Bar chart showing financial growth, digital payment symbols, corporate headquarters silhouette. ${STYLE_SUFFIX}`;
  if (t.includes('visa') && t.includes('digital')) return `Global payment network map with digital currency nodes, stablecoin symbols. ${STYLE_SUFFIX}`;
  if (t.includes('u.s. marshals') || t.includes('insider theft')) return `Government building with a broken lock, digital vault, security breach visualization. ${STYLE_SUFFIX}`;
  if (t.includes('tether') && t.includes('usa')) return `US flag abstracted as geometric stripes, USDT coin with federal seal motif. ${STYLE_SUFFIX}`;
  if (t.includes('silver') && t.includes('record')) return `Silver bar chart exploding upward, industrial machinery silhouette, precious metal ingots. ${STYLE_SUFFIX}`;
  if (t.includes('ripple') && t.includes('saudi')) return `Saudi Arabian skyline with XRP ripple waves, Vision 2030 geometric motif. ${STYLE_SUFFIX}`;
  if (t.includes('revolut') && t.includes('mexico')) return `Mexico City skyline, smartphone with money transfer arrows, peso and dollar symbols. ${STYLE_SUFFIX}`;
  if (t.includes('mesh') && t.includes('unicorn')) return `Unicorn silhouette made of payment network nodes, $75M milestone marker. ${STYLE_SUFFIX}`;
  if (t.includes('merchants') && t.includes('credit card')) return `Credit card being cut by scissors, merchant coalition shield, swipe fee dollar symbols. ${STYLE_SUFFIX}`;
  if (t.includes('mastercard') && t.includes('capital one')) return `Two corporate shields merging, payment network diagram, handshake over digital grid. ${STYLE_SUFFIX}`;
  if (t.includes('mexc') && t.includes('ether.fi')) return `Crypto card with cashback percentage badge, Ethereum logo abstracted, payment terminal. ${STYLE_SUFFIX}`;
  if (t.includes('gold') && t.includes('5,100')) return `Gold bar stack breaking through a price ceiling, safe-haven vault, precious metal surge. ${STYLE_SUFFIX}`;
  if (t.includes('fidelity') && t.includes('stablecoin')) return `Wall Street building silhouette, digital dollar coin with institutional seal, vault door. ${STYLE_SUFFIX}`;
  if (t.includes('fca') && t.includes('htx')) return `UK regulatory gavel striking a crypto exchange symbol, FCA shield emblem. ${STYLE_SUFFIX}`;
  if (t.includes('fca') && t.includes('sterling')) return `British pound sterling symbol transforming into a stablecoin, UK regulatory framework diagram. ${STYLE_SUFFIX}`;
  if (t.includes('ethena') && t.includes('usde')) return `USDe coin expanding globally, delta-neutral balance scale, exchange platform nodes. ${STYLE_SUFFIX}`;
  if (t.includes('deutsche bank') && t.includes('gold')) return `Gold price forecast chart with target line, investment bank corporate silhouette. ${STYLE_SUFFIX}`;
  if (t.includes('custodial') && t.includes('non-custodial')) return `Two wallet types side by side: one with a lock (custodial), one with a key (non-custodial), comparison diagram. ${STYLE_SUFFIX}`;
  if (t.includes('crypto adoption') && t.includes('retail')) return `US retail store with crypto payment symbols, adoption gauge, consumer silhouettes. ${STYLE_SUFFIX}`;
  if (t.includes('capital one') && t.includes('brex')) return `Two corporate buildings merging, business payments network diagram, acquisition deal. ${STYLE_SUFFIX}`;
  if (t.includes('bybit') && t.includes('iban')) return `IBAN bank account merging with crypto exchange interface, seamless fiat-crypto bridge. ${STYLE_SUFFIX}`;
  if (t.includes('bitgo') && t.includes('ipo')) return `Stock exchange ticker with institutional custody vault, IPO bell, financial institution. ${STYLE_SUFFIX}`;
  if (t.includes('bcon') && t.includes('non-custodial')) return `Merchant payment gateway with non-custodial key symbol, global commerce network. ${STYLE_SUFFIX}`;
  if (t.includes('asian regulators') || (t.includes('asia') && t.includes('fintech'))) return `Asian city skylines with regulatory framework overlay, fintech directive arrows. ${STYLE_SUFFIX}`;
  if (t.includes('agentic ai') || t.includes('walmart')) return `AI agent robot managing vendor negotiations, supply chain diagram, market forecast chart. ${STYLE_SUFFIX}`;
  if (t.includes('best crypto wallets')) return `Grid of crypto wallet icons, security shield, comparison checklist. ${STYLE_SUFFIX}`;
  if (t.includes('stablecoins') && t.includes('global payments')) return `Stablecoin coins flowing through global payment pipes, world map with transaction nodes. ${STYLE_SUFFIX}`;
  if (t.includes('visa') && t.includes('q1 2026')) return `Quarterly earnings chart, digital payment growth arrows, corporate report aesthetic. ${STYLE_SUFFIX}`;
  if (t.includes('visa') && t.includes('new course')) return `Corporate ship navigating toward stablecoin lighthouse, strategic pivot diagram. ${STYLE_SUFFIX}`;
  if (t.includes('payment industry trends')) return `Payment industry trend arrows, stablecoin and agentic commerce icons, forecast chart. ${STYLE_SUFFIX}`;
  if (t.includes('fintech industry predictions')) return `Fintech crystal ball showing predictions, interchange war chess pieces, agentic commerce robot. ${STYLE_SUFFIX}`;
  
  // Generic fallback
  if (t.includes('stablecoin')) return `Stablecoin coins with dollar peg symbol, blockchain network, financial stability scale. ${STYLE_SUFFIX}`;
  if (t.includes('crypto')) return `Cryptocurrency coins and blockchain nodes, digital finance network diagram. ${STYLE_SUFFIX}`;
  if (t.includes('payment')) return `Digital payment flow diagram, transaction arrows, global finance network. ${STYLE_SUFFIX}`;
  if (t.includes('regulation') || t.includes('regulatory')) return `Regulatory gavel and compliance checklist, financial law book, government building silhouette. ${STYLE_SUFFIX}`;
  if (t.includes('bank') || t.includes('banking')) return `Bank building with digital transformation overlay, financial network diagram. ${STYLE_SUFFIX}`;
  
  return `Financial technology editorial illustration. ${STYLE_SUFFIX}`;
}

async function generateImage(prompt) {
  const baseUrl = FORGE_API_URL.endsWith('/') ? FORGE_API_URL : `${FORGE_API_URL}/`;
  const fullUrl = new URL('images.v1.ImageService/GenerateImage', baseUrl).toString();
  
  const response = await fetch(fullUrl, {
    method: 'POST',
    headers: {
      'accept': 'application/json',
      'content-type': 'application/json',
      'connect-protocol-version': '1',
      'authorization': `Bearer ${FORGE_API_KEY}`
    },
    body: JSON.stringify({
      prompt,
      original_images: []
    })
  });
  
  if (!response.ok) {
    const detail = await response.text().catch(() => '');
    throw new Error(`Image generation failed (${response.status}): ${detail}`);
  }
  
  const result = await response.json();
  return {
    b64Json: result.image.b64Json,
    mimeType: result.image.mimeType || 'image/png'
  };
}

async function saveAndUpload(b64Json, articleId) {
  const tmpFile = path.join(os.tmpdir(), `article-${articleId}.png`);
  const buffer = Buffer.from(b64Json, 'base64');
  fs.writeFileSync(tmpFile, buffer);
  
  // Upload to CDN via manus-upload-file --webdev
  const result = execSync(`manus-upload-file --webdev ${tmpFile}`, { encoding: 'utf8' }).trim();
  const lines = result.split('\n');
  const cdnUrl = lines.find(l => l.trim().startsWith('https://')) || lines[lines.length - 1].trim();
  
  fs.unlinkSync(tmpFile);
  return cdnUrl;
}

async function main() {
  const articles = await sql`SELECT id, title, slug FROM articles WHERE image IS NULL OR image = '' ORDER BY id DESC`;
  
  console.log(`Found ${articles.length} articles missing images\n`);
  
  let success = 0;
  let failed = 0;
  
  for (const article of articles) {
    try {
      console.log(`[${success + failed + 1}/${articles.length}] ${article.title.substring(0, 65)}...`);
      
      const prompt = buildPrompt(article.title);
      const { b64Json } = await generateImage(prompt);
      const cdnUrl = await saveAndUpload(b64Json, article.id);
      
      await sql`UPDATE articles SET image = ${cdnUrl} WHERE id = ${article.id}`;
      console.log(`  ✅ ${cdnUrl.substring(0, 70)}`);
      success++;
      
      // Brief pause between requests
      await new Promise(r => setTimeout(r, 500));
      
    } catch (err) {
      console.error(`  ❌ Failed: ${err.message}`);
      failed++;
    }
  }
  
  console.log(`\nDone! ${success} succeeded, ${failed} failed`);
  await sql.end();
}

main().catch(e => { console.error(e); process.exit(1); });
