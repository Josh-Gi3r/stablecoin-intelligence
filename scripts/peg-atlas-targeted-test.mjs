/**
 * Targeted Peg Atlas regression test:
 * 1. Cluster bubble click (JPY/AUD/BRL) → zoom + spiderfy
 * 2. Coin logo click after zoom → navigates to /stablecoins/<slug>
 * 3. Double-click → zoom out back to scale 1
 * 4. elementFromPoint at pin visual center after zoom (hit-test proof)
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

async function getAtlasPanTransform(page) {
  return page.evaluate(() => {
    const el = document.querySelector('.amap-pan');
    if (!el) return 'NOT FOUND';
    // SVG transform ATTRIBUTE (not style)
    const attr = el.getAttribute('transform');
    const style = el.style.transform || getComputedStyle(el).transform;
    return { attr, style };
  });
}

async function dismissModal(page) {
  try {
    const closeBtn = page.locator('[role="dialog"] button').filter({ hasText: /close|dismiss|✕|×/i }).first();
    if (await closeBtn.count() > 0) { await closeBtn.click({ timeout: 2000 }); await page.waitForTimeout(400); return; }
    await page.keyboard.press('Escape');
    await page.waitForTimeout(400);
  } catch (_) {}
}

async function run() {
  const browser = await chromium.launch({ headless: true });
  const ctx = await browser.newContext({ viewport: VIEWPORT });
  const page = await ctx.newPage();

  const errors = [];
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
  page.on('pageerror', err => errors.push('[pageerror] ' + err.message));

  console.log('Navigating to', URL);
  await page.goto(URL, { waitUntil: 'networkidle', timeout: 30000 });
  console.log('Waiting 8s for atlas chunk...');
  await page.waitForTimeout(8000);

  if (await page.locator('[role="dialog"]').count() > 0) { await dismissModal(page); }

  // Scroll to atlas
  const atlasRoot = page.locator('.atlas-root').first();
  if (await atlasRoot.count() > 0) { await atlasRoot.scrollIntoViewIfNeeded(); await page.waitForTimeout(800); }

  // Wait for clusters
  await page.waitForSelector('.aclust', { timeout: 12000 });
  await page.waitForTimeout(500);

  // ─── INITIAL STATE ─────────────────────────────────────────────────────────
  const initTf = await getAtlasPanTransform(page);
  console.log('\n[INIT] .amap-pan transform:', JSON.stringify(initTf));
  console.log('[INIT] .aclust count:', await page.locator('.aclust').count());
  console.log('[INIT] .apin count:', await page.locator('.apin').count());

  // Enumerate all clusters with their text/bbox
  const clusterInfo = await page.evaluate(() => {
    const gs = [...document.querySelectorAll('g.aclust')];
    return gs.map(g => {
      const r = g.getBoundingClientRect();
      const t = g.textContent?.trim() || '';
      return { text: t, cx: r.left + r.width/2, cy: r.top + r.height/2, w: r.width, h: r.height };
    });
  });
  console.log('\n[CLUSTERS]', JSON.stringify(clusterInfo, null, 2));

  // ─── TEST 1: Click isolated cluster (JPY or AUD or BRL) ───────────────────
  console.log('\n═══ TEST 1: Cluster bubble click → zoom + spiderfy ═══');

  // Find a cluster for JPY, AUD, or BRL — not overlapping US dollar cluster
  const candidates = ['JPY','AUD','BRL','KRW','NZD','CAD','CHF'];
  let targetCluster = null;
  for (const ccy of candidates) {
    const cl = clusterInfo.find(c => c.text.startsWith(ccy));
    if (cl && cl.w > 0 && cl.h > 0 && cl.cy > 0 && cl.cy < VIEWPORT.height && cl.cx > 0 && cl.cx < VIEWPORT.width) {
      targetCluster = { ...cl, ccy };
      break;
    }
  }
  console.log('Target cluster:', targetCluster ? JSON.stringify(targetCluster) : 'NONE FOUND in viewport');

  let test1Pass = false;
  let tf_before_click, tf_after_click;
  let pinsAfterClick = 0;

  if (targetCluster) {
    tf_before_click = await getAtlasPanTransform(page);
    console.log('Transform BEFORE cluster click:', JSON.stringify(tf_before_click));

    // Real mouse click at visual center
    await page.mouse.click(targetCluster.cx, targetCluster.cy);
    console.log(`Clicked ${targetCluster.ccy} cluster at (${targetCluster.cx.toFixed(1)}, ${targetCluster.cy.toFixed(1)})`);
    await page.waitForTimeout(1800); // wait for animation

    if (await page.locator('[role="dialog"]').count() > 0) { await dismissModal(page); }

    tf_after_click = await getAtlasPanTransform(page);
    pinsAfterClick = await page.locator('.apin').count();
    const scale1 = extractScale(tf_after_click.attr || tf_after_click.style || '');
    const scaleBefore = extractScale(tf_before_click.attr || tf_before_click.style || '');
    const changed = JSON.stringify(tf_before_click) !== JSON.stringify(tf_after_click);

    console.log('Transform AFTER cluster click:', JSON.stringify(tf_after_click));
    console.log(`Scale: ${scaleBefore} → ${scale1} | .apin count: ${pinsAfterClick} | transform changed: ${changed}`);

    // Check elementFromPoint at cluster center (AFTER click, map may have panned)
    const elemAtCenter = await page.evaluate(({cx, cy}) => {
      const el = document.elementFromPoint(cx, cy);
      if (!el) return 'null';
      return el.tagName + (el.className ? '.' + (typeof el.className === 'string' ? el.className.split(' ')[0] : 'svg') : '');
    }, { cx: targetCluster.cx, cy: targetCluster.cy });
    console.log(`elementFromPoint(${targetCluster.cx.toFixed(0)},${targetCluster.cy.toFixed(0)}) AFTER click:`, elemAtCenter);

    test1Pass = changed && (scale1 === null || scale1 > 1.5) && pinsAfterClick > 0;
    console.log('TEST 1:', test1Pass ? 'PASS' : 'FAIL', `(changed=${changed}, scale=${scale1}, pins=${pinsAfterClick})`);
  } else {
    console.log('TEST 1: SKIP - no valid cluster in viewport');
  }

  await page.screenshot({ path: '/tmp/atlas-t1.png' });

  // ─── TEST 2: Hit-test proof — elementFromPoint at a .apin center ──────────
  console.log('\n═══ TEST 2: elementFromPoint at .apin center (hit-test proof) ═══');

  // Select EUR via rail to ensure we have individual coins visible
  const eurBtn = page.locator('button.ah-row').filter({ has: page.locator('.ah-row-ccy', { hasText: 'EUR' }) }).first();
  if (await eurBtn.count() > 0) {
    await eurBtn.click();
    await page.waitForTimeout(2000);
    console.log('EUR selected, waiting for pins...');
  }

  if (await page.locator('[role="dialog"]').count() > 0) { await dismissModal(page); }

  const pinsEUR = await page.locator('.apin').count();
  console.log(`.apin count after EUR select: ${pinsEUR}`);

  const tfEUR = await getAtlasPanTransform(page);
  console.log('Transform after EUR select:', JSON.stringify(tfEUR));

  // Get screen coords of all visible pins
  const pinCenters = await page.evaluate(() => {
    const pins = [...document.querySelectorAll('g.apin')];
    return pins.slice(0, 10).map(p => {
      const r = p.getBoundingClientRect();
      const cx = r.left + r.width/2, cy = r.top + r.height/2;
      return { cx, cy, w: r.width, h: r.height, inView: cy > 0 && cy < window.innerHeight && cx > 0 && cx < window.innerWidth };
    });
  });
  console.log('Pin screen coords (first 10):', JSON.stringify(pinCenters));

  // Test elementFromPoint on first visible pin
  let hitTestResults = [];
  let hitTestPass = false;

  for (const pin of pinCenters) {
    if (!pin.inView || pin.w < 1) continue;
    const efp = await page.evaluate(({cx, cy}) => {
      const el = document.elementFromPoint(cx, cy);
      if (!el) return { tag: 'null', cls: '', id: '' };
      return {
        tag: el.tagName,
        cls: typeof el.className === 'string' ? el.className : (el.className?.baseVal || 'svg-cls'),
        id: el.id || '',
        parentCls: el.parentElement?.className || ''
      };
    }, { cx: pin.cx, cy: pin.cy });
    hitTestResults.push({ pin, efp });
    console.log(`elementFromPoint(${pin.cx.toFixed(1)},${pin.cy.toFixed(1)}): tag=${efp.tag} cls="${efp.cls}" parentCls="${efp.parentCls}"`);

    // Pass = element is inside an .apin group (circle, image, text, or g.apin itself)
    // NOT HTML/BODY/path without apin ancestor
    const isPin = efp.tag === 'g' && efp.cls?.includes('apin') ||
                  efp.tag === 'circle' || efp.tag === 'image' || efp.tag === 'text';
    if (isPin) { hitTestPass = true; break; }
  }
  console.log('TEST 2 (hit-test):', hitTestPass ? 'PASS' : 'FAIL', '- elementFromPoint returns SVG pin element (not HTML/path)');

  await page.screenshot({ path: '/tmp/atlas-t2.png' });

  // ─── TEST 3: Coin pin click → navigation ─────────────────────────────────
  console.log('\n═══ TEST 3: Coin pin click → /stablecoins/<slug> ═══');

  let test3Pass = false;
  let urlBefore = page.url(), urlAfter = urlBefore;

  if (pinsEUR > 0) {
    // Find a pin that's in viewport with usable bounding rect
    const pinInfo = await page.evaluate(() => {
      const pins = [...document.querySelectorAll('g.apin')];
      for (const p of pins) {
        const r = p.getBoundingClientRect();
        const cx = r.left + r.width/2, cy = r.top + r.height/2;
        if (r.width > 10 && cy > 50 && cy < window.innerHeight - 50 && cx > 100 && cx < window.innerWidth - 50) {
          // Get the slug from the parent click handler context — check the title or data attrs
          return { cx, cy, w: r.width, h: r.height };
        }
      }
      return null;
    });
    console.log('Best pin for click:', pinInfo);

    if (pinInfo) {
      // elementFromPoint BEFORE click
      const efpBefore = await page.evaluate(({cx, cy}) => {
        const el = document.elementFromPoint(cx, cy);
        return el ? { tag: el.tagName, cls: typeof el.className === 'string' ? el.className : el.className?.baseVal } : null;
      }, { cx: pinInfo.cx, cy: pinInfo.cy });
      console.log('elementFromPoint at pin BEFORE click:', JSON.stringify(efpBefore));

      urlBefore = page.url();
      console.log('URL BEFORE:', urlBefore);

      await page.mouse.click(pinInfo.cx, pinInfo.cy);
      console.log(`Clicked pin at (${pinInfo.cx.toFixed(1)}, ${pinInfo.cy.toFixed(1)})`);
      await page.waitForTimeout(2000);
      urlAfter = page.url();
      console.log('URL AFTER:', urlAfter);

      test3Pass = urlAfter !== urlBefore && urlAfter.includes('/stablecoins/') && !urlAfter.includes('?');
      console.log('TEST 3:', test3Pass ? 'PASS' : 'FAIL');
    } else {
      console.log('TEST 3: SKIP - no pin with usable bbox in viewport');
    }
  }

  await page.screenshot({ path: '/tmp/atlas-t3.png' });

  // ─── TEST 4: Navigate back and test double-click zoom out ─────────────────
  console.log('\n═══ TEST 4: Double-click → zoom out to scale 1 ═══');

  // Navigate back to stablecoins if we left
  if (page.url() !== URL && page.url().includes('/stablecoins/')) {
    await page.goto('http://localhost:5111/stablecoins', { waitUntil: 'networkidle', timeout: 15000 });
    await page.waitForTimeout(5000);
    const atlasR = page.locator('.atlas-root').first();
    if (await atlasR.count() > 0) { await atlasR.scrollIntoViewIfNeeded(); await page.waitForTimeout(600); }
    await page.waitForSelector('.aclust', { timeout: 8000 });
  }

  // First zoom in via EUR rail
  const eurBtnZ = page.locator('button.ah-row').filter({ has: page.locator('.ah-row-ccy', { hasText: 'EUR' }) }).first();
  if (await eurBtnZ.count() > 0) { await eurBtnZ.click(); await page.waitForTimeout(1800); }
  const tfZoomed = await getAtlasPanTransform(page);
  console.log('Transform (zoomed in):', JSON.stringify(tfZoomed));

  // Double-click on map to zoom out
  const mapHolder = page.locator('.amap-holder').first();
  const holderBox = await mapHolder.boundingBox();
  if (holderBox) {
    const dcx = holderBox.x + holderBox.width / 2;
    const dcy = holderBox.y + holderBox.height / 2;
    console.log(`Double-clicking map at (${dcx.toFixed(0)}, ${dcy.toFixed(0)})`);
    await page.mouse.dblclick(dcx, dcy);
    await page.waitForTimeout(1500);
  }

  const tfAfterDbl = await getAtlasPanTransform(page);
  const scaleAfterDbl = extractScale(tfAfterDbl.attr || tfAfterDbl.style || '');
  console.log('Transform AFTER double-click:', JSON.stringify(tfAfterDbl));
  console.log('Scale after dbl-click:', scaleAfterDbl);
  const test4Pass = scaleAfterDbl !== null && scaleAfterDbl <= 1.1;
  console.log('TEST 4:', test4Pass ? 'PASS' : 'FAIL', `(scale=${scaleAfterDbl})`);

  await page.screenshot({ path: '/tmp/atlas-t4.png' });

  // ─── SUMMARY ───────────────────────────────────────────────────────────────
  console.log('\n═══════════════════════════════════════════════════════');
  console.log('PEG ATLAS REGRESSION — SVG transform hit-test check');
  console.log('═══════════════════════════════════════════════════════');
  console.log(`TEST 1 — Cluster bubble click → zoom+spiderfy: ${test1Pass ? 'PASS' : 'FAIL'}`);
  if (targetCluster) {
    console.log(`  Cluster: ${targetCluster.ccy} at (${targetCluster.cx.toFixed(0)},${targetCluster.cy.toFixed(0)})`);
    console.log(`  Transform before: ${JSON.stringify(tf_before_click)}`);
    console.log(`  Transform after:  ${JSON.stringify(tf_after_click)}`);
    console.log(`  .apin count after: ${pinsAfterClick}`);
  }
  console.log(`TEST 2 — elementFromPoint at .apin center (hit-test): ${hitTestPass ? 'PASS' : 'FAIL'}`);
  hitTestResults.slice(0,3).forEach(r => console.log(`  @ (${r.pin.cx.toFixed(0)},${r.pin.cy.toFixed(0)}): ${r.efp.tag}.${r.efp.cls}`));
  console.log(`TEST 3 — Coin pin click → /stablecoins/<slug>: ${test3Pass ? 'PASS' : 'FAIL'}`);
  console.log(`  URL before: ${urlBefore}`);
  console.log(`  URL after:  ${urlAfter}`);
  console.log(`TEST 4 — Double-click → zoom back to scale 1: ${test4Pass ? 'PASS' : 'FAIL'}`);
  console.log(`  Scale after dbl-click: ${scaleAfterDbl}`);
  console.log('');

  const allPass = test1Pass && hitTestPass && test3Pass && test4Pass;
  console.log(`OVERALL: ${allPass ? 'ALL PASS' : 'SOME FAILURES'}`);

  if (errors.length > 0) {
    console.log('\nBrowser errors:');
    errors.forEach(e => console.log(' •', e));
  } else {
    console.log('\nNo browser errors.');
  }

  await browser.close();
}

run().catch(err => { console.error('FATAL:', err); process.exit(1); });
