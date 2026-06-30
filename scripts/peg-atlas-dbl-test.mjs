/**
 * Isolated double-click zoom-out test.
 */
import { chromium } from 'playwright';

const URL = 'http://localhost:5111/stablecoins';
const VIEWPORT = { width: 1680, height: 1000 };

function extractScale(t) {
  if (!t) return null;
  const m = t.match(/scale\(([0-9.]+)\)/);
  if (m) return parseFloat(m[1]);
  const mat = t.match(/matrix\(([0-9e.+-]+),/);
  if (mat) return parseFloat(mat[1]);
  return null;
}

async function run() {
  const browser = await chromium.launch({ headless: true });
  const ctx = await browser.newContext({ viewport: VIEWPORT });
  const page = await ctx.newPage();

  page.on('pageerror', err => console.log('[ERR]', err.message));

  await page.goto(URL, { waitUntil: 'networkidle', timeout: 30000 });
  await page.waitForTimeout(8000);
  try { await page.keyboard.press('Escape'); } catch(_) {}

  const atlasEl = page.locator('.atlas-root').first();
  if (await atlasEl.count() > 0) { await atlasEl.scrollIntoViewIfNeeded(); await page.waitForTimeout(600); }
  await page.waitForSelector('.aclust', { timeout: 10000 });
  await page.waitForTimeout(300);

  // Zoom in by clicking a cluster
  const cluster = await page.evaluate(() => {
    for (const g of document.querySelectorAll('g.aclust')) {
      const txt = g.textContent?.trim() || '';
      if (txt.startsWith('USD')) continue;
      const r = g.getBoundingClientRect();
      const cx = r.left + r.width/2, cy = r.top + r.height/2;
      if (r.width > 20 && cx > 100 && cx < window.innerWidth-100 && cy > 100 && cy < window.innerHeight-100)
        return { txt, cx, cy, w:r.width };
    }
    return null;
  });

  console.log('Cluster for zoom-in:', cluster);
  if (!cluster) { console.log('No cluster found'); await browser.close(); return; }

  await page.mouse.click(cluster.cx, cluster.cy);
  await page.waitForTimeout(2000);

  const tfZoomed = await page.evaluate(() => {
    const el = document.querySelector('.amap-pan');
    return el ? el.getAttribute('transform') : 'NOT FOUND';
  });
  const scaleBefore = extractScale(tfZoomed);
  console.log(`Transform (zoomed): ${tfZoomed}`);
  console.log(`Scale (zoomed): ${scaleBefore}`);

  // Get the .amap-wrap bounds — we need to double-click inside it
  // but NOT on a pin that would navigate
  const wrapBox = await page.locator('.amap-wrap').first().boundingBox();
  console.log('amap-wrap bounding box:', JSON.stringify(wrapBox));

  // Find a spot in the map that has NO pin on it (ocean area)
  // Use the map background — try top-left ocean area
  const safeDblClickSpot = await page.evaluate(() => {
    const wrap = document.querySelector('.amap-wrap');
    if (!wrap) return null;
    const wr = wrap.getBoundingClientRect();
    // Try several spots and find one where elementFromPoint returns path/rect (map bg) not circle/image/g.apin
    const spots = [
      { x: wr.left + wr.width * 0.15, y: wr.top + wr.height * 0.3 },  // top-left (ocean)
      { x: wr.left + wr.width * 0.2, y: wr.top + wr.height * 0.6 },   // mid-left
      { x: wr.left + wr.width * 0.8, y: wr.top + wr.height * 0.2 },   // top-right
      { x: wr.left + wr.width * 0.5, y: wr.top + wr.height * 0.15 },  // top-center
      { x: wr.left + wr.width * 0.7, y: wr.top + wr.height * 0.85 },  // bottom-right
    ];
    for (const s of spots) {
      const el = document.elementFromPoint(s.x, s.y);
      if (!el) continue;
      const cls = typeof el.className === 'string' ? el.className : (el.className?.baseVal || '');
      const tag = el.tagName;
      // Good spot = SVG path (country) or rect (sea background) — not a pin element
      const isPin = cls.includes('apin') || cls.includes('aglow') || tag === 'circle' || tag === 'image' || tag === 'text';
      if (!isPin) return { x: s.x, y: s.y, element: `${tag}[${cls}]` };
    }
    return null;
  });
  console.log('Safe dblclick spot:', JSON.stringify(safeDblClickSpot));

  if (!safeDblClickSpot) {
    console.log('Could not find pin-free spot for dblclick');
    await browser.close();
    return;
  }

  // elementFromPoint at that spot
  const efpSpot = await page.evaluate(({x,y}) => {
    const el = document.elementFromPoint(x, y);
    if (!el) return 'null';
    const cls = typeof el.className === 'string' ? el.className : (el.className?.baseVal||'');
    return `<${el.tagName} class="${cls}">`;
  }, { x: safeDblClickSpot.x, y: safeDblClickSpot.y });
  console.log(`elementFromPoint at dblclick spot: ${efpSpot}`);

  // Real double-click
  await page.mouse.dblclick(safeDblClickSpot.x, safeDblClickSpot.y);
  console.log(`Fired dblclick at (${safeDblClickSpot.x.toFixed(1)},${safeDblClickSpot.y.toFixed(1)})`);
  await page.waitForTimeout(1500);

  const urlAfter = page.url();
  const tfAfterDbl = await page.evaluate(() => {
    const el = document.querySelector('.amap-pan');
    return el ? el.getAttribute('transform') : 'NOT FOUND';
  });
  const scaleAfter = extractScale(tfAfterDbl);
  console.log(`Transform AFTER dblclick: ${tfAfterDbl}`);
  console.log(`Scale: ${scaleBefore} → ${scaleAfter}`);
  console.log(`URL after dblclick: ${urlAfter}`);

  const pass = scaleAfter !== null && scaleAfter <= 1.1 && urlAfter === URL || urlAfter.endsWith('/stablecoins');
  console.log('\nTEST 4 (isolated):', pass ? 'PASS' : 'FAIL');

  await page.screenshot({ path: '/tmp/dbl-test.png' });
  await browser.close();
}

run().catch(e => { console.error('FATAL:', e); process.exit(1); });
