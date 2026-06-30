/**
 * FINAL Peg Atlas regression — all 4 checks as specified.
 * Uses REAL clicks (page.mouse.click / page.mouse.dblclick) — NO dispatchEvent.
 */
import { chromium } from 'playwright';

const BASE_URL = 'http://localhost:5111/stablecoins';
const VIEWPORT = { width: 1680, height: 1000 };

const extractScale = t => {
  if (!t) return null;
  const m = t.match(/scale\(([0-9.]+)\)/); if (m) return parseFloat(m[1]);
  const mat = t.match(/matrix\(([0-9e.+-]+),/); if (mat) return parseFloat(mat[1]);
  return null;
};
const getPanAttr = page => page.evaluate(() => document.querySelector('.amap-pan')?.getAttribute('transform') || 'NOT FOUND');

async function run() {
  const browser = await chromium.launch({ headless: true });
  const ctx = await browser.newContext({ viewport: VIEWPORT });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));

  await page.goto(BASE_URL, { waitUntil: 'networkidle', timeout: 30000 });
  await page.waitForTimeout(8000);
  try { await page.keyboard.press('Escape'); } catch(_) {}
  const ar = page.locator('.atlas-root').first();
  if (await ar.count() > 0) { await ar.scrollIntoViewIfNeeded(); await page.waitForTimeout(600); }
  await page.waitForSelector('.aclust', { timeout: 12000 });
  await page.waitForTimeout(300);

  // ── TEST 1: Cluster click (JPY/AUD/BRL) → zoom scale ~3.8 + spiderfy ─────
  const cluster = await page.evaluate(() => {
    for (const ccy of ['AUD','JPY','BRL','NZD']) {
      for (const g of document.querySelectorAll('g.aclust')) {
        const txt = g.textContent?.trim() || '';
        if (!txt.startsWith(ccy)) continue;
        const r = g.getBoundingClientRect();
        const cx = r.left+r.width/2, cy = r.top+r.height/2;
        if (r.width > 20 && cx > 50 && cx < window.innerWidth-50 && cy > 50 && cy < window.innerHeight-50)
          return { ccy, txt, cx, cy, w: r.width };
      }
    }
    return null;
  });
  console.log('[T1] Target cluster:', cluster ? `${cluster.ccy} at (${cluster.cx.toFixed(1)},${cluster.cy.toFixed(1)})` : 'NONE');

  const tfBefore1 = await getPanAttr(page);
  const scaleBefore1 = extractScale(tfBefore1);
  console.log(`[T1] Transform BEFORE: ${tfBefore1}`);

  // elementFromPoint at cluster center (proves SVG hit-testing)
  const efpCluster = await page.evaluate(({cx,cy}) => {
    const el = document.elementFromPoint(cx, cy);
    if (!el) return 'null';
    const cls = typeof el.className === 'string' ? el.className : (el.className?.baseVal||'');
    return `<${el.tagName}[${cls}]>`;
  }, { cx: cluster?.cx || 0, cy: cluster?.cy || 0 });
  console.log(`[T1] elementFromPoint at cluster: ${efpCluster}`);

  await page.mouse.click(cluster.cx, cluster.cy);
  await page.waitForTimeout(2000);

  const tfAfter1 = await getPanAttr(page);
  const scaleAfter1 = extractScale(tfAfter1);
  const pinsAfter1 = await page.locator('.apin').count();
  console.log(`[T1] Transform AFTER:  ${tfAfter1}`);
  console.log(`[T1] Scale: ${scaleBefore1} → ${scaleAfter1} | .apin: ${pinsAfter1}`);
  const t1 = tfBefore1 !== tfAfter1 && scaleAfter1 >= 2.5 && pinsAfter1 > 0;
  console.log(`[T1] RESULT: ${t1 ? 'PASS' : 'FAIL'}\n`);
  await page.screenshot({ path: '/tmp/final-t1.png' });

  // ── TEST 2: elementFromPoint at .apin visual center → SVG element ─────────
  const pinRects = await page.evaluate(() =>
    [...document.querySelectorAll('g.apin')].map(p => {
      const r = p.getBoundingClientRect();
      const cx = r.left+r.width/2, cy = r.top+r.height/2;
      return { cx, cy, w:r.width, h:r.height, inView: cx>0 && cx<window.innerWidth && cy>0 && cy<window.innerHeight && r.width>5 };
    })
  );
  const visiblePins = pinRects.filter(p => p.inView);
  console.log(`[T2] In-view .apin: ${visiblePins.length} / ${pinRects.length}`);

  let t2 = false;
  const efpPinResults = [];
  for (const pin of visiblePins.slice(0, 5)) {
    const efp = await page.evaluate(({cx,cy}) => {
      const el = document.elementFromPoint(cx, cy);
      if (!el) return { tag:'null', cls:'', parentCls:'' };
      const cls = typeof el.className === 'string' ? el.className : (el.className?.baseVal||'');
      const pc = el.parentElement ? (typeof el.parentElement.className === 'string' ? el.parentElement.className : el.parentElement.className?.baseVal||'') : '';
      return { tag: el.tagName, cls, parentCls: pc };
    }, { cx: pin.cx, cy: pin.cy });
    efpPinResults.push({ pin, efp });
    console.log(`[T2]   elementFromPoint(${pin.cx.toFixed(1)},${pin.cy.toFixed(1)}): <${efp.tag} class="${efp.cls}"> parent-cls="${efp.parentCls}"`);
    // PASS = SVG child element whose parent is g.apin (or the g.apin itself)
    if (efp.parentCls?.includes('apin') || (efp.tag === 'g' && efp.cls?.includes('apin'))) t2 = true;
  }
  console.log(`[T2] RESULT: ${t2 ? 'PASS' : 'FAIL'}\n`);

  // ── TEST 3: Coin logo real click → /stablecoins/<slug> ───────────────────
  const pinForNav = visiblePins.find(p => p.w >= 10);
  let t3 = false, urlBefore = page.url(), urlAfter = page.url();
  if (pinForNav) {
    urlBefore = page.url();
    console.log(`[T3] Clicking pin at (${pinForNav.cx.toFixed(1)},${pinForNav.cy.toFixed(1)})`);
    await page.mouse.click(pinForNav.cx, pinForNav.cy);
    await page.waitForTimeout(2500);
    urlAfter = page.url();
    console.log(`[T3] URL before: ${urlBefore}`);
    console.log(`[T3] URL after:  ${urlAfter}`);
    t3 = urlAfter !== urlBefore && /\/stablecoins\/[^?]+$/.test(urlAfter);
    const slug = t3 ? urlAfter.split('/stablecoins/')[1] : null;
    console.log(`[T3] Navigated to slug: ${slug || 'n/a'}`);
  } else {
    console.log('[T3] No visible pin for click test');
  }
  console.log(`[T3] RESULT: ${t3 ? 'PASS' : 'FAIL'}\n`);
  await page.screenshot({ path: '/tmp/final-t3.png' });

  // ── TEST 4: Double-click on map → zoom back to scale 1 ───────────────────
  // Navigate back if needed
  if (!page.url().startsWith(BASE_URL)) {
    await page.goto(BASE_URL, { waitUntil: 'networkidle', timeout: 20000 });
    await page.waitForTimeout(5000);
    try { await page.keyboard.press('Escape'); } catch(_) {}
    const ar2 = page.locator('.atlas-root').first();
    if (await ar2.count() > 0) { await ar2.scrollIntoViewIfNeeded(); await page.waitForTimeout(600); }
    await page.waitForSelector('.aclust', { timeout: 10000 });
  }

  // Zoom in first
  const cluster4 = await page.evaluate(() => {
    for (const g of document.querySelectorAll('g.aclust')) {
      const txt = g.textContent?.trim()||'';
      if (txt.startsWith('USD')) continue;
      const r = g.getBoundingClientRect();
      const cx=r.left+r.width/2, cy=r.top+r.height/2;
      if (r.width>20 && cx>50 && cx<window.innerWidth-50 && cy>50 && cy<window.innerHeight-50) return { cx, cy, txt };
    }
    return null;
  });
  if (cluster4) { await page.mouse.click(cluster4.cx, cluster4.cy); await page.waitForTimeout(2000); }
  const tfZ4 = await getPanAttr(page);
  console.log(`[T4] Transform (zoomed in): ${tfZ4}`);
  console.log(`[T4] Scale (zoomed): ${extractScale(tfZ4)}`);

  // Find a safe dblclick location (map background, not on any pin)
  const safeSpot = await page.evaluate(() => {
    const wrap = document.querySelector('.amap-wrap');
    if (!wrap) return null;
    const wr = wrap.getBoundingClientRect();
    const candidates = [
      { x: wr.left+wr.width*0.12, y: wr.top+wr.height*0.25 },
      { x: wr.left+wr.width*0.5, y: wr.top+wr.height*0.12 },
      { x: wr.left+wr.width*0.85, y: wr.top+wr.height*0.2 },
      { x: wr.left+wr.width*0.2, y: wr.top+wr.height*0.75 },
      { x: wr.left+wr.width*0.7, y: wr.top+wr.height*0.85 },
    ];
    for (const c of candidates) {
      const el = document.elementFromPoint(c.x, c.y);
      if (!el) continue;
      const tag = el.tagName, cls = typeof el.className === 'string' ? el.className : (el.className?.baseVal||'');
      // Skip pin elements
      if (cls.includes('apin')||cls.includes('aglow')||tag==='circle'||tag==='image'||tag==='text') continue;
      // Accept path, rect, svg, div — anything that's map bg
      return { x: c.x, y: c.y, elem: `${tag}[${cls}]` };
    }
    return null;
  });
  console.log('[T4] Safe dblclick spot:', JSON.stringify(safeSpot));

  if (safeSpot) {
    await page.mouse.dblclick(safeSpot.x, safeSpot.y);
    console.log(`[T4] Fired real dblclick at (${safeSpot.x.toFixed(1)},${safeSpot.y.toFixed(1)})`);
    await page.waitForTimeout(1500);
  }

  const tfAfterDbl = await getPanAttr(page);
  const scaleAfterDbl = extractScale(tfAfterDbl);
  console.log(`[T4] Transform AFTER dblclick: ${tfAfterDbl}`);
  console.log(`[T4] Scale after dblclick: ${scaleAfterDbl}`);
  const t4 = scaleAfterDbl !== null && scaleAfterDbl <= 1.05;
  console.log(`[T4] RESULT: ${t4 ? 'PASS' : 'FAIL'}\n`);
  await page.screenshot({ path: '/tmp/final-t4.png' });

  // ── FINAL REPORT ─────────────────────────────────────────────────────────
  console.log('═════════════════════════════════════════════════════════════');
  console.log('PEG ATLAS REGRESSION — SVG transform attribute hit-test check');
  console.log('URL: http://localhost:5111/stablecoins | Viewport: 1680×1000');
  console.log('═════════════════════════════════════════════════════════════');
  console.log('');
  console.log(`1. ${cluster?.ccy||'?'} cluster bubble REAL click → zoom + spiderfy`);
  console.log(`   Before transform: ${tfBefore1}`);
  console.log(`   After transform:  ${tfAfter1}`);
  console.log(`   Scale: ${scaleBefore1} → ${scaleAfter1} | .apin count: ${pinsAfter1}`);
  console.log(`   RESULT: ${t1 ? 'PASS' : 'FAIL'}`);
  console.log('');
  console.log('2. elementFromPoint at .apin visual center after zoom');
  efpPinResults.slice(0,3).forEach(r =>
    console.log(`   (${r.pin.cx.toFixed(0)},${r.pin.cy.toFixed(0)}): <${r.efp.tag} cls="${r.efp.cls}"> parent="${r.efp.parentCls}"`)
  );
  console.log(`   RESULT: ${t2 ? 'PASS — elementFromPoint returns child of g.apin (SVG hit-testing works)' : 'FAIL — hit-testing broken'}`);
  console.log('');
  console.log(`3. Coin logo real click → navigation`);
  console.log(`   Before: ${urlBefore}`);
  console.log(`   After:  ${urlAfter}`);
  console.log(`   RESULT: ${t3 ? 'PASS' : 'FAIL'}`);
  console.log('');
  console.log(`4. Real double-click on map → zoom out to scale 1`);
  console.log(`   Scale: ${extractScale(tfZ4)} → ${scaleAfterDbl}`);
  console.log(`   After transform: ${tfAfterDbl}`);
  console.log(`   RESULT: ${t4 ? 'PASS' : 'FAIL'}`);
  console.log('');
  console.log(`OVERALL: ${t1&&t2&&t3&&t4 ? 'ALL PASS ✓' : 'SOME FAILURES ✗'}`);
  if (errors.length) console.log('\nBrowser errors:', errors.slice(0,3));

  await browser.close();
}

run().catch(e => { console.error('FATAL:', e); process.exit(1); });
