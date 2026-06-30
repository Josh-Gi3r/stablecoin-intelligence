/**
 * Peg Atlas real-click regression test.
 * Uses locator.click() and page.mouse.click() — NO dispatchEvent.
 * Run: node scripts/peg-atlas-click-test.mjs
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

async function getTransform(page) {
  return page.evaluate(() => {
    const el = document.querySelector('.amap-pan');
    if (!el) return 'NOT FOUND';
    return el.style.transform || getComputedStyle(el).transform;
  });
}

/** Dismiss newsletter popup if visible */
async function dismissModal(page) {
  try {
    // Try close button inside the dialog first
    const closeBtn = page.locator('[role="dialog"] button').filter({ hasText: /close|dismiss|✕|×/i }).first();
    if (await closeBtn.count() > 0) {
      await closeBtn.click({ timeout: 2000 });
      await page.waitForTimeout(400);
      console.log('Dismissed modal via close button');
      return;
    }
    // Press Escape
    await page.keyboard.press('Escape');
    await page.waitForTimeout(400);
    const stillOpen = await page.locator('[role="dialog"]').count();
    if (stillOpen === 0) { console.log('Dismissed modal via Escape'); return; }
    // Click outside (top-left corner of viewport)
    await page.mouse.click(10, 10);
    await page.waitForTimeout(400);
    console.log('Dismissed modal via click-outside');
  } catch (e) {
    console.log('Modal dismiss attempt error (ok to ignore):', e.message.split('\n')[0]);
  }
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
  console.log('Page loaded, waiting 8s for atlas chunk…');
  await page.waitForTimeout(8000);

  // Dismiss any popup that opened during load
  const hasDialog = await page.locator('[role="dialog"]').count();
  if (hasDialog > 0) { console.log('Modal detected at load — dismissing'); await dismissModal(page); }

  // Scroll to Peg Atlas
  console.log('\n[SETUP] Scrolling to .atlas-root…');
  const atlasRoot = page.locator('.atlas-root').first();
  if (await atlasRoot.count() > 0) {
    await atlasRoot.scrollIntoViewIfNeeded();
    await page.waitForTimeout(700);
  }

  await page.waitForSelector('.ah-rail', { timeout: 12000 });
  await page.waitForTimeout(500);

  const transformInit = await getTransform(page);
  console.log('[INIT] .amap-pan transform:', transformInit);

  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  // TEST 1A — Rail row EUR click
  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  console.log('\n── TEST 1A: EUR cohort rail click ──');

  const eurBtn = page.locator('button.ah-row').filter({
    has: page.locator('.ah-row-ccy', { hasText: 'EUR' })
  }).first();

  let rail_clicked = false;
  if (await eurBtn.count() > 0) {
    const bbox = await eurBtn.boundingBox();
    console.log('EUR button bbox:', JSON.stringify(bbox));
    await eurBtn.click();
    rail_clicked = true;
    console.log('Clicked EUR rail button via locator.click()');
  } else {
    // Fallback: scan all ah-row buttons
    const rows = page.locator('.ah-row');
    const rowCount = await rows.count();
    for (let i = 0; i < rowCount; i++) {
      const txt = await rows.nth(i).textContent();
      if (txt && txt.includes('EUR')) {
        await rows.nth(i).click();
        rail_clicked = true;
        console.log('EUR row clicked via fallback scan (index', i, ')');
        break;
      }
    }
  }

  await page.waitForTimeout(1400);

  const tf1A = await getTransform(page);
  const scale1A = extractScale(tf1A);
  const pins1A = await page.locator('.apin').count();

  console.log('Transform AFTER EUR rail click:', tf1A);
  console.log('Scale:', scale1A, '| .apin count:', pins1A);

  const rail_pass = rail_clicked && scale1A !== null && scale1A >= 2.5;
  console.log('1A:', rail_pass ? 'PASS ✓' : 'FAIL ✗');

  await page.screenshot({ path: '/tmp/peg-atlas-1a.png' });
  console.log('Screenshot: /tmp/peg-atlas-1a.png');

  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  // TEST 1B — Map EUR cluster bubble click
  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  console.log('\n── TEST 1B: EUR map bubble click ──');

  // Reset to all-currencies
  const allBtn = page.locator('.ah-allrow').first();
  if (await allBtn.count() > 0) {
    await allBtn.click();
    await page.waitForTimeout(900);
    console.log('Reset to all, transform:', await getTransform(page));
  }

  // Dismiss any modal that came up
  const modalCount = await page.locator('[role="dialog"]').count();
  if (modalCount > 0) { console.log('Modal open — dismissing before bubble click'); await dismissModal(page); }

  const tf_before_1B = await getTransform(page);
  console.log('Transform BEFORE bubble click:', tf_before_1B);

  // Find EUR cluster — <g class="aclust"> whose text starts with "EUR"
  const clusters = page.locator('g.aclust');
  const clusterCount = await clusters.count();
  console.log('.aclust count:', clusterCount);

  let eurIdx = -1;
  for (let i = 0; i < clusterCount; i++) {
    const txt = await clusters.nth(i).textContent();
    if (txt && txt.trim().startsWith('EUR')) { eurIdx = i; console.log('EUR cluster index:', i, 'text:', txt.trim()); break; }
  }

  let bubble_clicked = false;
  let tf_after_1B = tf_before_1B;

  if (eurIdx >= 0) {
    // Use page.evaluate to get the exact screen center of the EUR cluster
    // (SVG getBoundingClientRect is reliable even inside scaled transforms)
    const center = await clusters.nth(eurIdx).evaluate(el => {
      const r = el.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height };
    });
    console.log('EUR cluster screen center:', center);

    if (center.w > 0 && center.h > 0) {
      // Real mouse click at the computed center
      await page.mouse.click(center.x, center.y);
      bubble_clicked = true;
      console.log('Clicked EUR cluster bubble via page.mouse.click(', center.x.toFixed(1), ',', center.y.toFixed(1), ')');
    } else {
      console.log('1B cluster has zero screen bbox — may be scrolled out of view');
      // Scroll the map holder into view and retry
      await page.locator('.amap-holder').first().scrollIntoViewIfNeeded();
      await page.waitForTimeout(400);
      const c2 = await clusters.nth(eurIdx).evaluate(el => {
        const r = el.getBoundingClientRect();
        return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height };
      });
      console.log('After scroll, center:', c2);
      if (c2.w > 0 && c2.h > 0) {
        await page.mouse.click(c2.x, c2.y);
        bubble_clicked = true;
        console.log('Clicked after scroll at', c2.x.toFixed(1), c2.y.toFixed(1));
      }
    }
  } else {
    console.log('1B FAIL — EUR cluster not found');
  }

  await page.waitForTimeout(1400);
  // Dismiss any modal that appeared after click
  const modalAfterBubble = await page.locator('[role="dialog"]').count();
  if (modalAfterBubble > 0) { await dismissModal(page); }

  tf_after_1B = await getTransform(page);
  const scale1B = extractScale(tf_after_1B);
  const changed1B = tf_before_1B !== tf_after_1B;

  console.log('Transform AFTER bubble click:', tf_after_1B);
  console.log('Scale:', scale1B, '| changed:', changed1B);

  const bubble_pass = bubble_clicked && changed1B;
  console.log('1B:', bubble_pass ? 'PASS ✓' : 'FAIL ✗');

  await page.screenshot({ path: '/tmp/peg-atlas-1b.png' });
  console.log('Screenshot: /tmp/peg-atlas-1b.png');

  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  // TEST 2 — Coin pin → navigation
  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  console.log('\n── TEST 2: Coin pin click → /stablecoins/<slug> ──');

  // Select EUR via rail to get individual pins
  const eurBtnNav = page.locator('button.ah-row').filter({
    has: page.locator('.ah-row-ccy', { hasText: 'EUR' })
  }).first();
  if (await eurBtnNav.count() > 0) {
    await eurBtnNav.click();
    await page.waitForTimeout(1400);
    console.log('EUR selected, transform:', await getTransform(page));
  }

  // Dismiss any modal
  const m2 = await page.locator('[role="dialog"]').count();
  if (m2 > 0) { await dismissModal(page); }

  const pins = page.locator('.apin');
  const pinCount = await pins.count();
  console.log('.apin count:', pinCount);

  let nav_pass = false;
  let urlBefore = page.url();
  let urlAfter = urlBefore;

  if (pinCount > 0) {
    urlBefore = page.url();
    console.log('URL BEFORE:', urlBefore);

    // Get real screen coords of first pin
    const pinCenter = await pins.first().evaluate(el => {
      const r = el.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height };
    });
    console.log('First pin screen center:', pinCenter);

    if (pinCenter.w > 0 && pinCenter.h > 0) {
      await page.mouse.click(pinCenter.x, pinCenter.y);
      console.log('Clicked pin via page.mouse.click(', pinCenter.x.toFixed(1), ',', pinCenter.y.toFixed(1), ')');
    } else {
      // Try locator click as fallback
      await pins.first().click({ force: false, timeout: 5000 }).catch(e => console.log('Pin locator.click failed:', e.message.split('\n')[0]));
      console.log('Clicked pin via locator.click() fallback');
    }

    await page.waitForTimeout(1500);
    urlAfter = page.url();
    console.log('URL AFTER:', urlAfter);

    nav_pass = urlAfter !== urlBefore && urlAfter.includes('/stablecoins/');
    if (nav_pass) console.log('Navigated to slug:', urlAfter.split('/stablecoins/')[1]);
    console.log('2:', nav_pass ? 'PASS ✓' : 'FAIL ✗');
  } else {
    console.log('2 FAIL — no .apin elements found');
  }

  await page.screenshot({ path: '/tmp/peg-atlas-2.png' });
  console.log('Screenshot: /tmp/peg-atlas-2.png');

  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  // SUMMARY
  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  console.log('\n════════════════════════════════════════════');
  console.log('REGRESSION REPORT — pointer-capture fix check');
  console.log('════════════════════════════════════════════');
  console.log('(a) Rail EUR → zoom:        ', rail_pass  ? 'PASS' : 'FAIL');
  console.log('    before:', transformInit);
  console.log('    after: ', tf1A);
  console.log('    scale:', extractScale(transformInit), '→', scale1A, ' | pins:', pins1A);
  console.log('');
  console.log('(b) Map EUR bubble → zoom:  ', bubble_pass ? 'PASS' : 'FAIL');
  console.log('    before:', tf_before_1B);
  console.log('    after: ', tf_after_1B);
  console.log('    scale:', extractScale(tf_before_1B), '→', scale1B);
  console.log('');
  console.log('(c) Coin pin → /stablecoins:', nav_pass   ? 'PASS' : 'FAIL');
  console.log('    before:', urlBefore);
  console.log('    after: ', urlAfter);

  if (errors.length > 0) {
    console.log('\nBrowser errors:');
    errors.forEach(e => console.log(' •', e));
  } else {
    console.log('\nNo browser errors.');
  }

  await browser.close();
}

run().catch(err => { console.error('FATAL:', err); process.exit(1); });
