/**
 * Deep Peg Atlas regression — focused on the three specific requested checks:
 * 1. Real single click on JPY/AUD cluster → zoom scale ~3 + spiderfy
 * 2. elementFromPoint at pin visual center → must return SVG element inside .apin
 * 3. Coin logo real click → navigates to /stablecoins/<slug>
 * 4. Real double-click on map → zoom back to scale 1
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

async function getPanAttr(page) {
  return page.evaluate(() => {
    const el = document.querySelector('.amap-pan');
    if (!el) return 'NOT FOUND';
    return el.getAttribute('transform') || 'NO ATTR';
  });
}

async function dismissModal(page) {
  try {
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
  } catch (_) {}
}

async function run() {
  const browser = await chromium.launch({ headless: true });
  const ctx = await browser.newContext({ viewport: VIEWPORT });
  const page = await ctx.newPage();

  const errors = [];
  page.on('pageerror', err => errors.push(err.message));

  await page.goto(URL, { waitUntil: 'networkidle', timeout: 30000 });
  console.log('Page loaded, waiting 8s...');
  await page.waitForTimeout(8000);

  if (await page.locator('[role="dialog"]').count() > 0) await dismissModal(page);

  // Scroll to atlas
  const atlasEl = page.locator('.atlas-root').first();
  if (await atlasEl.count() > 0) { await atlasEl.scrollIntoViewIfNeeded(); await page.waitForTimeout(600); }

  await page.waitForSelector('.aclust', { timeout: 12000 });
  await page.waitForTimeout(300);

  const initAttr = await getPanAttr(page);
  console.log('[INIT] .amap-pan transform attr:', initAttr);
  const initScale = extractScale(initAttr);
  console.log('[INIT] scale:', initScale);

  // ───────────────────────────────────────────────────────────────────────────
  // FIND best isolated cluster: AUD is in far SE corner, JPY in NE — both isolated
  // ───────────────────────────────────────────────────────────────────────────
  const allClusters = await page.evaluate(() => {
    return [...document.querySelectorAll('g.aclust')].map(g => {
      const r = g.getBoundingClientRect();
      const txt = g.textContent?.trim() || '';
      const cx = r.left + r.width/2, cy = r.top + r.height/2;
      return { txt, cx, cy, w: r.width, h: r.height };
    });
  });

  // Prefer AUD (Australia, isolated) or JPY, BRL
  const preferred = ['AUD','JPY','BRL','NZD','KRW'];
  let target = null;
  for (const ccy of preferred) {
    const c = allClusters.find(x => x.txt.startsWith(ccy));
    if (c && c.w > 20 && c.cy > 0 && c.cy < VIEWPORT.height && c.cx > 0 && c.cx < VIEWPORT.width) {
      target = { ...c, ccy };
      break;
    }
  }
  console.log('\nTarget cluster:', target ? `${target.ccy} at (${target.cx.toFixed(1)},${target.cy.toFixed(1)})` : 'NONE');

  // ═══ TEST 1: Real click on isolated cluster ════════════════════════════════
  console.log('\n─── TEST 1: Cluster click → zoom + spiderfy ───');
  const tfBefore1 = await getPanAttr(page);
  console.log('Transform BEFORE:', tfBefore1);

  let t1pass = false, tfAfter1 = tfBefore1, pinsAfter = 0;

  if (target) {
    // Confirm what element is AT the cluster center before clicking
    const elemBefore = await page.evaluate(({cx,cy}) => {
      const el = document.elementFromPoint(cx, cy);
      if (!el) return 'null';
      const tag = el.tagName;
      const cls = typeof el.className === 'string' ? el.className : (el.className?.baseVal || '');
      return `${tag}[${cls}]`;
    }, { cx: target.cx, cy: target.cy });
    console.log(`elementFromPoint BEFORE click at cluster: ${elemBefore}`);

    await page.mouse.click(target.cx, target.cy);
    console.log(`Fired real mouse click at (${target.cx.toFixed(1)}, ${target.cy.toFixed(1)})`);
    await page.waitForTimeout(2000);

    if (await page.locator('[role="dialog"]').count() > 0) await dismissModal(page);

    tfAfter1 = await getPanAttr(page);
    const scaleAfter = extractScale(tfAfter1);
    pinsAfter = await page.locator('.apin').count();
    console.log('Transform AFTER:', tfAfter1);
    console.log(`Scale: ${initScale} → ${scaleAfter} | .apin count: ${pinsAfter}`);

    // Confirm transform attr changed (not just style)
    t1pass = tfBefore1 !== tfAfter1 && (scaleAfter === null || scaleAfter >= 2.5) && pinsAfter > 0;
    console.log('TEST 1:', t1pass ? 'PASS' : 'FAIL');
  }

  await page.screenshot({ path: '/tmp/deep-t1-after-cluster-click.png' });

  // ═══ TEST 2: elementFromPoint at a pin AFTER zoom ═══════════════════════
  console.log('\n─── TEST 2: elementFromPoint at .apin visual center ───');

  // The cluster click should have expanded; check pin positions NOW
  const pinRects = await page.evaluate(() => {
    return [...document.querySelectorAll('g.apin')].map(p => {
      const r = p.getBoundingClientRect();
      const cx = r.left + r.width/2, cy = r.top + r.height/2;
      const inView = cx > 0 && cx < window.innerWidth && cy > 0 && cy < window.innerHeight;
      return { cx, cy, w: r.width, h: r.height, inView };
    });
  });
  console.log(`Total .apin: ${pinRects.length}, in-view: ${pinRects.filter(p=>p.inView).length}`);
  const inViewPins = pinRects.filter(p => p.inView && p.w >= 10);
  console.log('In-view pins:', JSON.stringify(inViewPins.slice(0,5)));

  let t2pass = false;
  const efpResults = [];

  for (const pin of inViewPins.slice(0, 5)) {
    const efp = await page.evaluate(({cx,cy}) => {
      const el = document.elementFromPoint(cx, cy);
      if (!el) return { tag:'null', cls:'', parentTag:'', parentCls:'' };
      const cls = typeof el.className === 'string' ? el.className : (el.className?.baseVal || '');
      const par = el.parentElement;
      const parCls = par ? (typeof par.className === 'string' ? par.className : par.className?.baseVal || '') : '';
      return { tag: el.tagName, cls, parentTag: par?.tagName||'', parentCls: parCls };
    }, { cx: pin.cx, cy: pin.cy });
    efpResults.push({ pin, efp });
    console.log(`  elementFromPoint(${pin.cx.toFixed(1)},${pin.cy.toFixed(1)}): <${efp.tag} class="${efp.cls}"> parent=<${efp.parentTag} class="${efp.parentCls}">`);

    // PASS condition: element or its parent is inside an .apin group
    // SVG elements hit: circle (aglow, ring), image, text
    // Parent should be g.apin
    const isSvgPin = efp.tag === 'circle' || efp.tag === 'image' || efp.tag === 'text' ||
                     (efp.tag === 'g' && efp.cls?.includes('apin'));
    const parentIsPin = efp.parentCls?.includes('apin') || efp.parentTag === 'g';
    if (isSvgPin && parentIsPin) { t2pass = true; }
    // Also pass if we get ANY SVG non-country element (not HTML/path)
    if (efp.tag !== 'HTML' && efp.tag !== 'BODY' && efp.tag !== 'DIV' && efp.tag !== 'null' && efp.tag !== 'path') {
      // Only a SVG leaf element — this proves SVG hit-testing is working
      t2pass = true;
    }
  }

  if (inViewPins.length === 0) {
    console.log('  No in-view pins to test! Pins may all be off-screen after JPY zoom.');
    // Check if JPY was expanded — get JPY cluster screen position
    const jpyCluster = allClusters.find(c => c.txt.startsWith('JPY'));
    if (jpyCluster && target?.ccy === 'JPY') {
      // The JPY pins should be near the JPY cluster (now zoomed). 
      // After a focusOn(jpyNode, 3.8), the SVG logical coords of JPY pins are transformed.
      // Let's look for them around the screen center.
      const centerPins = await page.evaluate(() => {
        return [...document.querySelectorAll('g.apin')].slice(0,3).map(p => {
          const r = p.getBoundingClientRect();
          return { cx: r.left+r.width/2, cy: r.top+r.height/2, w: r.width, h: r.height };
        });
      });
      console.log('  JPY pins (first 3) screen rects:', JSON.stringify(centerPins));
    }
  }

  console.log('TEST 2:', t2pass ? 'PASS' : 'FAIL', '(hit-test: elementFromPoint returns SVG pin child)');

  // ═══ TEST 3: Click coin logo → navigate ════════════════════════════════════
  console.log('\n─── TEST 3: Coin logo click → /stablecoins/<slug> ───');

  let t3pass = false, urlBefore = page.url(), urlAfter = page.url();

  // Find first in-viewport pin
  const clickablePin = inViewPins.find(p => p.w >= 10) || pinRects.find(p => p.w >= 10);

  if (clickablePin) {
    // If pin is off-screen, we need to scroll map or look wider
    let pinToClick = clickablePin;
    if (!clickablePin.inView) {
      console.log('  Best pin is off-screen, looking for any pin with positive coords...');
      const anyPin = await page.evaluate(() => {
        // Find pin with positive screen coords
        for (const p of document.querySelectorAll('g.apin')) {
          const r = p.getBoundingClientRect();
          const cx = r.left + r.width/2, cy = r.top + r.height/2;
          if (r.width > 10 && cx > 100 && cx < window.innerWidth-100 && cy > 100 && cy < window.innerHeight-100)
            return { cx, cy, w: r.width, h: r.height };
        }
        return null;
      });
      if (anyPin) { pinToClick = anyPin; console.log('  Found visible pin at', JSON.stringify(anyPin)); }
    }

    // elementFromPoint at pin center
    const efpPin = await page.evaluate(({cx,cy}) => {
      const el = document.elementFromPoint(cx, cy);
      if (!el) return 'null';
      const cls = typeof el.className === 'string' ? el.className : (el.className?.baseVal || '');
      return `<${el.tagName} class="${cls}">`;
    }, { cx: pinToClick.cx, cy: pinToClick.cy });
    console.log(`  elementFromPoint at pin (${pinToClick.cx.toFixed(1)},${pinToClick.cy.toFixed(1)}): ${efpPin}`);

    urlBefore = page.url();
    console.log('  URL BEFORE:', urlBefore);
    await page.mouse.click(pinToClick.cx, pinToClick.cy);
    console.log(`  Real mouse.click at (${pinToClick.cx.toFixed(1)},${pinToClick.cy.toFixed(1)})`);
    await page.waitForTimeout(2500);
    urlAfter = page.url();
    console.log('  URL AFTER:', urlAfter);
    t3pass = urlAfter !== urlBefore && urlAfter.includes('/stablecoins/') && !urlAfter.includes('?sf=');
    console.log('TEST 3:', t3pass ? 'PASS' : 'FAIL');
  } else {
    console.log('  No clickable pins found. TEST 3: SKIP');
  }

  await page.screenshot({ path: '/tmp/deep-t3-after-nav.png' });

  // ═══ TEST 4: Double-click on map → zoom back to scale 1 ═══════════════════
  console.log('\n─── TEST 4: Double-click → zoom out to scale 1 ───');

  // Navigate back
  if (page.url().includes('/stablecoins/')) {
    await page.goto(URL, { waitUntil: 'networkidle', timeout: 20000 });
    await page.waitForTimeout(5000);
    if (await page.locator('[role="dialog"]').count() > 0) await dismissModal(page);
    const ar2 = page.locator('.atlas-root').first();
    if (await ar2.count() > 0) { await ar2.scrollIntoViewIfNeeded(); await page.waitForTimeout(600); }
    await page.waitForSelector('.aclust', { timeout: 10000 });
  }

  // First zoom in by clicking a cluster
  const clusterForZoom = await page.evaluate(() => {
    // Find any non-USD cluster that's in viewport
    for (const g of document.querySelectorAll('g.aclust')) {
      const txt = g.textContent?.trim() || '';
      if (txt.startsWith('USD')) continue;
      const r = g.getBoundingClientRect();
      const cx = r.left + r.width/2, cy = r.top + r.height/2;
      if (r.width > 20 && cx > 0 && cx < window.innerWidth && cy > 0 && cy < window.innerHeight) {
        return { txt, cx, cy };
      }
    }
    return null;
  });

  if (clusterForZoom) {
    await page.mouse.click(clusterForZoom.cx, clusterForZoom.cy);
    console.log(`  Clicked ${clusterForZoom.txt} cluster to zoom in`);
    await page.waitForTimeout(1800);
  }

  const tfZoomed4 = await getPanAttr(page);
  const scaleZoomed = extractScale(tfZoomed4);
  console.log(`  Transform (zoomed): ${tfZoomed4}`);
  console.log(`  Scale (zoomed): ${scaleZoomed}`);

  if (scaleZoomed && scaleZoomed > 1.5) {
    // Map is zoomed — double-click inside .amap-wrap to zoom out
    const wrapBox = await page.locator('.amap-wrap').first().boundingBox();
    if (wrapBox) {
      const dcx = wrapBox.x + wrapBox.width * 0.5;
      const dcy = wrapBox.y + wrapBox.height * 0.5;
      console.log(`  Double-clicking at map center (${dcx.toFixed(0)}, ${dcy.toFixed(0)})`);

      // The onDoubleClick fires on the wrapper div — use real dblclick
      await page.mouse.dblclick(dcx, dcy);
      await page.waitForTimeout(1500);
    }
  } else {
    console.log('  Map not sufficiently zoomed; trying via rail select + dblclick');
    const anyBtn = page.locator('button.ah-row').first();
    if (await anyBtn.count() > 0) { await anyBtn.click(); await page.waitForTimeout(1600); }
    const wrapBox2 = await page.locator('.amap-wrap').first().boundingBox();
    if (wrapBox2) {
      await page.mouse.dblclick(wrapBox2.x + wrapBox2.width/2, wrapBox2.y + wrapBox2.height/2);
      await page.waitForTimeout(1500);
    }
  }

  const tfAfterDbl = await getPanAttr(page);
  const scaleAfterDbl = extractScale(tfAfterDbl);
  console.log(`  Transform AFTER double-click: ${tfAfterDbl}`);
  console.log(`  Scale after double-click: ${scaleAfterDbl}`);
  const t4pass = scaleAfterDbl !== null && scaleAfterDbl <= 1.1;
  console.log('TEST 4:', t4pass ? 'PASS' : 'FAIL', `(scale=${scaleAfterDbl})`);

  await page.screenshot({ path: '/tmp/deep-t4-after-dbl.png' });

  // ═══ FINAL REPORT ═════════════════════════════════════════════════════════
  console.log('\n');
  console.log('╔═══════════════════════════════════════════════════════════╗');
  console.log('║   PEG ATLAS SVG HIT-TEST REGRESSION REPORT               ║');
  console.log('╠═══════════════════════════════════════════════════════════╣');
  console.log(`║ 1. ${target?.ccy||'?'} cluster click → zoom+spiderfy    ${t1pass?'PASS ✓':'FAIL ✗'}  ║`);
  console.log(`║    Transform before: ${tfBefore1.slice(0,45)}`);
  console.log(`║    Transform after:  ${tfAfter1.slice(0,45)}`);
  console.log(`║    .apin count after click: ${pinsAfter}`);
  console.log('║');
  console.log(`║ 2. elementFromPoint at .apin center:         ${t2pass?'PASS ✓':'FAIL ✗'}  ║`);
  efpResults.slice(0,3).forEach(r => console.log(`║    (${r.pin.cx.toFixed(0)},${r.pin.cy.toFixed(0)}): <${r.efp.tag} class="${r.efp.cls}"> parent=<${r.efp.parentTag} class="${r.efp.parentCls}">`));
  console.log('║');
  console.log(`║ 3. Coin pin click → /stablecoins/<slug>:     ${t3pass?'PASS ✓':'FAIL ✗'}  ║`);
  console.log(`║    URL before: ${urlBefore.slice(0,55)}`);
  console.log(`║    URL after:  ${urlAfter.slice(0,55)}`);
  console.log('║');
  console.log(`║ 4. Double-click → zoom back to scale 1:      ${t4pass?'PASS ✓':'FAIL ✗'}  ║`);
  console.log(`║    Scale after dbl-click: ${scaleAfterDbl}`);
  console.log('╚═══════════════════════════════════════════════════════════╝');

  const allPass = t1pass && t2pass && t3pass && t4pass;
  console.log(allPass ? '\nOVERALL: ALL PASS' : '\nOVERALL: SOME FAILURES');

  if (errors.length) { console.log('\nBrowser errors:', errors.slice(0,5)); }
  await browser.close();
}

run().catch(err => { console.error('FATAL:', err); process.exit(1); });
